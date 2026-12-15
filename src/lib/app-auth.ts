/**
 * Sign-in for the board's phone app (mobile/). Cloudflare Access can't sit in front of a native
 * app, so the app has its own: a board member listed in Settings > Mobile app types their email,
 * gets a 6-digit code by email, and the phone receives a random token it keeps in its secure
 * storage. Only SHA-256 hashes of codes and tokens are stored. Removing someone from the list, or
 * signing a phone out in Settings > Mobile app, stops the app at its next request.
 */
import { and, eq, lt } from 'drizzle-orm';
import { getDb } from '../db';
import { appDevices, appLoginCodes, type AppDevice } from '../db/schema';
import { getSettings } from './settings';
import { audit } from './orgs';

/** How long an emailed code works, and how many wrong tries it allows. */
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;

/** A device's last-seen time is written at most this often (one D1 write, not one per request). */
const SEEN_EVERY_MS = 15 * 60_000;

export async function sha256(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** "123456": six random digits (rejection sampling, so every code is equally likely). */
export function newCode() {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / 1_000_000) * 1_000_000;
  do crypto.getRandomValues(buf);
  while (buf[0]! >= limit);
  return String(buf[0]! % 1_000_000).padStart(6, '0');
}

/** A 256-bit random token, base64url. */
export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export const codeHash = (email: string, code: string) => sha256(`app-code:${email}:${code}`);
export const tokenHash = (token: string) => sha256(`app-token:${token}`);

/** The Settings > Mobile app list, cleaned: lowercase, trimmed, no blanks or repeats. */
export function cleanAppUsers(list: readonly string[]) {
  return [
    ...new Set(list.map((e) => e.trim().toLowerCase()).filter((e) => /^\S+@\S+\.\S+$/.test(e))),
  ];
}

export const isAppUser = (allowed: readonly string[], email: string) =>
  cleanAppUsers(allowed).includes(email.trim().toLowerCase());

/**
 * Saves a new code for this email and returns it (to email), or null when the email may not use
 * the app. The caller answers the same either way, so the list of board emails can't be probed.
 */
export async function startSignIn(email: string, now = new Date()) {
  const address = email.trim().toLowerCase();
  if (!isAppUser((await getSettings()).appUsers, address)) return null;
  const code = newCode();
  const row = {
    codeHash: await codeHash(address, code),
    expiresAt: new Date(now.getTime() + CODE_MINUTES * 60_000),
    attempts: 0,
  };
  await getDb()
    .insert(appLoginCodes)
    .values({ email: address, ...row })
    .onConflictDoUpdate({ target: appLoginCodes.email, set: row });
  return code;
}

/** Checks the code; on success signs the phone in and returns its token (shown to it once). */
export async function finishSignIn(
  email: string,
  code: string,
  deviceName: string,
  now = new Date(),
): Promise<{ token: string; device: AppDevice } | { error: string }> {
  const db = getDb();
  const address = email.trim().toLowerCase();
  const wrong = { error: 'This code is wrong or has expired. Ask for a new one.' };
  const [row] = await db.select().from(appLoginCodes).where(eq(appLoginCodes.email, address));
  if (!row || row.expiresAt < now || row.attempts >= CODE_TRIES) return wrong;
  if (row.codeHash !== (await codeHash(address, code.replace(/\D/g, '')))) {
    await db
      .update(appLoginCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(appLoginCodes.email, address));
    return wrong;
  }
  await db.delete(appLoginCodes).where(eq(appLoginCodes.email, address));
  // Removed from the list since the code was sent.
  if (!isAppUser((await getSettings()).appUsers, address)) return wrong;
  const token = newToken();
  const [device] = await db
    .insert(appDevices)
    .values({
      email: address,
      name: deviceName.trim().slice(0, 80) || 'Phone',
      tokenHash: await tokenHash(token),
      lastSeenAt: now,
      notifiedUntil: now,
    })
    .returning();
  await audit(address, 'app-sign-in', 'settings', device!.id, null, { device: device!.name });
  // Old codes of anyone else that expired long ago: keep the table small.
  await db
    .delete(appLoginCodes)
    .where(lt(appLoginCodes.expiresAt, new Date(now.getTime() - 86400_000)));
  return { token, device: device! };
}

/** The signed-in phone behind a request ("Authorization: Bearer <token>"), or null. */
export async function appDevice(request: Request, now = new Date()) {
  const token = /^Bearer\s+(\S{20,200})$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!token) return null;
  const db = getDb();
  const [device] = await db
    .select()
    .from(appDevices)
    .where(eq(appDevices.tokenHash, await tokenHash(token)));
  if (!device) return null;
  if (!isAppUser((await getSettings()).appUsers, device.email)) return null;
  if (!device.lastSeenAt || now.getTime() - device.lastSeenAt.getTime() > SEEN_EVERY_MS) {
    await db.update(appDevices).set({ lastSeenAt: now }).where(eq(appDevices.id, device.id));
  }
  return device;
}

/** Signs one phone out (from the app itself, or Settings > Mobile app). */
export async function signOutDevice(id: number, actor: string, email?: string) {
  const where = email
    ? and(eq(appDevices.id, id), eq(appDevices.email, email))
    : eq(appDevices.id, id);
  const [gone] = await getDb().delete(appDevices).where(where).returning();
  if (gone)
    await audit(
      actor,
      'app-sign-out',
      'settings',
      id,
      { device: gone.name, email: gone.email },
      null,
    );
  return !!gone;
}

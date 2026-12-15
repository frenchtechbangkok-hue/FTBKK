// Blocked senders: addresses (name@example.com) or whole domains (@example.com) that the team
// blocked, from Messages (Spam and block) or when rejecting an ecosystem request. A blocked sender
// gets the usual answer on the public forms, but nothing is saved or emailed (contact messages are
// the exception: they are kept, in Spam).
import { z } from 'zod';
import { desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../db';
import { blockedSenders } from '../db/schema';

/** Webmail domains are shared by everyone, so they can only be blocked address by address. */
const SHARED_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'hotmail.fr',
  'live.com',
  'msn.com',
  'yahoo.com',
  'yahoo.fr',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'gmx.fr',
  'orange.fr',
  'free.fr',
  'laposte.net',
  'wanadoo.fr',
  'aol.com',
]);

export const domainOf = (email: string) => email.trim().toLowerCase().split('@')[1] ?? '';
export const canBlockDomain = (email: string) => {
  const d = domainOf(email);
  return d.includes('.') && !SHARED_DOMAINS.has(d);
};

/** What to block along with a decision: nobody, the address, or everyone at its domain. */
export type BlockScope = 'none' | 'address' | 'domain';

/** The pattern that blocks this address ("domain" falls back to the address on webmail). */
export function senderPattern(email: string, scope: Exclude<BlockScope, 'none'>) {
  const e = email.trim().toLowerCase();
  if (!e.includes('@')) return null;
  return scope === 'domain' && canBlockDomain(e) ? `@${domainOf(e)}` : e;
}

/** True when the address is covered by the pattern (exact address, or anyone at the domain). */
export const matchesPattern = (email: string, pattern: string) => {
  const e = email.trim().toLowerCase();
  return pattern.startsWith('@') ? e.endsWith(pattern) : e === pattern;
};

/** The blocked pattern that matches this address, if any. */
export async function blockedBy(email: string | null | undefined) {
  const e = (email ?? '').trim().toLowerCase();
  if (!e.includes('@')) return null;
  const patterns = [e, `@${domainOf(e)}`];
  const [hit] = await getDb()
    .select({ pattern: blockedSenders.pattern })
    .from(blockedSenders)
    .where(inArray(blockedSenders.pattern, patterns));
  return hit?.pattern ?? null;
}

/** An address or a domain typed by an admin. */
export const BlockPattern = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .transform((p) => (p.includes('@') ? p : `@${p}`))
  .pipe(
    z
      .string()
      .regex(
        /^([^@\s]+@|@)[^@\s]+\.[^@\s]+$/,
        'Enter an address (name@example.com) or a domain (@example.com).',
      )
      .refine((p) => !p.startsWith('@') || !SHARED_DOMAINS.has(p.slice(1)), {
        message: 'That domain is shared by many people: block the address instead.',
      }),
  );

export async function blockSender(pattern: string, actor: string) {
  await getDb().insert(blockedSenders).values({ pattern, createdBy: actor }).onConflictDoNothing();
}

export async function unblockSender(pattern: string) {
  await getDb().delete(blockedSenders).where(eq(blockedSenders.pattern, pattern));
}

export const listBlockedSenders = () =>
  getDb().select().from(blockedSenders).orderBy(desc(blockedSenders.createdAt));

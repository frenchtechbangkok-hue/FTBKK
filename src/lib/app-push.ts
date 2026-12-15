/**
 * Push notifications for the board's phone app, through Expo's push service (it forwards to
 * Apple and Google). Two kinds, each switchable per phone in the app's Settings:
 * - "New to review": every 5 minutes (cron), one notification per phone that gathers what arrived
 *   since its last one: members to review, listing requests, contact messages;
 * - "Event today": at 09:00 Bangkok on the day of a published event, with its registrations.
 * The optional secret EXPO_ACCESS_TOKEN is sent when set (Expo's "enhanced push security").
 */
import { env } from 'cloudflare:workers';
import { and, eq, gt, gte, isNotNull, isNull, lt } from 'drizzle-orm';
import { getDb } from '../db';
import { appDevices, events, members, submissions, type AppDevice } from '../db/schema';
import { moderationQueue } from './cron-directory';
import { registrationCount } from './registrations';
import { formatTime } from './format';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const OFFSET = 7 * 3600_000; // Asia/Bangkok

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  /** What the app opens when the notification is tapped. */
  data: { screen: string; id?: number };
  sound?: 'default';
}

export const isExpoToken = (t: string) => /^Expo(nent)?PushToken\[[\w-]+\]$/.test(t);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface NewItems {
  members: Date[];
  listings: Date[];
  messages: Date[];
}

/** The "New to review" notification for one phone, or null when nothing new arrived for it. */
export function waitingMessage(
  items: NewItems,
  since: Date | null,
): Omit<PushMessage, 'to'> | null {
  const after = (dates: Date[]) => dates.filter((d) => !since || d > since).length;
  const m = after(items.members);
  const l = after(items.listings);
  const s = after(items.messages);
  if (!m && !l && !s) return null;
  const parts = [
    m && plural(m, 'new member'),
    l && plural(l, 'listing request'),
    s && plural(s, 'message'),
  ].filter(Boolean);
  // The tap opens the screen of the only kind, else the home screen.
  const screen = m && !l && !s ? 'members' : l && !m && !s ? 'listings' : 'home';
  return {
    title: 'New to review',
    body: `${parts.join(', ')}. Tap to see them.`,
    data: { screen },
    sound: 'default',
  };
}

/** Sends to Expo in batches of 100; returns the tokens Expo says are no longer valid. */
export async function sendPush(messages: PushMessage[]) {
  const gone: string[] = [];
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    const secret = (env as unknown as { EXPO_ACCESS_TOKEN?: string }).EXPO_ACCESS_TOKEN;
    if (secret) headers.Authorization = `Bearer ${secret}`;
    let res: Response;
    try {
      res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch),
      });
    } catch (e) {
      console.warn('[app-push] Expo unreachable', e);
      continue;
    }
    if (!res.ok) {
      console.warn('[app-push] Expo answered', res.status, (await res.text()).slice(0, 300));
      continue;
    }
    const { data } = (await res.json()) as {
      data?: { status: string; details?: { error?: string } }[];
    };
    (data ?? []).forEach((t, j) => {
      if (t.status === 'ok') sent++;
      else if (t.details?.error === 'DeviceNotRegistered') gone.push(batch[j]!.to);
    });
  }
  if (gone.length) {
    const db = getDb();
    for (const token of gone)
      await db.update(appDevices).set({ pushToken: null }).where(eq(appDevices.pushToken, token));
  }
  return { sent, gone: gone.length };
}

const pushDevices = (where: ReturnType<typeof and>) =>
  getDb()
    .select()
    .from(appDevices)
    .where(and(isNotNull(appDevices.pushToken), where));

/** The cron's "New to review" job. */
export async function pushNewToReview(now: Date) {
  const db = getDb();
  const devices = await pushDevices(eq(appDevices.notifyWaiting, true));
  if (!devices.length) return 'no phones';
  const since = new Date(
    Math.min(...devices.map((d) => (d.notifiedUntil ?? d.createdAt).getTime())),
  );
  const [newMembers, messages, queue] = await Promise.all([
    db
      .select({ at: members.confirmedAt })
      .from(members)
      .where(
        and(
          eq(members.status, 'active'),
          isNull(members.reviewedAt),
          gt(members.confirmedAt, since),
        ),
      ),
    db
      .select({ at: submissions.createdAt })
      .from(submissions)
      .where(and(eq(submissions.status, 'new'), gt(submissions.createdAt, since))),
    moderationQueue(),
  ]);
  const items: NewItems = {
    members: newMembers.map((m) => m.at!).filter(Boolean),
    messages: messages.map((m) => m.at),
    listings: [
      ...queue.pendingOrgs.map((o) => o.submittedAt ?? o.updatedAt),
      ...queue.changes.map((c) => c.change.createdAt),
      ...queue.pendingClaims.map((c) => c.claim.createdAt),
      ...queue.applications.map((a) => a.app.createdAt),
    ],
  };
  const out: PushMessage[] = [];
  const notified: AppDevice[] = [];
  for (const d of devices) {
    const msg = waitingMessage(items, d.notifiedUntil ?? d.createdAt);
    if (msg) {
      out.push({ ...msg, to: d.pushToken! });
      notified.push(d);
    }
  }
  if (!out.length) return 'nothing new';
  // Marked first: a slow or failing Expo never makes the same notification repeat every 5 minutes.
  for (const d of notified)
    await db.update(appDevices).set({ notifiedUntil: now }).where(eq(appDevices.id, d.id));
  return sendPush(out);
}

/** Bangkok midnight to midnight around `now`. */
function bangkokDay(now: Date) {
  const b = new Date(now.getTime() + OFFSET);
  const from = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - OFFSET);
  return { from, to: new Date(from.getTime() + 86400_000) };
}

export function eventTodayMessage(e: {
  id: number;
  title: string;
  startsAt: Date;
  registered: number;
  capacity: number | null;
  noRegistration: boolean;
  noCheckIn: boolean;
}): Omit<PushMessage, 'to'> {
  const seats = e.noRegistration
    ? 'No registration needed.'
    : `${e.registered}${e.capacity ? ` of ${e.capacity}` : ''} registered.`;
  return {
    title: `Today: ${e.title}`,
    body: `Starts at ${formatTime(e.startsAt)}. ${seats}${e.noCheckIn || e.noRegistration ? '' : ' Tap for check-in.'}`,
    data: { screen: 'event', id: e.id },
    sound: 'default',
  };
}

/** The daily job (09:00 Bangkok): one notification per event happening today. */
export async function pushEventsToday(now: Date) {
  const day = bangkokDay(now);
  const today = await getDb()
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      capacity: events.capacity,
      noRegistration: events.noRegistration,
      noCheckIn: events.noCheckIn,
      registered: registrationCount(['registered', 'attended']),
    })
    .from(events)
    .where(
      and(
        eq(events.status, 'published'),
        gte(events.startsAt, day.from),
        lt(events.startsAt, day.to),
      ),
    );
  if (!today.length) return 'no event today';
  const devices = await pushDevices(eq(appDevices.notifyEvents, true));
  if (!devices.length) return 'no phones';
  return sendPush(
    today.flatMap((e) => devices.map((d) => ({ ...eventTodayMessage(e), to: d.pushToken! }))),
  );
}

/**
 * Push notifications for the board's phone app, through Expo's push service (it forwards to
 * Apple and Google): the messages and the sending. Who gets which is each person's choice
 * (lib/alerts.ts), and lib/alerts-send.ts decides when:
 * - "New to review": every 5 minutes (cron), one notification per phone that gathers what arrived
 *   since its last one: members to review, listing requests, contact messages;
 * - "New blog post", "Event today", the Monday summary.
 * The optional secret EXPO_ACCESS_TOKEN is sent when set (Expo's "enhanced push security").
 */
import { env } from 'cloudflare:workers';
import { and, eq, gte, isNotNull, lt } from 'drizzle-orm';
import { getDb } from '../db';
import { appDevices, events } from '../db/schema';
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
  const screen =
    m && !l && !s ? 'members' : l && !m && !s ? 'listings' : s && !m && !l ? 'messages' : 'home';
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

/** The phones that can get notifications (allowed on the phone). */
export const pushDevices = () =>
  getDb().select().from(appDevices).where(isNotNull(appDevices.pushToken));

/** The "New blog post" notification for one phone, or null when no post went live for it. */
export function postsMessage(
  posts: { at: Date; title: string; id: number }[],
  since: Date | null,
): Omit<PushMessage, 'to'> | null {
  const fresh = posts.filter((p) => !since || p.at > since);
  if (!fresh.length) return null;
  return fresh.length === 1
    ? {
        title: 'New blog post',
        body: fresh[0]!.title,
        data: { screen: 'post', id: fresh[0]!.id },
        sound: 'default',
      }
    : {
        title: 'New blog posts',
        body: fresh.map((p) => p.title).join(' · '),
        data: { screen: 'posts' },
        sound: 'default',
      };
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

/** Today's published events (Bangkok), with their registrations. */
export async function eventsToday(now: Date) {
  const day = bangkokDay(now);
  const today = await getDb()
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      venue: events.venue,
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
  return today;
}

/** Sends one notification to the phones of these people. */
export async function pushTo(people: Set<string>, msg: Omit<PushMessage, 'to'>) {
  if (!people.size) return 'nobody';
  const devices = (await pushDevices()).filter((d) => people.has(d.email.toLowerCase()));
  if (!devices.length) return 'no phones';
  return sendPush(devices.map((d) => ({ ...msg, to: d.pushToken! })));
}

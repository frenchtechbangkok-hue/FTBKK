/**
 * The team's alerts, and who gets each one how: by push notification on the phone app, by email,
 * both or neither. Each admin chooses for themselves (Settings > My alerts on the website, or
 * Settings in the phone app); without a choice the defaults below apply, which are what the site
 * did before the choice existed.
 *
 * Who can get alerts: the addresses of Settings > General > Admin notifications (emails) and the
 * people of Settings > Mobile app (push on their phones, and emails once they turn them on).
 * Anyone else gets nothing, whatever they saved.
 */
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { alertPrefs, type AlertPrefsRow } from '../db/schema';
import { adminNotifyEmails } from './orgs';
import { getSettings, type Settings } from './settings';

export type Channel = 'push' | 'email';

export interface AlertDef {
  key: AlertKey;
  label: string;
  /** When it comes and what it says. */
  hint: string;
  /** Defaults for the people on Settings > Admin notifications (email) and phones (push). */
  push: boolean;
  email: boolean;
}

export const ALERT_KEYS = [
  'newMember',
  'listing',
  'message',
  'blogPost',
  'weeklySummary',
  'eventTomorrow',
  'eventToday',
] as const;
export type AlertKey = (typeof ALERT_KEYS)[number];

export const ALERTS: AlertDef[] = [
  {
    key: 'newMember',
    label: 'New member',
    hint: 'Someone joins and is waiting for a review. What arrives within 5 minutes comes together.',
    push: true,
    email: false,
  },
  {
    key: 'listing',
    label: 'Ecosystem listing to validate',
    hint: 'A new listing, a claim, a listing change or a company membership application.',
    push: true,
    email: false,
  },
  {
    key: 'message',
    label: 'Contact form message',
    hint: 'The email has the whole message: reply to it to answer the sender.',
    push: true,
    email: true,
  },
  {
    key: 'blogPost',
    label: 'Blog post published',
    hint: 'A post goes live on the site, also a scheduled one at its time.',
    push: false,
    email: false,
  },
  {
    key: 'weeklySummary',
    label: 'Weekly summary',
    hint: 'Monday 9:00: what is waiting, the week that ended and what is coming up.',
    push: false,
    email: true,
  },
  {
    key: 'eventTomorrow',
    label: 'Event tomorrow',
    hint: '9:00 the day before an event with registration: key figures, attendee notes, check-in link.',
    push: false,
    email: true,
  },
  {
    key: 'eventToday',
    label: 'Event today',
    hint: '9:00 on the day of an event, with its registrations and check-in.',
    push: true,
    email: false,
  },
];

export type AlertPrefs = Record<AlertKey, { push: boolean; email: boolean }>;
export type StoredPrefs = Partial<Record<string, { push?: boolean; email?: boolean }>>;

const norm = (e: string) => e.trim().toLowerCase();

/**
 * A person's choices: what they saved, else the defaults. Emails are on by default only for the
 * addresses of Settings > Admin notifications (who got them before), never for the others.
 */
export function resolvePrefs(stored: StoredPrefs | null | undefined, onTeamList: boolean) {
  const out = {} as AlertPrefs;
  for (const a of ALERTS) {
    const s = stored?.[a.key];
    out[a.key] = {
      push: s?.push ?? a.push,
      email: s?.email ?? (onTeamList && a.email),
    };
  }
  return out;
}

/** The changes to save: only known alerts and channels, as booleans. */
export function cleanPrefs(input: unknown): StoredPrefs {
  const out: StoredPrefs = {};
  if (!input || typeof input !== 'object') return out;
  for (const key of ALERT_KEYS) {
    const v = (input as Record<string, unknown>)[key];
    if (!v || typeof v !== 'object') continue;
    const entry: { push?: boolean; email?: boolean } = {};
    for (const c of ['push', 'email'] as const) {
      const b = (v as Record<string, unknown>)[c];
      if (typeof b === 'boolean') entry[c] = b;
    }
    if (Object.keys(entry).length) out[key] = entry;
  }
  return out;
}

export interface AlertPerson {
  email: string;
  /** On Settings > Admin notifications: email defaults apply. */
  onTeamList: boolean;
  /** On Settings > Mobile app. */
  appUser: boolean;
  prefs: AlertPrefs;
  row: AlertPrefsRow | null;
}

/** Everyone who can get alerts, with their choices. */
export async function alertPeople(settings?: Settings): Promise<AlertPerson[]> {
  const s = settings ?? (await getSettings());
  const team = (await adminNotifyEmails(s)).map(norm);
  const app = s.appUsers.map(norm);
  const rows = await getDb()
    .select()
    .from(alertPrefs)
    .catch(() => [] as AlertPrefsRow[]);
  const byEmail = new Map(rows.map((r) => [r.email, r]));
  return [...new Set([...team, ...app])].map((email) => {
    const row = byEmail.get(email) ?? null;
    const onTeamList = team.includes(email);
    return {
      email,
      onTeamList,
      appUser: app.includes(email),
      prefs: resolvePrefs(row?.prefs, onTeamList),
      row,
    };
  });
}

/** The addresses that want this alert by email. */
export async function alertEmails(key: AlertKey, settings?: Settings) {
  return (await alertPeople(settings)).filter((p) => p.prefs[key].email).map((p) => p.email);
}

/** The people (emails) that want this alert on their phones. */
export async function pushPeople(key: AlertKey, settings?: Settings) {
  return new Set(
    (await alertPeople(settings)).filter((p) => p.prefs[key].push).map((p) => p.email),
  );
}

/** One person's choices, and whether alerts can reach them at all. */
export async function prefsFor(email: string, settings?: Settings) {
  const e = norm(email);
  const person = (await alertPeople(settings)).find((p) => p.email === e);
  if (person) return person;
  const [row] = await getDb()
    .select()
    .from(alertPrefs)
    .where(eq(alertPrefs.email, e))
    .catch(() => [] as AlertPrefsRow[]);
  return {
    email: e,
    onTeamList: false,
    appUser: false,
    prefs: resolvePrefs(row?.prefs, false),
    row: row ?? null,
  } satisfies AlertPerson;
}

/**
 * Saves changes to one person's choices (merged with what they saved before). The gathered email
 * starts from now, so turning it on never sends what arrived before.
 */
export async function savePrefs(email: string, changes: StoredPrefs, now = new Date()) {
  const e = norm(email);
  const db = getDb();
  const [row] = await db.select().from(alertPrefs).where(eq(alertPrefs.email, e));
  const merged: StoredPrefs = { ...(row?.prefs ?? {}) };
  for (const [k, v] of Object.entries(changes)) merged[k] = { ...merged[k], ...v };
  await db
    .insert(alertPrefs)
    .values({
      email: e,
      prefs: merged as AlertPrefsRow['prefs'],
      emailedUntil: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: alertPrefs.email,
      set: {
        prefs: merged as AlertPrefsRow['prefs'],
        updatedAt: now,
        emailedUntil: row?.emailedUntil ?? now,
      },
    });
  return { before: row?.prefs ?? {}, after: merged };
}

/** "Push and email", "Push", "Email" or "Off", for lists. */
export const channelsLabel = (c: { push: boolean; email: boolean }) =>
  c.push && c.email ? 'Push and email' : c.push ? 'Push' : c.email ? 'Email' : 'Off';

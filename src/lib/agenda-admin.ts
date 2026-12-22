// Admin > Tech agenda: the forms of To review, Published, Sources and an event's own page.
import { z } from 'zod';
import { and, asc, count, desc, eq, gte, inArray, lt, or } from 'drizzle-orm';
import { getDb } from '../db';
import { agendaEvents, agendaSources, type AgendaEvent } from '../db/schema';
import { REGION_KEYS, TOPICS, notesFor, tzFor, urlKey, zonedToUtc } from './agenda';
import { audit } from './orgs';
import { saveSettings } from './settings';
import { dateFormat } from './format';

const id = z.coerce.number().int().positive();

/** Buttons on an event card (To review, Published). */
export const EventAction = z.object({
  action: z.enum(['publish', 'reject', 'hide', 'merge', 'review']),
  id,
  addSource: z.boolean().default(false),
});

/** Add a source, or change one (Sources tab, the source's row). */
export const SourceForm = z.object({
  name: z.string().trim().max(120).default(''),
  url: z
    .string()
    .trim()
    .max(1000)
    .transform((s) => (/^https?:\/\//i.test(s) ? s : `https://${s}`))
    .pipe(z.url('Enter the address of a page that lists events.')),
  region: z.enum(REGION_KEYS),
  frequency: z.enum(['daily', 'weekly']).default('daily'),
  publish: z.enum(['review', 'auto']).default('review'),
});

export const SourceAction = z.object({
  action: z.enum(['check', 'pause', 'resume', 'delete']),
  id,
});

/** What the AI counts as a tech event, and the regions kept. */
export const ScoutingForm = z.object({
  lookFor: z.string().trim().max(1000).default(''),
  regions: z.array(z.enum(REGION_KEYS)).default([]),
});

const lines = (s: string, max: number) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, max);

/** The edit form of one event (times typed in the event's own time zone). */
export const EventForm = z.object({
  title: z.string().trim().min(1, 'Give the event a title.').max(200),
  url: z.url('Enter the event website.').max(1000),
  organiser: z.string().trim().max(120).default(''),
  starts: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Give the start date and time.'),
  ends: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/)
    .default(''),
  region: z.enum(REGION_KEYS),
  city: z.string().trim().max(80).default(''),
  venue: z.string().trim().max(200).default(''),
  address: z.string().trim().max(300).default(''),
  price: z.string().trim().max(60).default(''),
  isFree: z.enum(['', 'yes', 'no']).default(''),
  language: z.string().trim().max(60).default(''),
  topics: z.array(z.enum(TOPICS)).max(3, 'Choose up to 3 topics.').default([]),
  summary: z.string().trim().max(400).default(''),
  description: z.string().trim().max(5000).default(''),
  program: z.string().max(4000).default(''),
  lineup: z.string().max(4000).default(''),
  big: z.boolean().default(false),
  status: z.enum(['review', 'published', 'hidden']),
});

/** "09:00 Opening keynote" lines ↔ program items. */
export function programFromText(text: string) {
  return lines(text, 30).map((l) => {
    const m = /^(\d{1,2}[:.h]\d{2})\s*[-–:]?\s*(.+)$/.exec(l);
    return m ? { time: m[1]!.replace(/[.h]/, ':'), title: m[2]!.trim() } : { time: '', title: l };
  });
}
export const programText = (p: AgendaEvent['program']) =>
  p.map((i) => [i.time, i.title].filter(Boolean).join(' ')).join('\n');

/** A UTC time as "YYYY-MM-DDTHH:MM" in the event's zone, for a datetime-local input. */
export function localInput(d: Date | null, tz: string) {
  if (!d) return '';
  const parts = dateFormat('en-CA', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(d);
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '00';
  return `${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}`;
}

/**
 * Publish, Not relevant, Hide, Back to review or Merge on one event (the web admin's buttons and
 * the phone app), with its Actions log entry.
 */
export async function applyEventAction(
  e: AgendaEvent,
  action: z.infer<typeof EventAction>['action'],
  actor: string,
) {
  if (action === 'merge') {
    const { mergeInto } = await import('./agenda-run');
    await mergeInto(e);
  } else {
    const status = (
      { publish: 'published', reject: 'rejected', hide: 'hidden', review: 'review' } as const
    )[action];
    await getDb()
      .update(agendaEvents)
      .set({
        status,
        publishedAt: action === 'publish' ? (e.publishedAt ?? new Date()) : e.publishedAt,
        dupOf: action === 'publish' ? null : e.dupOf,
        updatedAt: new Date(),
      })
      .where(eq(agendaEvents.id, e.id));
  }
  await audit(actor, action, 'agenda_event', e.id, null, { title: e.title });
}

export async function eventById(eventId: number) {
  const [e] = await getDb()
    .select()
    .from(agendaEvents)
    .where(eq(agendaEvents.id, eventId))
    .limit(1);
  return e ?? null;
}

export async function saveEvent(e: AgendaEvent, f: z.infer<typeof EventForm>, actor: string) {
  const tz = tzFor(f.region, f.city);
  const startsAt = zonedToUtc(f.starts, tz);
  const endsAt = f.ends ? zonedToUtc(f.ends, tz) : null;
  const values = {
    title: f.title,
    url: f.url,
    urlKey: urlKey(f.url),
    organiser: f.organiser || null,
    startsAt,
    endsAt,
    tz,
    region: f.region,
    city: f.city || (f.region === 'online' ? 'Online' : null),
    venue: f.venue || null,
    address: f.address || null,
    price: f.price || (f.isFree === 'yes' ? 'Free' : null),
    isFree: f.isFree === '' ? null : f.isFree === 'yes',
    language: f.language || null,
    topics: f.topics,
    summary: f.summary || null,
    description: f.description || null,
    program: programFromText(f.program),
    lineup: lines(f.lineup, 30),
    big: f.big,
    status: f.status,
    adminEdited: true,
    // Saved by the team: never read again (the cron would not change it anyway).
    nextCheckAt: null,
    dupOf: null,
    publishedAt: f.status === 'published' ? (e.publishedAt ?? new Date()) : e.publishedAt,
    updatedAt: new Date(),
  };
  const notes = notesFor({ ...values, imageKey: e.imageKey });
  await getDb()
    .update(agendaEvents)
    .set({ ...values, notes })
    .where(eq(agendaEvents.id, e.id));
  await audit(
    actor,
    'update',
    'agenda_event',
    e.id,
    { title: e.title },
    { title: f.title, status: f.status },
  );
}

/** The counts on the tabs and the figures at the top of the page. */
export async function agendaFigures(now = new Date()) {
  const db = getDb();
  const day = new Date(now.getTime() - 24 * 3600_000);
  const [byStatus, today] = await Promise.all([
    db
      .select({ status: agendaEvents.status, n: count() })
      .from(agendaEvents)
      .where(
        or(gte(agendaEvents.startsAt, now), inArray(agendaEvents.status, ['review', 'pending'])),
      )
      .groupBy(agendaEvents.status),
    db
      .select({ status: agendaEvents.status, n: count() })
      .from(agendaEvents)
      .where(gte(agendaEvents.createdAt, day))
      .groupBy(agendaEvents.status),
  ]);
  const n = (rows: typeof byStatus, s: string) => rows.find((r) => r.status === s)?.n ?? 0;
  return {
    review: n(byStatus, 'review'),
    pending: n(byStatus, 'pending'),
    published: n(byStatus, 'published'),
    foundToday: today.reduce((a, r) => a + r.n, 0),
    publishedToday: n(today, 'published'),
  };
}

export async function reviewList() {
  return getDb()
    .select()
    .from(agendaEvents)
    .where(eq(agendaEvents.status, 'review'))
    .orderBy(asc(agendaEvents.startsAt))
    .limit(100);
}

export async function publishedList(view: 'upcoming' | 'past' | 'hidden', now = new Date()) {
  const db = getDb();
  if (view === 'hidden')
    return db
      .select()
      .from(agendaEvents)
      .where(inArray(agendaEvents.status, ['hidden', 'rejected']))
      .orderBy(desc(agendaEvents.updatedAt))
      .limit(200);
  return db
    .select()
    .from(agendaEvents)
    .where(
      and(
        eq(agendaEvents.status, 'published'),
        view === 'upcoming' ? gte(agendaEvents.startsAt, now) : lt(agendaEvents.startsAt, now),
      ),
    )
    .orderBy(view === 'upcoming' ? asc(agendaEvents.startsAt) : desc(agendaEvents.startsAt))
    .limit(300);
}

export async function sourceList() {
  return getDb()
    .select()
    .from(agendaSources)
    .orderBy(asc(agendaSources.region), asc(agendaSources.name));
}

export async function addSource(f: z.infer<typeof SourceForm>, actor: string) {
  const name = f.name || new URL(f.url).hostname.replace(/^www\./, '');
  const [row] = await getDb()
    .insert(agendaSources)
    .values({ ...f, name, nextCheckAt: new Date() })
    .onConflictDoNothing()
    .returning();
  if (row) await audit(actor, 'add-source', 'agenda_source', row.id, null, { name, url: f.url });
  return row ?? null;
}

export async function saveScouting(f: z.infer<typeof ScoutingForm>, actor: string) {
  await saveSettings({ agendaLookFor: f.lookFor, agendaRegions: f.regions });
  await audit(actor, 'scouting', 'agenda_source', null, null, f);
}

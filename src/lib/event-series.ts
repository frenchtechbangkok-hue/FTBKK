import { and, asc, eq, gt } from 'drizzle-orm';
import { getDb } from '../db';
import { events, type Event } from '../db/schema';
import { eventKind } from './event-covers';
import { slugify } from './format';
import { joinNames } from './sponsors';
import { registerForEvent, type RegisterOutcome } from './registrations';

/**
 * One registration for a whole series: /events/series/<slug> registers for every coming event of
 * a series the team named itself (the event form's "Other" type, e.g. "FT Exchange"), each
 * registration exactly as if made on that event's page (its confirmation, ticket, join link,
 * calendar invitation and reminder). The recurring formats (Connect, Talk, Select) never get one:
 * registering for every coming Connect at once is not what anyone means.
 */

export const seriesSlug = (name: string) => slugify(name);
export const seriesPath = (name: string) => `/events/series/${seriesSlug(name)}`;

export interface EventSeries {
  name: string;
  slug: string;
  /** Its coming events open to everyone (published, listed, not private, with registration). */
  events: Event[];
}

/** Whether an event's series can have a combined registration at all. */
export const seriesCanCombine = (series: string | null | undefined) =>
  !!series && eventKind(series) === 'other' && series.trim().toLowerCase() !== 'other';

/** The coming events of a series an outsider can register for, first one first. */
export function combinable(list: Event[], now: Date) {
  return list.filter(
    (e) =>
      e.status === 'published' &&
      e.listed &&
      !e.inviteOnly &&
      !e.noRegistration &&
      e.startsAt.getTime() > now.getTime(),
  );
}

/**
 * The series behind /events/series/<slug>, when it has at least two coming events to register
 * for (one event alone has its own page). Null otherwise.
 */
export async function seriesBySlug(slug: string, now = new Date()): Promise<EventSeries | null> {
  const coming = await getDb()
    .select()
    .from(events)
    .where(and(eq(events.status, 'published'), gt(events.startsAt, now)))
    .orderBy(asc(events.startsAt));
  const mine = combinable(
    coming.filter((e) => seriesCanCombine(e.series) && seriesSlug(e.series) === slug),
    now,
  );
  if (mine.length < 2) return null;
  return { name: mine[0]!.series, slug, events: mine };
}

/**
 * Where /events/series/<slug> sends people once it has fewer than two coming events (links in
 * emails and posts outlive the first event): the one event still to come, otherwise the series'
 * latest event. Null when no published event carries that series.
 */
export async function seriesFallbackPath(slug: string, now = new Date()): Promise<string | null> {
  const all = (
    await getDb()
      .select()
      .from(events)
      .where(eq(events.status, 'published'))
      .orderBy(asc(events.startsAt))
  ).filter(
    (e) => e.listed && !e.inviteOnly && seriesCanCombine(e.series) && seriesSlug(e.series) === slug,
  );
  const next =
    combinable(all, now)[0] ?? all.filter((e) => e.startsAt.getTime() > now.getTime())[0];
  const target = next ?? all.at(-1);
  return target ? `/events/${target.slug}` : null;
}

/** The series an event belongs to, when it has a combined registration (for its page's link). */
export async function seriesOf(event: Pick<Event, 'series'>, now = new Date()) {
  if (!seriesCanCombine(event.series)) return null;
  return seriesBySlug(seriesSlug(event.series), now);
}

/** "A and B": how emails name the events a series registration is for. */
export const seriesLabel = (s: EventSeries) => joinNames(s.events.map((e) => e.title));

export interface SeriesOutcome {
  event: Event;
  outcome: RegisterOutcome;
}

/** Registers one person for each event, one after the other, as the event page would. */
export async function registerForAll(
  list: Event[],
  data: Parameters<typeof registerForEvent>[1],
  opts: { memberPriority: boolean; now?: Date },
): Promise<SeriesOutcome[]> {
  const out: SeriesOutcome[] = [];
  for (const event of list) out.push({ event, outcome: await registerForEvent(event, data, opts) });
  return out;
}

/**
 * After someone joined (or claimed their membership) from a series registration: the other
 * events of that series, besides the one their link registers them for. Only when that event
 * really is part of the series, so a hand-edited link can't add anything else.
 */
export async function otherSeriesEvents(slug: string, anchorId: number, now = new Date()) {
  if (!slug) return [];
  const s = await seriesBySlug(slug.slice(0, 100), now);
  if (!s || !s.events.some((e) => e.id === anchorId)) return [];
  return s.events.filter((e) => e.id !== anchorId);
}

/** Query string for the member page: how each registration went ("&event=a,b&reg=x,y"). */
export function registrationsQuery(
  list: { event: { slug: string }; outcome: { status: string } }[],
) {
  if (!list.length) return '';
  const slugs = list.map((r) => encodeURIComponent(r.event.slug)).join(',');
  const regs = list.map((r) => r.outcome.status).join(',');
  return `&event=${slugs}&reg=${regs}`;
}

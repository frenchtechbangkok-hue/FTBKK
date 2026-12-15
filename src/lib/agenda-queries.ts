// What the public Tech agenda pages read (no AI or fetching code: lib/agenda-run.ts does that).
import { and, asc, eq, gte, isNotNull, ne, or, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { agendaEvents } from '../db/schema';

/** Live events not over yet (an event without an end counts until 6 hours after it starts). */
const upcoming = (now: Date) =>
  and(
    eq(agendaEvents.status, 'published'),
    isNotNull(agendaEvents.startsAt),
    or(
      gte(agendaEvents.endsAt, now),
      gte(agendaEvents.startsAt, new Date(now.getTime() - 6 * 3600_000)),
    ),
  );

export async function upcomingAgenda(now = new Date()) {
  return getDb()
    .select()
    .from(agendaEvents)
    .where(upcoming(now))
    .orderBy(asc(agendaEvents.startsAt))
    .limit(400);
}

export async function agendaBySlug(slug: string) {
  const [e] = await getDb()
    .select()
    .from(agendaEvents)
    .where(and(eq(agendaEvents.slug, slug), eq(agendaEvents.status, 'published')))
    .limit(1);
  return e ?? null;
}

/** Three more events to show under one: the same region first, then the soonest. */
export async function moreAgenda(e: { id: number; region: string }, now = new Date()) {
  return getDb()
    .select()
    .from(agendaEvents)
    .where(and(upcoming(now), ne(agendaEvents.id, e.id)))
    .orderBy(sql`${agendaEvents.region} = ${e.region} desc`, asc(agendaEvents.startsAt))
    .limit(3);
}

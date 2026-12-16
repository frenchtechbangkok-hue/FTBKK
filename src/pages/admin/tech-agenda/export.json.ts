import type { APIRoute } from 'astro';
import { inArray } from 'drizzle-orm';
import { getDb } from '../../../db';
import { agendaEvents } from '../../../db/schema';

// Admin only (guarded in middleware). Website > Tech agenda > "Download for review": every event
// waiting, published or pending, with what was read, as JSON. Used to review the agenda by hand
// (or with Claude) and to load the decisions back through a migration.
export const GET: APIRoute = async () => {
  const rows = await getDb()
    .select()
    .from(agendaEvents)
    .where(inArray(agendaEvents.status, ['pending', 'review', 'published']));
  const list = rows.map((e) => ({
    id: e.id,
    status: e.status,
    title: e.title,
    url: e.url,
    urlKey: e.urlKey,
    listingUrl: e.listingUrl,
    foundVia: e.foundVia,
    region: e.region,
    city: e.city,
    venue: e.venue,
    address: e.address,
    startsAt: e.startsAt?.toISOString() ?? null,
    endsAt: e.endsAt?.toISOString() ?? null,
    tz: e.tz,
    price: e.price,
    isFree: e.isFree,
    organiser: e.organiser,
    topics: e.topics,
    summary: e.summary,
    lineup: e.lineup,
    big: e.big,
    imageUrl: e.imageUrl,
    hasPicture: !!e.imageKey,
    checks: e.checks,
    notes: e.notes,
    adminEdited: e.adminEdited,
    dupOf: e.dupOf,
  }));
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), events: list }, null, 1), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="tech-agenda-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
};

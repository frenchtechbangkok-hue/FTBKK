import type { APIRoute } from 'astro';
import { agendaBySlug } from '../../../lib/agenda-queries';
import { eventIcs } from '../../../lib/ics';

export const GET: APIRoute = async ({ params }) => {
  const e = await agendaBySlug(params.slug!);
  if (!e?.startsAt) return new Response('Not found', { status: 404 });
  const body = eventIcs({
    slug: `agenda-${e.slug}`,
    title: e.title,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    venue: e.venue,
    address: e.address,
    summary: e.summary,
    // The organiser's page: that is where people register.
    url: e.url,
    online: e.region === 'online',
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${e.slug}.ics"`,
      'Cache-Control': 'public, s-maxage=60',
    },
  });
};

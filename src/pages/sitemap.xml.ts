import type { APIRoute } from 'astro';
import { upcomingAgenda } from '../lib/agenda-queries';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../db';
import { newsletters } from '../db/schema';
import { siteUrl } from '../lib/site';
import { linkOnline } from '../lib/guides';
import { getSettings } from '../lib/settings';
import {
  allPosts,
  categoriesWithCounts,
  pastEvents,
  publishedOrganisations,
  upcomingEvents,
} from '../lib/queries';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Built from D1 on each request (edge-cached for an hour). */
export const GET: APIRoute = async () => {
  const [up, past, posts, cats, orgs, settings, letters] = await Promise.all([
    upcomingEvents(),
    pastEvents(),
    allPosts(),
    categoriesWithCounts(),
    publishedOrganisations(),
    getSettings(),
    getDb()
      .select({ slug: newsletters.slug, updatedAt: newsletters.updatedAt })
      .from(newsletters)
      .where(and(eq(newsletters.status, 'sent'), eq(newsletters.webPage, true)))
      .catch(() => []),
  ]);
  const agenda = await upcomingAgenda().catch(() => []);
  const urls: { loc: string; lastmod?: Date }[] = [
    { loc: '' },
    { loc: 'ecosystem' },
    { loc: 'ecosystem/submit' },
    { loc: 'events' },
    { loc: 'blog' },
    { loc: 'tech-pulse' },
    { loc: 'tech-agenda' },
    // The guides are listed once they are online (Admin > Website > Guide pages).
    ...['founders-guide', 'expand-to-thailand', 'come-work-in-france']
      .filter((loc) => linkOnline(settings, `/${loc}`))
      .map((loc) => ({ loc })),
    { loc: 'about' },
    { loc: 'th' },
    { loc: 'join' },
    { loc: 'code-of-conduct' },
    { loc: 'privacy' },
    ...[...up, ...past].map((e) => ({ loc: `events/${e.slug}`, lastmod: e.updatedAt })),
    ...posts
      .filter((p) => !p.noindex)
      .map((p) => ({ loc: `blog/${p.slug}`, lastmod: p.updatedAt })),
    ...cats.filter((c) => c.count > 0).map((c) => ({ loc: `blog/category/${c.slug}` })),
    ...orgs.map((o) => ({ loc: `ecosystem/${o.slug}`, lastmod: o.updatedAt })),
    ...(letters.length ? [{ loc: 'newsletters' }] : []),
    ...letters.map((l) => ({ loc: `newsletters/${l.slug}`, lastmod: l.updatedAt })),
    ...agenda.map((e) => ({ loc: `tech-agenda/${e.slug}`, lastmod: e.updatedAt })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url><loc>${esc(siteUrl(`/${u.loc}`))}</loc>${u.lastmod ? `<lastmod>${u.lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`,
  )
  .join('\n')}
</urlset>
`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600',
    },
  });
};

// Tech agenda: reads the sources' pages and each new event's own page, with Workers AI where a page
// has no machine-readable events. Runs in the cron (lib/cron.ts): each 5-minute run reads at most
// one source and three event pages, so a run stays short; the daily 09:00 run makes every source due.
// Fetching and the AI are waiting time, not CPU. The pure parts are in lib/agenda.ts.
import { env } from 'cloudflare:workers';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { agendaEvents, agendaSources, type AgendaEvent, type AgendaSource } from '../db/schema';
import {
  AiClassifyAnswer,
  AiDetailAnswer,
  AiListedEvent,
  AiListingAnswer,
  DEFAULT_LOOK_FOR,
  SYSTEM,
  classifyPrompt,
  detailPrompt,
  icsEvents,
  jsonLdEvents,
  listingPrompt,
  nextCheckAt,
  notesFor,
  parseAiJson,
  parseWhen,
  regionOf,
  sameEvent,
  titleSimilarity,
  tzFor,
  urlKey,
  type Candidate,
  type Region,
} from './agenda';
import { RECAP_FALLBACK_MODEL, RECAP_MODEL, answerText } from './ai-recap';
import { getSettings } from './settings';
import { slugify } from './format';
import { randomToken } from './tokens';

const UA =
  'Mozilla/5.0 (compatible; FrenchTechBangkokAgenda/1.0; +https://french-tech-bangkok.com/tech-agenda)';
/** Characters of a page given to the AI (a listing page, an event page). */
const LISTING_CHARS = 40_000;
const DETAIL_CHARS = 24_000;
/** New events saved from one source check, at most. */
const MAX_NEW_PER_CHECK = 60;
/** Note on an event the AI could not sort (it then waits for a review). */
const UNCHECKED = 'The AI could not check that this is a tech event.';
/** Sources and event pages read per cron run. */
const SOURCES_PER_RUN = 2;
const DETAILS_PER_RUN = 3;
const PICTURES_PER_RUN = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type Ai = { run: (model: string, input: unknown) => Promise<unknown> } & Pick<
  Env['AI'],
  'toMarkdown'
>;
const ai = () => env.AI as unknown as Ai;

/** The team's choices (Sources tab): what counts as tech, which regions are kept. */
async function prefs() {
  const s = await getSettings();
  return {
    lookFor: s.agendaLookFor.trim() || DEFAULT_LOOK_FOR,
    regions: new Set<string>(s.agendaRegions.length ? s.agendaRegions : []),
  };
}
const keeps = (regions: Set<string>, r: Region) => !regions.size || regions.has(r);

async function fetchPage(url: string) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,application/xhtml+xml,text/calendar;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en,th;q=0.8,fr;q=0.6',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`The page answered ${res.status}.`);
  const text = await res.text();
  return {
    text: text.slice(0, 3_000_000),
    type: res.headers.get('content-type') ?? '',
    url: res.url || url,
  };
}

/** The page as Markdown (Workers AI's free HTML conversion), links kept; plain text if that fails. */
async function pageText(html: string, max: number) {
  const lean = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, '');
  try {
    const res = await ai().toMarkdown({
      name: 'page.html',
      blob: new Blob([lean], { type: 'text/html' }),
    });
    const md = 'data' in res ? res.data : '';
    if (md.trim()) return md.slice(0, max);
  } catch (e) {
    console.warn('[agenda] toMarkdown failed', e);
  }
  return lean
    .replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>/gi, ' [$1] ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, max);
}

/** Ask the model for a JSON answer: the recap's model, then its fallback. */
async function askAi(prompt: string, maxTokens: number): Promise<unknown> {
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: prompt },
  ];
  let lastError: unknown;
  for (const model of [RECAP_MODEL, RECAP_FALLBACK_MODEL]) {
    try {
      const text = answerText(
        await ai().run(model, {
          messages,
          max_completion_tokens: maxTokens,
          reasoning_effort: 'low',
        }),
      );
      const json = parseAiJson(text);
      if (json) return json;
      lastError = new Error(`No JSON in the answer of ${model}`);
    } catch (e) {
      console.warn('[agenda] model failed', model, e);
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('The AI did not answer.');
}

const ogImage = (html: string) =>
  /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1] ??
  /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i.exec(html)?.[1] ??
  null;

const IMAGE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** Copies the organiser's picture to R2, so the card never depends on their site. */
async function storeImage(url: string, id: number) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(15_000),
    });
    const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
    const ext = IMAGE_EXT[type];
    if (!res.ok || !ext || Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES)
      return null;
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_IMAGE_BYTES || body.byteLength < 1000) return null;
    const key = `agenda/${id}-${randomToken(6)}.${ext}`;
    await env.MEDIA.put(key, body, { httpMetadata: { contentType: type } });
    return key;
  } catch {
    return null;
  }
}

async function uniqueSlug(title: string) {
  const db = getDb();
  const base = slugify(title) || 'event';
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const [hit] = await db
      .select({ id: agendaEvents.id })
      .from(agendaEvents)
      .where(eq(agendaEvents.slug, slug))
      .limit(1);
    if (!hit) return slug;
  }
}

/** Keeps the tech events of a list read from JSON-LD or a calendar, with their topics. */
async function classify(list: Candidate[], lookFor: string) {
  const kept: Candidate[] = [];
  for (let i = 0; i < list.length; i += 40) {
    const batch = list.slice(i, i + 40);
    const parsed = AiClassifyAnswer.safeParse(
      await askAi(classifyPrompt(batch, lookFor), 3000).catch(() => null),
    );
    // The AI is down: the events are kept but wait for a review (UNCHECKED note).
    if (!parsed.success) {
      kept.push(...batch.map((e) => ({ ...e, unchecked: true })));
      continue;
    }
    for (const v of parsed.data.events) {
      const e = batch[v.i];
      if (e && v.tech) kept.push({ ...e, topics: v.topics });
    }
  }
  return kept;
}

/** The events a source's page lists (JSON-LD, a calendar feed, or read by the AI). */
async function readSource(source: AgendaSource, lookFor: string, now: Date) {
  const page = await fetchPage(source.url);
  const isIcs =
    page.type.includes('calendar') || page.text.trimStart().startsWith('BEGIN:VCALENDAR');
  let list: (Candidate & { tz?: string })[] = isIcs
    ? icsEvents(page.text)
    : jsonLdEvents(page.text, page.url);
  if (list.length) {
    // Past events are dropped before asking the AI about them.
    const fallbackTz = tzFor(source.region);
    list = list.filter((c) => {
      const at = parseWhen(c.start, c.tz ?? fallbackTz);
      return at && at.getTime() > now.getTime() - 12 * 3600_000;
    });
    return list.length ? classify(list.slice(0, 120), lookFor) : [];
  }
  const answer = AiListingAnswer.safeParse(
    await askAi(
      listingPrompt(await pageText(page.text, LISTING_CHARS), page.url, lookFor, now),
      6000,
    ),
  );
  if (!answer.success) throw new Error('The AI answer could not be read.');
  return answer.data.events.flatMap((raw): Candidate[] => {
    const e = AiListedEvent.safeParse(raw);
    if (!e.success || !e.data.title || !e.data.url || e.data.tech === false) return [];
    let url: string;
    try {
      url = new URL(e.data.url, page.url).href;
    } catch {
      return [];
    }
    const d = e.data;
    return [
      {
        title: d.title!,
        url,
        start: d.start,
        end: d.end,
        city: d.city,
        country: d.country,
        online: d.online ?? false,
        venue: d.venue,
        price: d.price,
        isFree: d.free ?? null,
        organiser: d.organiser,
        topics: d.topics,
      },
    ];
  });
}

/** Saves what a check found: new events wait for their page to be read, known ones get updated. */
async function saveCandidates(
  list: (Candidate & { tz?: string })[],
  source: AgendaSource | null,
  regions: Set<string>,
  now: Date,
) {
  const db = getDb();
  let added = 0;
  let updated = 0;
  for (const c of list) {
    const region = regionOf(c, (source?.region as Region) ?? 'bangkok');
    if (!region || !keeps(regions, region)) continue;
    const tz = c.tz && region !== 'online' ? c.tz : tzFor(region, c.city, c.country);
    const startsAt = parseWhen(c.start, tz);
    if (!startsAt || startsAt.getTime() < now.getTime() - 12 * 3600_000) continue;
    const endsAt = parseWhen(c.end, tz);
    const key = urlKey(c.url);
    const [known] = await db
      .select()
      .from(agendaEvents)
      .where(eq(agendaEvents.urlKey, key))
      .limit(1);
    if (known) {
      if (known.adminEdited || ['rejected', 'hidden'].includes(known.status)) continue;
      const moved = known.startsAt?.getTime() !== startsAt.getTime();
      const changes = {
        startsAt,
        endsAt: endsAt ?? known.endsAt,
        price: c.price ?? known.price,
        isFree: c.isFree ?? known.isFree,
        venue: c.venue ?? known.venue,
      };
      const differs =
        moved ||
        changes.price !== known.price ||
        changes.venue !== known.venue ||
        changes.endsAt?.getTime() !== known.endsAt?.getTime();
      if (!differs) continue;
      const notes = moved
        ? [
            ...known.notes.filter((n) => !n.startsWith('Date changed')),
            `Date changed on the source on ${now.toISOString().slice(0, 10)}: updated.`,
          ]
        : known.notes;
      await db
        .update(agendaEvents)
        .set({ ...changes, notes, updatedAt: now })
        .where(eq(agendaEvents.id, known.id));
      updated++;
      continue;
    }
    if (added >= MAX_NEW_PER_CHECK) continue;
    await db
      .insert(agendaEvents)
      .values({
        slug: await uniqueSlug(c.title),
        status: 'pending',
        sourceId: source?.id ?? null,
        foundVia: source?.name ?? '',
        url: c.url,
        urlKey: key,
        title: c.title.slice(0, 200),
        organiser: c.organiser ?? null,
        organiserUrl: c.organiserUrl ?? null,
        startsAt,
        endsAt,
        tz,
        region,
        city: c.city ?? (region === 'online' ? 'Online' : null),
        venue: c.venue ?? null,
        address: c.address ?? null,
        price: c.price ?? null,
        isFree: c.isFree ?? null,
        topics: c.topics ?? [],
        description: c.description ?? null,
        lineup: c.lineup ?? [],
        imageUrl: c.image ?? null,
        notes: c.unchecked ? [UNCHECKED] : [],
      })
      .onConflictDoNothing();
    added++;
  }
  return { added, updated };
}

/** Reads one source now (the cron, or "Check now" in the admin). */
export async function checkSource(source: AgendaSource, now = new Date()) {
  const db = getDb();
  const next = nextCheckAt(source.frequency, now);
  try {
    const { lookFor, regions } = await prefs();
    const list = await readSource(source, lookFor, now);
    const { added, updated } = await saveCandidates(list, source, regions, now);
    await db
      .update(agendaSources)
      .set({
        lastCheckedAt: now,
        lastOkAt: now,
        failCount: 0,
        lastError: null,
        lastFound: list.length,
        nextCheckAt: next,
      })
      .where(eq(agendaSources.id, source.id));
    return { ok: true as const, found: list.length, added, updated };
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    await db
      .update(agendaSources)
      .set({
        lastCheckedAt: now,
        failCount: source.failCount + 1,
        lastError: error,
        nextCheckAt: next,
      })
      .where(eq(agendaSources.id, source.id));
    return { ok: false as const, error };
  }
}

/** Fills what the event's own page says, then files it in To review or publishes it. */
export async function readEventPage(row: AgendaEvent, now = new Date()) {
  const db = getDb();
  const source = row.sourceId
    ? (await db.select().from(agendaSources).where(eq(agendaSources.id, row.sourceId)).limit(1))[0]
    : undefined;
  const { lookFor, regions } = await prefs();
  let ld: Candidate | undefined;
  let detail: ReturnType<typeof AiDetailAnswer.parse> | null = null;
  let image: string | null = row.imageUrl;
  let failure = '';
  let aiFailed = false;
  try {
    const page = await fetchPage(row.url);
    const found = jsonLdEvents(page.text, page.url);
    ld = found.sort(
      (a, b) => titleSimilarity(b.title, row.title) - titleSimilarity(a.title, row.title),
    )[0];
    image = image ?? ld?.image ?? ogImage(page.text);
    if (image) image = new URL(image, page.url).href;
    const parsed = AiDetailAnswer.safeParse(
      await askAi(
        detailPrompt(
          await pageText(page.text, DETAIL_CHARS),
          page.url,
          { ...row, ...ld, start: row.startsAt?.toISOString() ?? ld?.start },
          lookFor,
        ),
        5000,
      ).catch(() => {
        aiFailed = true;
        return null;
      }),
    );
    if (parsed.success) detail = parsed.data;
  } catch (e) {
    failure = (e instanceof Error ? e.message : String(e)).slice(0, 160);
  }
  if (failure && row.attempts < 1) {
    await db
      .update(agendaEvents)
      .set({ attempts: row.attempts + 1, updatedAt: now })
      .where(eq(agendaEvents.id, row.id));
    return 'retry later';
  }
  const d = detail;
  const suggested = row.foundVia === 'Suggested by a visitor';
  // Events from the December 2026 research carry approximate dates: the page's own win.
  const refine = row.foundVia.startsWith('Research');
  const title = (suggested ? (d?.title ?? ld?.title) : null) ?? row.title;
  const place = {
    city: row.city ?? ld?.city ?? d?.city,
    country: ld?.country ?? d?.country,
    online: row.region === 'online' || (ld?.online ?? d?.online ?? false),
  };
  const region = suggested ? (regionOf(place, 'bangkok') ?? 'bangkok') : (row.region as Region);
  const tz = suggested ? tzFor(region, place.city, place.country) : row.tz;
  const pageStart = parseWhen(ld?.start ?? d?.start, tz);
  const pageEnd = parseWhen(ld?.end ?? d?.end, tz);
  const startsAt = (refine ? pageStart : null) ?? row.startsAt ?? pageStart;
  const endsAt = (refine && pageStart ? pageEnd : null) ?? row.endsAt ?? pageEnd;
  const imageKey = row.imageKey ?? (image ? await storeImage(image, row.id) : null);
  const values = {
    title: title.slice(0, 200),
    region,
    tz,
    city: place.city ?? (region === 'online' ? 'Online' : null),
    venue: row.venue ?? ld?.venue ?? d?.venue ?? null,
    address: row.address ?? ld?.address ?? d?.address ?? null,
    price: row.price ?? ld?.price ?? d?.price ?? null,
    isFree: row.isFree ?? ld?.isFree ?? d?.free ?? null,
    language: d?.language ?? null,
    organiser: row.organiser ?? ld?.organiser ?? d?.organiser ?? null,
    organiserUrl: row.organiserUrl ?? ld?.organiserUrl ?? null,
    summary: d?.summary ?? (row.description ?? ld?.description)?.slice(0, 240) ?? null,
    description: d?.description ?? row.description ?? ld?.description ?? null,
    program: d?.program ?? [],
    lineup: d?.lineup.length ? d.lineup : row.lineup.length ? row.lineup : (ld?.lineup ?? []),
    topics: row.topics.length ? row.topics : (d?.topics ?? []),
    big: d?.big ?? false,
    imageUrl: image,
    imageKey,
    startsAt,
    endsAt,
  };
  const notes = notesFor(values);
  if (failure) notes.unshift(`The event page could not be read (${failure}).`);
  if (d?.tech === false) notes.unshift('The AI thinks this may not be a tech event.');
  if (aiFailed) notes.unshift('The AI could not read the event page: only its own data was used.');
  // Another link for the same event (an organiser's page and a listing site): the team decides.
  let dupOf: number | null = null;
  if (startsAt) {
    const near = await db
      .select({ id: agendaEvents.id, title: agendaEvents.title, startsAt: agendaEvents.startsAt })
      .from(agendaEvents)
      .where(
        and(
          ne(agendaEvents.id, row.id),
          inArray(agendaEvents.status, ['review', 'published']),
          gte(agendaEvents.startsAt, new Date(startsAt.getTime() - 2 * 86_400_000)),
          lte(agendaEvents.startsAt, new Date(startsAt.getTime() + 2 * 86_400_000)),
        ),
      );
    dupOf = near.find((n) => sameEvent({ title: values.title, startsAt }, n))?.id ?? null;
  }
  const past = !!startsAt && startsAt.getTime() < now.getTime() - 12 * 3600_000;
  const outside = !keeps(regions, region);
  const auto =
    source?.publish === 'auto' &&
    !dupOf &&
    !failure &&
    !aiFailed &&
    d?.tech !== false &&
    !row.notes.includes(UNCHECKED) &&
    !!startsAt &&
    !suggested;
  const status = past || outside ? 'hidden' : auto ? 'published' : 'review';
  // A visitor's suggestion was saved under a temporary address: it gets one from its title.
  const slug = suggested && title !== row.title ? await uniqueSlug(title) : row.slug;
  await db
    .update(agendaEvents)
    .set({
      ...values,
      slug,
      notes: [
        ...row.notes.filter((n) => n.startsWith('The visitor wrote') || n === UNCHECKED),
        ...notes,
      ],
      dupOf,
      status,
      attempts: row.attempts + (failure ? 1 : 0),
      publishedAt: status === 'published' ? now : null,
      updatedAt: now,
    })
    .where(eq(agendaEvents.id, row.id));
  return status;
}

/** The cron's step: up to two due sources, then up to three event pages. True when something went live. */
export async function runAgenda(now: Date) {
  const db = getDb();
  const due = await db
    .select()
    .from(agendaSources)
    .where(and(eq(agendaSources.status, 'active'), lte(agendaSources.nextCheckAt, now)))
    .orderBy(asc(agendaSources.nextCheckAt))
    .limit(SOURCES_PER_RUN);
  const checked = [];
  for (const source of due)
    checked.push({ source: source.name, ...(await checkSource(source, now)) });
  const pending = await db
    .select()
    .from(agendaEvents)
    .where(eq(agendaEvents.status, 'pending'))
    .orderBy(asc(agendaEvents.attempts), asc(agendaEvents.createdAt))
    .limit(DETAILS_PER_RUN);
  const read: string[] = [];
  for (const row of pending) read.push(await readEventPage(row, now));
  const pictures = await copyPictures();
  return { checked, read, pictures, published: read.includes('published') || pictures > 0 };
}

/**
 * Published events that came with a picture link but no copy yet (loaded in bulk, like the first
 * full scouting run): copy a few pictures per run to R2. Three tries, then the event keeps no picture.
 */
async function copyPictures() {
  const db = getDb();
  const rows = await db
    .select({
      id: agendaEvents.id,
      imageUrl: agendaEvents.imageUrl,
      attempts: agendaEvents.attempts,
    })
    .from(agendaEvents)
    .where(
      and(
        eq(agendaEvents.status, 'published'),
        isNotNull(agendaEvents.imageUrl),
        isNull(agendaEvents.imageKey),
        lt(agendaEvents.attempts, 3),
      ),
    )
    .limit(PICTURES_PER_RUN);
  let copied = 0;
  for (const row of rows) {
    const key = await storeImage(row.imageUrl!, row.id);
    await db
      .update(agendaEvents)
      .set(key ? { imageKey: key } : { attempts: row.attempts + 1 })
      .where(eq(agendaEvents.id, row.id));
    if (key) copied++;
  }
  return copied;
}

// ---------- what the admin screen needs ----------

/** "Look for new events now": every active source is checked in the next runs (5 minutes apart). */
export async function checkAllSoon(now = new Date()) {
  await getDb()
    .update(agendaSources)
    .set({ nextCheckAt: now })
    .where(eq(agendaSources.status, 'active'));
}

/** Organisers whose events keep coming from listing sites and who are not a source yet. */
export async function suggestedSources(sources: AgendaSource[]) {
  const rows = await getDb()
    .select({
      organiser: agendaEvents.organiser,
      url: agendaEvents.organiserUrl,
      n: sql<number>`count(*)`,
    })
    .from(agendaEvents)
    .where(and(isNotNull(agendaEvents.organiserUrl), ne(agendaEvents.status, 'rejected')))
    .groupBy(agendaEvents.organiserUrl)
    .having(sql`count(*) >= 2`)
    .orderBy(desc(sql`count(*)`))
    .limit(20);
  const known = new Set(sources.map((s) => urlKey(s.url)));
  return rows.filter((r) => r.url && !known.has(urlKey(r.url))).slice(0, 8);
}

/** Copies what the duplicate knows and the other one lacks, then retires the duplicate. */
export async function mergeInto(dup: AgendaEvent, now = new Date()) {
  const db = getDb();
  if (!dup.dupOf) return null;
  const [target] = await db
    .select()
    .from(agendaEvents)
    .where(eq(agendaEvents.id, dup.dupOf))
    .limit(1);
  if (!target) return null;
  const fill = <K extends keyof AgendaEvent>(k: K) =>
    (Array.isArray(target[k]) ? (target[k] as unknown[]).length : target[k]) ? target[k] : dup[k];
  await db
    .update(agendaEvents)
    .set({
      organiser: fill('organiser'),
      organiserUrl: fill('organiserUrl'),
      endsAt: fill('endsAt'),
      venue: fill('venue'),
      address: fill('address'),
      price: fill('price'),
      isFree: fill('isFree'),
      language: fill('language'),
      summary: fill('summary'),
      description: fill('description'),
      program: fill('program'),
      lineup: fill('lineup'),
      topics: fill('topics'),
      imageKey: fill('imageKey'),
      big: target.big || dup.big,
      updatedAt: now,
    })
    .where(eq(agendaEvents.id, target.id));
  await db
    .update(agendaEvents)
    .set({ status: 'rejected', notes: [`Merged into #${target.id}.`], updatedAt: now })
    .where(eq(agendaEvents.id, dup.id));
  return target;
}

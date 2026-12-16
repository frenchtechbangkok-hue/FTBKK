// Tech agenda: reads the sources' pages and each new event's own page, with Workers AI where a page
// has no machine-readable events. Runs in the cron (lib/cron.ts): each 5-minute run reads at most
// one source and three event pages, so a run stays short; the daily 09:00 run makes every source due.
// Fetching and the AI are waiting time, not CPU. The pure parts are in lib/agenda.ts.
import { env } from 'cloudflare:workers';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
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
  decodeEntities,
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
import {
  AiVerifyAnswer,
  CANCELLED,
  checkNotes,
  dateOnPage,
  imageCandidates,
  isAggregator,
  localDay,
  nextEventCheck,
  officialLinks,
  pageTitle,
  clean,
  normalisePrice,
  priceOnPage,
  pricesInText,
  samePrice,
  ticketLines,
  quoteOnPage,
  retryAfter,
  sniffImage,
  ticketLink,
  trimForAi,
  verifyFacts,
  verifyPrompt,
  type Checks,
} from './agenda-check';
import { RECAP_FALLBACK_MODEL, RECAP_MODEL, answerText } from './ai-recap';
import { dropOnSight, judge } from './agenda-quality';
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
/** Event pages read per run in all: new ones first, then the ones due to be read again. */
const PAGES_PER_RUN = 4;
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
    if (md.trim()) return trimForAi(md, max);
  } catch (e) {
    console.warn('[agenda] toMarkdown failed', e);
  }
  return trimForAi(
    lean
      .replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>/gi, ' [$1] ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' '),
    max,
  );
}

/** Ask the model for a JSON answer: the recap's model, then its fallback. */
async function askAi(
  prompt: string,
  maxTokens: number,
  models = [RECAP_MODEL, RECAP_FALLBACK_MODEL],
): Promise<unknown> {
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: prompt },
  ];
  let lastError: unknown;
  for (const model of models) {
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

/** The page's text without tags (for the double check: is the date, venue, price really there?). */
function plainText(html: string) {
  return decodeEntities(
    html
      .replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .slice(0, 400_000);
}

/** A short fingerprint of a page's text: the same text means nothing new to read. */
async function fingerprint(text: string) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .slice(0, 10)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Copies the first picture that downloads well to R2 (the card never depends on the organiser's
 * site): the event's photo first, then its logo. At most three tries.
 */
async function storeImage(
  candidates: { url: string; kind: 'photo' | 'logo' }[],
  id: number,
  referer?: string,
) {
  for (const c of candidates.slice(0, 3)) {
    try {
      const res = await fetch(c.url, {
        headers: {
          'User-Agent': UA,
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
          ...(referer ? { Referer: referer } : {}),
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength > MAX_IMAGE_BYTES || body.byteLength < 300) continue;
      const kind = sniffImage(new Uint8Array(body.slice(0, 16)));
      if (!kind) continue;
      const key = `agenda/${id}-${randomToken(6)}.${kind.ext}`;
      await env.MEDIA.put(key, body, { httpMetadata: { contentType: kind.type } });
      return { key, kind: c.kind, url: c.url };
    } catch {
      /* next picture */
    }
  }
  return null;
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
      .where(or(eq(agendaEvents.urlKey, key), eq(agendaEvents.listingUrlKey, key)))
      .limit(1);
    if (known) {
      if (known.adminEdited || ['rejected', 'hidden'].includes(known.status)) continue;
      const moved = known.startsAt?.getTime() !== startsAt.getTime();
      // A date the double check confirmed on the organiser's page is not moved by a listing:
      // the page is read again soon instead, and the check decides.
      if (moved && known.checks.date === 'ok') {
        await db
          .update(agendaEvents)
          .set({ nextCheckAt: now })
          .where(eq(agendaEvents.id, known.id));
        continue;
      }
      const changes = {
        startsAt,
        endsAt: endsAt ?? known.endsAt,
        // The organiser's page knows the price and venue better than a listing: only empty ones are filled.
        price: known.price ?? c.price ?? null,
        isFree: known.isFree ?? c.isFree ?? null,
        venue: known.venue ?? c.venue ?? null,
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
    // The same event under another link (same day, similar title), whatever its status: skipped,
    // so a dropped or hidden event does not come back through a second listing.
    const near = await db
      .select({ title: agendaEvents.title, startsAt: agendaEvents.startsAt })
      .from(agendaEvents)
      .where(
        and(
          gte(agendaEvents.startsAt, new Date(startsAt.getTime() - 2 * 86_400_000)),
          lte(agendaEvents.startsAt, new Date(startsAt.getTime() + 2 * 86_400_000)),
        ),
      );
    if (near.some((n) => sameEvent({ title: c.title, startsAt }, n))) continue;
    // Dropped at once when its title already says it (a paper conference, a small meetup outside
    // Thailand…): saved as Not relevant, so its page is never read and it never comes back.
    const dropReason = dropOnSight({
      title: c.title,
      url: c.url,
      region,
      organiser: c.organiser,
      startsAt,
      price: c.price,
    });
    const dropNow = !!dropReason;
    await db
      .insert(agendaEvents)
      .values({
        slug: await uniqueSlug(c.title),
        status: dropNow ? 'rejected' : 'pending',
        judgedAt: dropNow ? now : null,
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
        notes: dropReason ? [dropReason] : c.unchecked ? [UNCHECKED] : [],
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

type Page = Awaited<ReturnType<typeof fetchPage>>;

/**
 * The organiser's own page for an event. A listing site's page (dev.events, fintechnews…) is
 * followed to the organiser's link it gives, kept only when that page is the same event (its title
 * or the date match). Without one, the listing page is used and the event waits for a review.
 */
async function organiserPage(url: string, title: string, start: Date | null, tz: string) {
  const first = await fetchPage(url);
  if (!isAggregator(first.url)) return { page: first, listing: null as Page | null };
  for (const link of officialLinks(first.text, first.url, { title }).slice(0, 3)) {
    try {
      const page = await fetchPage(link);
      if (isAggregator(page.url)) continue;
      const ld = jsonLdEvents(page.text, page.url);
      const named = [pageTitle(page.text), ...ld.map((e) => e.title)].filter(
        (t): t is string => !!t,
      );
      const same =
        named.some((t) => titleSimilarity(t, title) >= 0.4) ||
        (!!start && dateOnPage(start, tz, plainText(page.text)));
      if (same) return { page, listing: first };
    } catch {
      /* the next link */
    }
  }
  return { page: first, listing: first };
}

/** Prices on the page's ticket lines only (a member count, a prize or a funding round is not one). */
function ticketPrices(text: string) {
  const near = ticketLines(text);
  return near ? pricesInText(near) : null;
}

/** Event platforms: their pages list other events and ads, so only their own ticket data counts. */
const PLATFORM =
  /(^|\.)(meetup\.com|luma\.com|lu\.ma|eventbrite\.[a-z.]+|eventpop\.me|peatix\.com|zipeventapp\.com|allevents\.in|10times\.com)$/i;
const onPlatform = (url: string) => {
  try {
    return PLATFORM.test(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** Everything one read of an event's page gives (organiser page, JSON-LD, the AI, the checks). */
async function readPage(row: AgendaEvent, lookFor: string) {
  const { page, listing } = await organiserPage(row.url, row.title, row.startsAt, row.tz);
  const text = plainText(page.text);
  const ld = jsonLdEvents(page.text, page.url).sort(
    (a, b) => titleSimilarity(b.title, row.title) - titleSimilarity(a.title, row.title),
  )[0];
  const ldMatches = !!ld && titleSimilarity(ld.title, row.title) >= 0.4;
  let aiFailed = false;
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
  const d = parsed.success ? parsed.data : null;
  // Price: the page's ticket data, then the prices written near "tickets", then the AI's when its
  // numbers are on the page; still none, the ticket or registration page once.
  // Price, most trusted first: the page's ticket data (schema.org offers), then the AI's price
  // when each amount is on a ticket line of the page, then the ticket lines themselves (not on
  // event platforms, whose pages list other events). Never a guess: none found = no price.
  const ldPrice = normalisePrice(ldMatches ? ld?.price : null);
  const aiPrice = d?.price && priceOnPage(d.price, text) ? normalisePrice(d.price) : null;
  const platform = onPlatform(page.url);
  let price = ldPrice ?? aiPrice ?? (platform ? null : ticketPrices(text));
  let priceFrom: 'offers' | 'page' | null = ldPrice ? 'offers' : price ? 'page' : null;
  let priceText = text;
  if (!price && !platform) {
    const t = ticketLink(page.text, page.url);
    if (t) {
      try {
        const tp = await fetchPage(t);
        priceText = plainText(tp.text);
        const offers = normalisePrice(jsonLdEvents(tp.text, tp.url)[0]?.price);
        price = offers ?? ticketPrices(priceText);
        priceFrom = offers ? 'offers' : price ? 'page' : null;
      } catch {
        /* no ticket page */
      }
    }
  }
  const images = imageCandidates(page.text, page.url, ldMatches ? ld?.image : null);
  if (listing) images.push(...imageCandidates(listing.text, listing.url));
  if (row.imageUrl) images.push({ url: row.imageUrl, kind: 'photo' });
  const official = listing && page !== listing ? page.url : null;
  const titleMatches = ldMatches || titleSimilarity(pageTitle(page.text) ?? '', row.title) >= 0.3;
  const head = `${pageTitle(page.text) ?? ''}\n${text.slice(0, 1500)}`;
  return {
    page,
    listing,
    official,
    text,
    priceText,
    ld: ldMatches ? ld : undefined,
    d,
    aiFailed,
    price,
    priceFrom,
    images,
    titleMatches,
    cancelled: CANCELLED.test(head),
    hash: await fingerprint(text.slice(0, 60_000)),
  };
}
type Read = Awaited<ReturnType<typeof readPage>>;

const dayOf = (d: Date | null, tz: string) => {
  if (!d) return '';
  const x = localDay(d, tz);
  return `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
};

/**
 * The double check: what was read is compared with the page's text. When the date of the listing
 * and the page's differ, or the page's text does not give it, a second model (another one than
 * the first reading's) answers with the page's own words; its answer counts only when those words
 * are really on the page.
 */
async function doubleCheck(
  row: AgendaEvent,
  r: Read,
  v: { startsAt: Date | null; venue: string | null; city: string | null; price: string | null },
  url: string,
) {
  const pageStart = parseWhen(r.ld?.start ?? r.d?.start, row.tz);
  let startsAt = v.startsAt;
  let checks: Checks = verifyFacts(
    {
      ...v,
      otherStart: row.startsAt && pageStart ? row.startsAt : null,
      tz: row.tz,
      url,
      titleMatches: r.titleMatches,
    },
    `${r.text}\n${r.priceText}`,
  );
  const listingDate = dayOf(row.startsAt, row.tz);
  const pageDate = dayOf(pageStart, row.tz);
  if (checks.date !== 'ok' || checks.price === 'conflict') {
    const answer = AiVerifyAnswer.safeParse(
      await askAi(
        verifyPrompt(trimForAi(r.text, 6000), url, row.title, {
          start: listingDate || null,
          venue: v.venue,
          price: v.price,
        }),
        1500,
        [RECAP_FALLBACK_MODEL, RECAP_MODEL],
      ).catch(() => null),
    );
    if (answer.success) {
      const a = answer.data;
      const day = a.start && quoteOnPage(a.start_quote, r.text) ? a.start.slice(0, 10) : null;
      if (day && (day === pageDate || day === listingDate || !startsAt)) {
        if (day !== dayOf(startsAt, row.tz))
          startsAt =
            (day === pageDate ? pageStart : day === listingDate ? row.startsAt : null) ??
            parseWhen(day, row.tz);
        checks = { ...checks, date: 'ok' };
      }
      if (checks.price === 'conflict' && a.price && quoteOnPage(a.price_quote, r.priceText))
        checks = { ...checks, price: priceOnPage(a.price, r.priceText) ? 'ok' : 'conflict' };
    }
  }
  return { checks, startsAt, listingDate, pageDate };
}

/** Fills what the event's own page says, then files it in To review or publishes it. */
export async function readEventPage(row: AgendaEvent, now = new Date()) {
  const db = getDb();
  const source = row.sourceId
    ? (await db.select().from(agendaSources).where(eq(agendaSources.id, row.sourceId)).limit(1))[0]
    : undefined;
  const { lookFor, regions } = await prefs();
  let r: Read | null = null;
  let failure = '';
  try {
    r = await readPage(row, lookFor);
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
  const d = r?.d ?? null;
  const ld = r?.ld;
  const suggested = row.foundVia === 'Suggested by a visitor';
  const title = (suggested ? (d?.title ?? ld?.title) : null) ?? row.title;
  const place = {
    city: ld?.city ?? d?.city ?? row.city,
    country: ld?.country ?? d?.country,
    online: row.region === 'online' || (ld?.online ?? d?.online ?? false),
  };
  const region = suggested ? (regionOf(place, 'bangkok') ?? 'bangkok') : (row.region as Region);
  const tz = suggested ? tzFor(region, place.city, place.country) : row.tz;
  // The organiser's page wins over the listing; the double check settles a disagreement.
  const pageStart = parseWhen(ld?.start ?? d?.start, tz);
  const pageEnd = parseWhen(ld?.end ?? d?.end, tz);
  const url = r?.official ?? row.url;
  const venue = clean(ld?.venue) ?? clean(d?.venue) ?? clean(row.venue);
  const price = r?.price ?? normalisePrice(row.price);
  let startsAt = pageStart ?? row.startsAt;
  let checks: Checks = {
    date: 'unconfirmed',
    venue: 'unconfirmed',
    price: 'unconfirmed',
    link: 'unconfirmed',
  };
  let dates = { listingDate: '', pageDate: '' };
  if (r) {
    const c = await doubleCheck(
      { ...row, tz },
      r,
      { startsAt, venue, city: place.city ?? null, price },
      url,
    );
    checks = c.checks;
    startsAt = c.startsAt;
    dates = c;
  }
  const endsAt =
    startsAt && pageStart && startsAt === pageStart
      ? (pageEnd ?? row.endsAt)
      : (row.endsAt ?? pageEnd);
  const stored = row.imageKey ? null : r ? await storeImage(r.images, row.id, r.page.url) : null;
  const values = {
    title: title.slice(0, 200),
    url,
    urlKey: urlKey(url),
    listingUrl: r?.official ? row.url : row.listingUrl,
    listingUrlKey: r?.official ? row.urlKey : row.listingUrlKey,
    region,
    tz,
    city: place.city ?? (region === 'online' ? 'Online' : null),
    venue,
    address: clean(ld?.address) ?? clean(d?.address) ?? clean(row.address),
    price,
    isFree: price ? /^free\b/i.test(price) : (row.isFree ?? ld?.isFree ?? d?.free ?? null),
    language: d?.language ?? null,
    organiser: clean(row.organiser) ?? clean(ld?.organiser) ?? clean(d?.organiser),
    organiserUrl: row.organiserUrl ?? ld?.organiserUrl ?? null,
    summary: d?.summary ?? (row.description ?? ld?.description)?.slice(0, 240) ?? null,
    description: d?.description ?? row.description ?? ld?.description ?? null,
    program: d?.program ?? [],
    lineup: d?.lineup.length ? d.lineup : row.lineup.length ? row.lineup : (ld?.lineup ?? []),
    topics: row.topics.length ? row.topics : (d?.topics ?? []),
    big: false,
    imageUrl: stored?.url ?? row.imageUrl ?? r?.images[0]?.url ?? null,
    imageKey: row.imageKey ?? stored?.key ?? null,
    imageKind: row.imageKey ? row.imageKind : (stored?.kind ?? null),
    startsAt,
    endsAt,
    checks: { ...checks },
    pageHash: r?.hash ?? null,
    checkedAt: now,
  };
  const notes = notesFor(values);
  if (r) notes.unshift(...checkNotes(checks, dates));
  if (r?.cancelled)
    notes.unshift('The page may say the event is cancelled or postponed: check it.');
  if (failure) notes.unshift(`The event page could not be read (${failure}).`);
  if (d?.tech === false) notes.unshift('The AI thinks this may not be a tech event.');
  if (r?.aiFailed)
    notes.unshift('The AI could not read the event page: only its own data was used.');
  // Another link for the same event (an organiser's page and a listing site): the team decides.
  let dupOf: number | null = null;
  const [sameLink] = await db
    .select({ id: agendaEvents.id })
    .from(agendaEvents)
    .where(and(ne(agendaEvents.id, row.id), eq(agendaEvents.urlKey, values.urlKey)))
    .limit(1);
  if (sameLink) {
    // The organiser's page is already known under that link: this one is its duplicate.
    values.url = row.url;
    values.urlKey = row.urlKey;
    values.listingUrl = row.listingUrl;
    values.listingUrlKey = row.listingUrlKey;
    dupOf = sameLink.id;
  } else if (startsAt) {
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
  // The editorial rules: paper conferences and non-tech events are dropped; outside Thailand
  // only large events are kept. "Big" comes from the same rules, not from the AI alone.
  values.lineup = values.lineup.filter((l) => titleSimilarity(l, values.title) < 0.8);
  const verdict = judge({
    title: values.title,
    url: values.url,
    region,
    city: values.city,
    listingOnly: isAggregator(values.url),
    organiser: values.organiser,
    startsAt,
    endsAt,
    lineup: values.lineup,
    price: values.price,
    aiBig: d?.big ?? null,
    text: r?.text.slice(0, 4000) ?? null,
  });
  values.big = verdict.big;
  if (!verdict.keep && verdict.reason) notes.unshift(verdict.reason);
  if (dupOf) notes.unshift(`Same event as #${dupOf}: dropped.`);
  // The engine decides by itself: it publishes when the double check agrees (date confirmed,
  // link the organiser's or an event platform's, price not in doubt) and drops what the rules
  // reject. To review is only for what it cannot settle: the AI was down, the page could not be
  // read, the date is in doubt, the page may say cancelled, or a visitor's suggestion. A source
  // set to "Review first" still sends everything to review.
  const rejected = !verdict.keep || d?.tech === false || !!dupOf;
  const confirmed =
    !failure &&
    !r?.aiFailed &&
    !r?.cancelled &&
    d?.tech === true &&
    !row.notes.includes(UNCHECKED) &&
    !!startsAt &&
    checks.date === 'ok' &&
    (checks.link === 'ok' || onPlatform(values.url)) &&
    checks.price !== 'conflict';
  const auto = source?.publish !== 'review' && !suggested && confirmed;
  const status =
    past || outside
      ? 'hidden'
      : rejected && !suggested && !failure && !r?.aiFailed
        ? 'rejected'
        : auto
          ? 'published'
          : 'review';
  // A visitor's suggestion was saved under a temporary address: it gets one from its title.
  const slug = suggested && title !== row.title ? await uniqueSlug(title) : row.slug;
  const missing = !values.price || !values.imageKey || (!values.venue && region !== 'online');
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
      nextCheckAt:
        status === 'hidden' || status === 'rejected'
          ? null
          : nextEventCheck(startsAt, endsAt, now, missing),
      judgedAt: now,
      publishedAt: status === 'published' ? now : null,
      updatedAt: now,
    })
    .where(eq(agendaEvents.id, row.id));
  return status;
}

const sameDay = (a: Date | null, b: Date | null, tz: string) => dayOf(a, tz) === dayOf(b, tz);

/**
 * Reads a published (or waiting) event's page again: what was missing is filled, and a date,
 * venue or price that changed on the page is updated when the double check confirms it, with a
 * note for the team. The title and address of the event's page never change; an event the team
 * saved is never read again.
 */
export async function recheckEvent(row: AgendaEvent, now = new Date()) {
  const db = getDb();
  if (row.adminEdited) {
    await db.update(agendaEvents).set({ nextCheckAt: null }).where(eq(agendaEvents.id, row.id));
    return 'skipped';
  }
  const { lookFor } = await prefs();
  let r: Read;
  try {
    r = await readPage(row, lookFor);
  } catch (e) {
    const fails = row.attempts + 1;
    await db
      .update(agendaEvents)
      .set({
        attempts: fails,
        nextCheckAt: fails > 4 ? null : retryAfter(fails, now),
        notes:
          fails > 4
            ? [
                ...row.notes.filter((n) => !n.startsWith('The page could not be read again')),
                `The page could not be read again since ${now.toISOString().slice(0, 10)} (${(e instanceof Error ? e.message : String(e)).slice(0, 80)}).`,
              ]
            : row.notes,
      })
      .where(eq(agendaEvents.id, row.id));
    return 'failed';
  }
  // A missing price alone does not force a new read: many events never publish one.
  const missingNow = !row.imageKey || (!row.venue && row.region !== 'online');
  if (r.hash === row.pageHash && !missingNow) {
    await db
      .update(agendaEvents)
      .set({
        checkedAt: now,
        attempts: 0,
        nextCheckAt: nextEventCheck(row.startsAt, row.endsAt, now, false),
      })
      .where(eq(agendaEvents.id, row.id));
    return 'unchanged';
  }
  const d = r.d;
  const ld = r.ld;
  const url = r.official ?? row.url;
  const pageStart = parseWhen(ld?.start ?? d?.start, row.tz);
  const venue = clean(ld?.venue) ?? clean(d?.venue);
  const c = await doubleCheck(
    row,
    r,
    {
      startsAt: pageStart ?? row.startsAt,
      venue: venue ?? row.venue,
      city: row.city,
      price: r.price ?? row.price,
    },
    url,
  );
  const changes: Partial<AgendaEvent> = {};
  const said: string[] = [];
  const today = now.toISOString().slice(0, 10);
  // Empty fields are filled; set ones change only when the double check confirms the page.
  if (c.startsAt && c.checks.date === 'ok' && !sameDay(c.startsAt, row.startsAt, row.tz)) {
    changes.startsAt = c.startsAt;
    changes.endsAt = parseWhen(ld?.end ?? d?.end, row.tz) ?? null;
    said.push(`date ${dayOf(row.startsAt, row.tz)} → ${dayOf(c.startsAt, row.tz)}`);
  } else if (!row.endsAt && (ld?.end ?? d?.end))
    changes.endsAt = parseWhen(ld?.end ?? d?.end, row.tz);
  if (
    venue &&
    (!row.venue || (c.checks.venue === 'ok' && titleSimilarity(venue, row.venue) < 0.3))
  ) {
    if (row.venue) said.push(`venue → ${venue}`);
    changes.venue = venue;
  }
  // A set price changes only for the page's own ticket data (schema.org offers); an empty one is
  // filled from a price the double check found on a ticket line.
  const priceOk = !row.price
    ? c.checks.price !== 'conflict'
    : r.priceFrom === 'offers' && c.checks.price === 'ok';
  if (r.price && !samePrice(r.price, row.price) && priceOk) {
    if (row.price) said.push(`price ${row.price} → ${r.price}`);
    changes.price = r.price;
    changes.isFree = /^free\b/i.test(r.price);
  }
  if (!clean(row.address) && (clean(ld?.address) ?? clean(d?.address)))
    changes.address = clean(ld?.address) ?? clean(d?.address);
  if (!row.summary && d?.summary) changes.summary = d.summary;
  if (!row.description && (d?.description ?? ld?.description))
    changes.description = d?.description ?? ld?.description ?? null;
  if (!row.lineup.length && (d?.lineup.length || ld?.lineup?.length))
    changes.lineup = d?.lineup.length ? d.lineup : (ld?.lineup ?? []);
  if (!row.program.length && d?.program.length) changes.program = d.program;
  if (!clean(row.organiser) && (clean(ld?.organiser) ?? clean(d?.organiser)))
    changes.organiser = clean(ld?.organiser) ?? clean(d?.organiser);
  // A better picture: a photo replaces a logo or nothing.
  if (!row.imageKey || row.imageKind === 'logo') {
    const wanted = row.imageKey ? r.images.filter((i) => i.kind === 'photo') : r.images;
    const stored = wanted.length ? await storeImage(wanted, row.id, r.page.url) : null;
    if (stored)
      Object.assign(changes, {
        imageKey: stored.key,
        imageKind: stored.kind,
        imageUrl: stored.url,
      });
  }
  // The listing link is replaced by the organiser's page, when that one is not known already.
  if (r.official && isAggregator(row.url)) {
    const key = urlKey(r.official);
    const [taken] = await db
      .select({ id: agendaEvents.id })
      .from(agendaEvents)
      .where(eq(agendaEvents.urlKey, key))
      .limit(1);
    if (!taken)
      Object.assign(changes, {
        url: r.official,
        urlKey: key,
        listingUrl: row.url,
        listingUrlKey: row.urlKey,
      });
  }
  let notes = row.notes;
  if (said.length)
    notes = [
      ...notes.filter((n) => !n.startsWith('Updated from the event page')),
      `Updated from the event page on ${today}: ${said.join('; ')}.`,
    ];
  let status = row.status;
  if (r.cancelled && !row.notes.some((n) => n.includes('cancelled or postponed'))) {
    notes = [...notes, 'The page may say the event is cancelled or postponed: check it.'];
    status = 'review';
  }
  const after = { ...row, ...changes };
  // Waiting in To review and now confirmed by the double check: it goes live by itself.
  if (
    status === 'review' &&
    r.d?.tech !== false &&
    readyToPublish({ ...after, checks: { ...c.checks }, notes }, now)
  ) {
    status = 'published';
    changes.publishedAt = now;
  }
  const missing = !after.price || !after.imageKey || (!after.venue && row.region !== 'online');
  // The "not found" warnings are written again from what the event has now.
  const generated = new Set(
    notesFor({
      startsAt: null,
      price: null,
      venue: null,
      region: '',
      imageKey: null,
      summary: null,
    }),
  );
  notes = [...notes.filter((n) => !generated.has(n)), ...notesFor(after)];
  await db
    .update(agendaEvents)
    .set({
      ...changes,
      notes,
      status,
      checks: { ...c.checks },
      pageHash: r.hash,
      checkedAt: now,
      attempts: 0,
      nextCheckAt: nextEventCheck(after.startsAt, after.endsAt, now, missing),
      updatedAt: Object.keys(changes).length || status !== row.status ? now : row.updatedAt,
    })
    .where(eq(agendaEvents.id, row.id));
  return Object.keys(changes).length || status !== row.status ? 'updated' : 'checked';
}

/**
 * The cron's step: up to two due sources, then up to four event pages (new ones first, then the
 * ones due to be read again), then a few pictures. True when the public pages changed.
 */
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
  const again = await db
    .select()
    .from(agendaEvents)
    .where(
      and(
        inArray(agendaEvents.status, ['review', 'published']),
        eq(agendaEvents.adminEdited, false),
        lte(agendaEvents.nextCheckAt, now),
      ),
    )
    .orderBy(asc(agendaEvents.nextCheckAt))
    .limit(Math.max(0, PAGES_PER_RUN - pending.length));
  const rechecked: string[] = [];
  for (const row of again) rechecked.push(await recheckEvent(row, now));
  const judged = await judgeLoaded(now);
  const pictures = await copyPictures();
  return {
    checked,
    judged,
    read,
    rechecked,
    pictures,
    published:
      read.includes('published') || rechecked.includes('updated') || judged > 0 || pictures > 0,
  };
}

const JUDGE_PER_RUN = 60;

/**
 * Whether an event waiting in To review can go live by itself: the double check confirmed its
 * date and link (or it is on an event platform), its price is not in doubt, it is upcoming, and
 * no note asks the team to look (cancelled, maybe not tech, a date to check, a visitor's
 * suggestion, the same event as another).
 */
function readyToPublish(
  e: Pick<AgendaEvent, 'dupOf' | 'notes' | 'foundVia' | 'startsAt' | 'checks' | 'url'>,
  now: Date,
) {
  const doubtful = e.notes.some((n) =>
    /cancelled or postponed|may not be a tech|could not|Date differs|Suggested by a visitor|The visitor wrote|check it|check before|check 20\d\d|Same event/i.test(
      n,
    ),
  );
  return (
    !e.dupOf &&
    !doubtful &&
    e.foundVia !== 'Suggested by a visitor' &&
    !!e.startsAt &&
    e.startsAt > now &&
    e.checks.date === 'ok' &&
    (e.checks.link === 'ok' || onPlatform(e.url)) &&
    e.checks.price !== 'conflict'
  );
}

/**
 * The editorial rules applied to events already on the agenda (loaded in bulk, or read before
 * the rules existed), from what is stored: no page is read. Dropped events go to Not relevant,
 * prices are written one way, placeholders ("Not shown") are cleared, "big" is set by the rules,
 * and an event waiting in To review that the double check confirmed is published.
 */
async function judgeLoaded(now: Date) {
  const db = getDb();
  const rows = await db
    .select()
    .from(agendaEvents)
    .where(
      and(
        isNull(agendaEvents.judgedAt),
        eq(agendaEvents.adminEdited, false),
        inArray(agendaEvents.status, ['review', 'published']),
      ),
    )
    .limit(JUDGE_PER_RUN);
  let changed = 0;
  for (const row of rows) {
    const lineup = row.lineup.filter((l) => titleSimilarity(l, row.title) < 0.8);
    const v = judge({
      title: row.title,
      url: row.url,
      region: row.region,
      city: row.city,
      organiser: clean(row.organiser),
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      lineup,
      price: row.price,
      aiBig: row.big,
      listingOnly: isAggregator(row.url),
    });
    const set: Partial<AgendaEvent> = { judgedAt: now };
    if (lineup.length !== row.lineup.length) set.lineup = lineup;
    if (!v.keep) {
      Object.assign(set, {
        status: 'rejected',
        nextCheckAt: null,
        notes: [...row.notes, v.reason ?? 'Dropped by the editorial rules.'],
        updatedAt: now,
      });
    } else {
      const price = normalisePrice(row.price);
      if (price !== row.price)
        Object.assign(set, { price, isFree: price ? /^free\b/i.test(price) : row.isFree });
      for (const k of ['organiser', 'venue', 'address'] as const)
        if (row[k] && !clean(row[k])) set[k] = null;
      if (row.big !== v.big) set.big = v.big;
      if (row.status === 'review' && readyToPublish(row, now))
        Object.assign(set, { status: 'published', publishedAt: now, updatedAt: now });
    }
    await db.update(agendaEvents).set(set).where(eq(agendaEvents.id, row.id));
    if (Object.keys(set).length > 1) changed++;
  }
  return changed;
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
      url: agendaEvents.url,
      imageAttempts: agendaEvents.imageAttempts,
      imageKind: agendaEvents.imageKind,
    })
    .from(agendaEvents)
    .where(
      and(
        eq(agendaEvents.status, 'published'),
        isNotNull(agendaEvents.imageUrl),
        isNull(agendaEvents.imageKey),
        lt(agendaEvents.imageAttempts, 3),
      ),
    )
    .limit(PICTURES_PER_RUN);
  let copied = 0;
  for (const row of rows) {
    // A picture link loaded in bulk says whether it is a logo (image_kind), or else it is a photo.
    const kind = row.imageKind === 'logo' ? 'logo' : 'photo';
    const stored = await storeImage([{ url: row.imageUrl!, kind }], row.id, row.url);
    await db
      .update(agendaEvents)
      .set(
        stored
          ? { imageKey: stored.key, imageKind: kind }
          : { imageAttempts: row.imageAttempts + 1 },
      )
      .where(eq(agendaEvents.id, row.id));
    if (stored) copied++;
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

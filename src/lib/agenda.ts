/**
 * Tech agenda (/tech-agenda): tech events in Bangkok, Thailand, Singapore, ASEAN and France run by
 * other organisers. This file holds the pure parts (regions, topics, reading JSON-LD and calendar
 * feeds, spotting the same event twice, the AI prompts and the checks of its answers), so tests
 * need no database. lib/agenda-run.ts fetches the pages and calls Workers AI.
 */
import { z } from 'zod';
import { dateFormat } from './format';

export const REGIONS = [
  { key: 'bangkok', label: 'Bangkok', tz: 'Asia/Bangkok' },
  { key: 'thailand', label: 'Rest of Thailand', tz: 'Asia/Bangkok' },
  { key: 'singapore', label: 'Singapore', tz: 'Asia/Singapore' },
  { key: 'asean', label: 'Rest of ASEAN', tz: 'Asia/Bangkok' },
  { key: 'france', label: 'France', tz: 'Europe/Paris' },
  { key: 'online', label: 'Online', tz: 'Asia/Bangkok' },
] as const;
export type Region = (typeof REGIONS)[number]['key'];
export const REGION_KEYS = REGIONS.map((r) => r.key) as [Region, ...Region[]];
export const regionLabel = (key: string) => REGIONS.find((r) => r.key === key)?.label ?? key;

export const TOPICS = [
  'AI',
  'Fintech',
  'Startups & VC',
  'Web3',
  'Dev',
  'Product & design',
  'Cybersecurity',
  'Climate',
  'Health',
  'Community',
] as const;

/** Countries of ASEAN outside Thailand and Singapore (lowercase, as pages write them). */
const ASEAN = [
  'malaysia',
  'indonesia',
  'vietnam',
  'viet nam',
  'philippines',
  'cambodia',
  'laos',
  "lao people's democratic republic",
  'myanmar',
  'brunei',
];

/** Time zones of the cities events are most often in; the region's zone otherwise. */
const CITY_TZ: Record<string, string> = {
  singapore: 'Asia/Singapore',
  'kuala lumpur': 'Asia/Kuala_Lumpur',
  penang: 'Asia/Kuala_Lumpur',
  manila: 'Asia/Manila',
  makati: 'Asia/Manila',
  cebu: 'Asia/Manila',
  'ho chi minh city': 'Asia/Ho_Chi_Minh',
  hanoi: 'Asia/Ho_Chi_Minh',
  'da nang': 'Asia/Ho_Chi_Minh',
  jakarta: 'Asia/Jakarta',
  bali: 'Asia/Makassar',
  denpasar: 'Asia/Makassar',
  'phnom penh': 'Asia/Phnom_Penh',
  vientiane: 'Asia/Vientiane',
  yangon: 'Asia/Yangon',
  paris: 'Europe/Paris',
};
const COUNTRY_TZ: Record<string, string> = {
  malaysia: 'Asia/Kuala_Lumpur',
  philippines: 'Asia/Manila',
  vietnam: 'Asia/Ho_Chi_Minh',
  'viet nam': 'Asia/Ho_Chi_Minh',
  indonesia: 'Asia/Jakarta',
  cambodia: 'Asia/Phnom_Penh',
  myanmar: 'Asia/Yangon',
  brunei: 'Asia/Brunei',
  france: 'Europe/Paris',
  singapore: 'Asia/Singapore',
};

const low = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/**
 * The region of a place, or null when it is outside what the agenda covers. A page that names no
 * country takes its source's region.
 */
/** Places of Thailand, Bangkok districts included (a city outside it on a Bangkok source is abroad). */
export const THAI_CITY =
  /bangkok|krung thep|thailand|thai|nonthaburi|pathum|samut|chiang|phuket|pattaya|chon ?buri|rayong|khon kaen|hua hin|krabi|hat yai|songkhla|udon|korat|nakhon|ayutthaya|samui|sukhumvit|silom|sath[oa]rn|watthana|khlong|bang ?|lat ?phrao|chatuchak|huai khwang|din daeng|ratchathewi|phaya thai|yan ?nawa|khet|khwaeng|ekkamai|thong ?lo|ratchada|rama|siam|lumpini|ploen ?chit|phra nakhon|on ?nut|asok|nana|impact|muang thong|ประเทศไทย|กรุงเทพ/i;

export function regionOf(
  place: { city?: string | null; country?: string | null; online?: boolean },
  fallback: Region,
): Region | null {
  if (place.online) return 'online';
  const city = low(place.city);
  const country = low(place.country);
  if (/online|virtual|zoom|webinar/.test(city)) return 'online';
  if (country === 'th' || country.includes('thailand'))
    return /bangkok|krung thep|nonthaburi/.test(city) ? 'bangkok' : 'thailand';
  if (country === 'sg' || country.includes('singapore') || city === 'singapore') return 'singapore';
  if (country === 'fr' || country.includes('france')) return 'france';
  if (
    ASEAN.some((c) => country.includes(c)) ||
    ['my', 'id', 'vn', 'ph', 'kh', 'la', 'mm', 'bn'].includes(country)
  )
    return 'asean';
  if (country) return null;
  if (/bangkok/.test(city)) return 'bangkok';
  if (CITY_TZ[city]) {
    if (CITY_TZ[city] === 'Europe/Paris') return 'france';
    return 'asean';
  }
  // A city the source's region does not know ("Turin, Italy" on a Bangkok listing) is abroad.
  if (city && (fallback === 'bangkok' || fallback === 'thailand') && !THAI_CITY.test(city))
    return null;
  return fallback;
}

/** The time zone the event's times are shown in (online events: Bangkok time). */
export function tzFor(region: string, city?: string | null, country?: string | null) {
  if (region === 'online') return 'Asia/Bangkok';
  return (
    CITY_TZ[low(city)] ??
    COUNTRY_TZ[low(country)] ??
    REGIONS.find((r) => r.key === region)?.tz ??
    'Asia/Bangkok'
  );
}

const TZ_WORDS: Record<string, string> = {
  'Asia/Singapore': 'Singapore time',
  'Asia/Kuala_Lumpur': 'Kuala Lumpur time',
  'Asia/Manila': 'Manila time',
  'Asia/Makassar': 'Bali time',
  'Asia/Yangon': 'Yangon time',
  'Asia/Brunei': 'Brunei time',
  'Europe/Paris': 'Paris time',
};

/** "Fri 8 Jan, 18:30", "Tue 9 Feb to Fri 12 Feb", with "Paris time" where it isn't Bangkok's. */
export function agendaDate(e: { startsAt: Date | null; endsAt: Date | null; tz: string }) {
  if (!e.startsAt) return 'Date to be confirmed';
  const day = dateFormat('en-GB', {
    timeZone: e.tz,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const time = dateFormat('en-GB', {
    timeZone: e.tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const start = day.format(e.startsAt);
  if (e.endsAt && day.format(e.endsAt) !== start) return `${start} to ${day.format(e.endsAt)}`;
  const t = time.format(e.startsAt);
  const words = TZ_WORDS[e.tz] ? ` ${TZ_WORDS[e.tz]}` : '';
  if (t === '00:00' && !e.endsAt) return start;
  return e.endsAt ? `${start}, ${t} to ${time.format(e.endsAt)}${words}` : `${start}, ${t}${words}`;
}

// ---------- links and the same event found twice ----------

const TRACKING = /^(utm_|fbclid$|gclid$|ref$|ref_|aff$|source$|mc_|_ga$|_gl$)/i;

/** A link without tracking, "www.", fragments or a trailing slash, to spot the same page twice. */
export function urlKey(url: string) {
  try {
    const u = new URL(url);
    const params = [...u.searchParams].filter(([k]) => !TRACKING.test(k)).sort();
    const q = params.length ? `?${new URLSearchParams(params)}` : '';
    const host = u.hostname.replace(/^www\./, '').replace(/^lu\.ma$/, 'luma.com');
    return `${host}${u.pathname.replace(/\/+$/, '')}${q}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

const STOP = new Set(['the', 'and', 'for', 'with', 'des', 'les', 'event', 'events', 'meetup']);
const words = (s: string) =>
  new Set(
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length > 2 && !STOP.has(w) && !/^20\d\d$/.test(w)),
  );

/** How alike two titles are, from 0 to 1 (shared words over all words). */
export function titleSimilarity(a: string, b: string) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / (x.size + y.size - shared);
}

/** Whether two events with different links are probably the same one (same day, similar name). */
export function sameEvent(
  a: { title: string; startsAt: Date | null },
  b: { title: string; startsAt: Date | null },
) {
  if (!a.startsAt || !b.startsAt) return false;
  const days = Math.abs(a.startsAt.getTime() - b.startsAt.getTime()) / 86_400_000;
  if (days >= 1.5) return false;
  return titleSimilarity(a.title, b.title) >= 0.5;
}

// ---------- dates ----------

/** The UTC instant of a wall-clock time in a time zone ("2027-01-08T18:30" in Asia/Bangkok). */
export function zonedToUtc(local: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(local.trim());
  if (!m) return null;
  const [, y, mo, d, h = '0', mi = '0'] = m;
  const guess = Date.UTC(+y!, +mo! - 1, +d!, +h, +mi);
  if (Number.isNaN(guess)) return null;
  // The zone's offset at that moment: format the guess in the zone and compare.
  const parts = dateFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(guess));
  const p = (t: string) => Number(parts.find((x) => x.type === t)?.value);
  const shown = Date.UTC(p('year'), p('month') - 1, p('day'), p('hour') % 24, p('minute'));
  return new Date(guess - (shown - guess));
}

/** A date from a page: with an offset or Z as is, otherwise read in the event's time zone. */
export function parseWhen(s: string | null | undefined, tz: string): Date | null {
  if (!s) return null;
  const v = s.trim();
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(v) && /T\d/.test(v)) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return zonedToUtc(v, tz);
}

/** The next 09:00 Bangkok (02:00 UTC) after now; for weekly sources, the next Monday's. */
export function nextCheckAt(frequency: 'daily' | 'weekly', now: Date) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 2));
  if (d <= now) d.setUTCDate(d.getUTCDate() + 1);
  if (frequency === 'weekly') while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

// ---------- what a page says about its events ----------

/** An event as read from a page, before it is saved. */
export interface Candidate {
  title: string;
  url: string;
  /** As written on the page ("2027-01-08T18:30:00+07:00" or local "2027-01-08T18:30"). */
  start?: string | null;
  end?: string | null;
  city?: string | null;
  country?: string | null;
  online?: boolean;
  venue?: string | null;
  address?: string | null;
  price?: string | null;
  isFree?: boolean | null;
  organiser?: string | null;
  organiserUrl?: string | null;
  image?: string | null;
  description?: string | null;
  lineup?: string[];
  topics?: string[];
  /** The AI could not say whether it is a tech event. */
  unchecked?: boolean;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null;
const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v);
const types = (o: Obj) => [o['@type']].flat().map((t) => String(t ?? ''));

/** HTML entities that JSON-LD and calendar texts carry. */
export function decodeEntities(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}
const plain = (s: string | null) =>
  s
    ? decodeEntities(s.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim()
    : null;

const CURRENCY: Record<string, string> = { THB: '฿', SGD: 'S$', USD: 'US$', EUR: '€', MYR: 'RM' };

/**
 * The price as the organiser shows it, in its own currency (never converted): "Free", "฿450", or
 * the range of the paid tickets "฿450 – ฿900". A 0 next to paid prices is not a ticket (Eventbrite
 * puts its "Get notified" or waitlist option there), so it is left out: "lowPrice 0, highPrice
 * 929.58" alone reads "Up to US$929.58".
 */
export function priceFromOffers(offers: unknown): { price: string | null; isFree: boolean | null } {
  const list = [offers].flat().filter(isObj);
  const prices: { n: number; cur: string }[] = [];
  for (const o of list) {
    const cur = (str(o.priceCurrency) ?? '').toUpperCase();
    for (const v of [o.price, o.lowPrice, o.highPrice]) {
      const n = Number(str(v));
      if (str(v) !== null && !Number.isNaN(n)) prices.push({ n, cur });
    }
  }
  if (!prices.length) return { price: null, isFree: null };
  if (!prices.some((p) => p.n > 0)) return { price: 'Free', isFree: true };
  // One currency: the one of the dearest ticket (a free ticket often comes without any).
  const cur = prices.reduce((a, b) => (b.n > a.n ? b : a)).cur;
  const paid = prices.filter((p) => p.n > 0 && (p.cur === cur || !p.cur));
  const sym = CURRENCY[cur] ?? (cur ? `${cur} ` : '');
  const money = (n: number) => `${sym}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const low = Math.min(...paid.map((p) => p.n));
  const high = Math.max(...paid.map((p) => p.n));
  const withZero = prices.some((p) => p.n === 0);
  const price =
    low !== high
      ? `${money(low)} – ${money(high)}`
      : withZero
        ? `Up to ${money(high)}`
        : money(low);
  return { price, isFree: false };
}

function eventFromLd(o: Obj, base: string): Candidate | null {
  const title = plain(str(o.name));
  const url = str(o.url) ?? str(first(o.sameAs)) ?? null;
  if (!title) return null;
  const loc = [o.location].flat().filter(isObj);
  const place = loc.find((l) => !types(l).includes('VirtualLocation')) ?? null;
  const addr = place && (isObj(place.address) ? place.address : null);
  const online =
    String(o.eventAttendanceMode ?? '').includes('Online') && !place
      ? true
      : loc.length > 0 && !place;
  const organiser = first(o.organizer);
  const performers = [o.performer].flat().filter(Boolean);
  const { price, isFree } = priceFromOffers(o.offers);
  let link: string | null = null;
  try {
    link = url ? new URL(url, base).href : null;
  } catch {
    link = null;
  }
  return {
    title,
    url: link ?? base,
    start: str(o.startDate),
    end: str(o.endDate),
    city: addr ? str(addr.addressLocality) : place ? null : null,
    country: addr
      ? (str(isObj(addr.addressCountry) ? addr.addressCountry.name : addr.addressCountry) ?? null)
      : null,
    online,
    venue: place ? plain(str(place.name)) : null,
    address: addr
      ? [str(addr.streetAddress), str(addr.addressLocality)].filter(Boolean).join(', ') || null
      : typeof place?.address === 'string'
        ? place.address
        : null,
    price: isObj(o) && o.isAccessibleForFree === true ? 'Free' : price,
    isFree: o.isAccessibleForFree === true ? true : isFree,
    organiser: isObj(organiser) ? plain(str(organiser.name)) : plain(str(organiser)),
    organiserUrl: isObj(organiser) ? str(organiser.url) : null,
    image: str(isObj(first(o.image)) ? (first(o.image) as Obj).url : first(o.image)),
    description: plain(str(o.description))?.slice(0, 3000) ?? null,
    lineup: performers
      .map((p) => (isObj(p) ? plain(str(p.name)) : plain(str(p))))
      .filter((p): p is string => !!p)
      .slice(0, 30),
  };
}

/** Every schema.org Event in a page's JSON-LD (Eventbrite, Luma, Meetup and many sites have them). */
export function jsonLdEvents(html: string, base: string): Candidate[] {
  const out: Candidate[] = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const visit = (v: unknown, depth: number) => {
    if (depth > 6) return;
    if (Array.isArray(v)) return v.forEach((x) => visit(x, depth + 1));
    if (!isObj(v)) return;
    if (types(v).some((t) => /Event$/.test(t) && t !== 'PublicationEvent')) {
      const e = eventFromLd(v, base);
      if (e) out.push(e);
      return;
    }
    for (const k of ['@graph', 'itemListElement', 'item', 'mainEntity', 'subEvent'])
      if (k in v) visit(v[k], depth + 1);
  };
  for (const m of html.matchAll(re)) {
    try {
      visit(JSON.parse(m[1]!.trim()), 0);
    } catch {
      // A broken JSON-LD block: the AI reads the page instead.
    }
  }
  const seen = new Set<string>();
  return out.filter((e) => {
    const k = `${urlKey(e.url)}|${e.start ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The events of a calendar feed (.ics), with their times as UTC or local in their TZID. */
export function icsEvents(text: string): (Candidate & { tz?: string })[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out: (Candidate & { tz?: string })[] = [];
  let cur: Record<string, { value: string; params: string }> | null = null;
  const unescape = (s: string) =>
    s
      .replace(/\\n/gi, '\n')
      .replace(/\\([,;\\])/g, '$1')
      .trim();
  const when = (f?: { value: string; params: string }) => {
    if (!f) return { at: null as string | null, tz: undefined as string | undefined };
    const v = f.value;
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
    if (!m) return { at: null, tz: undefined };
    const [, y, mo, d, h, mi, , z] = m;
    const tz = /TZID=([^;:]+)/.exec(f.params)?.[1]?.replace(/"/g, '');
    const local = `${y}-${mo}-${d}${h ? `T${h}:${mi}` : ''}`;
    return { at: z ? `${local}:00Z` : local, tz };
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') cur = {};
    else if (line === 'END:VEVENT' && cur) {
      const s = when(cur.DTSTART);
      const e = when(cur.DTEND);
      const title = cur.SUMMARY ? unescape(cur.SUMMARY.value) : '';
      const url = cur.URL?.value.trim();
      const desc = cur.DESCRIPTION ? unescape(cur.DESCRIPTION.value) : null;
      const descUrl = desc ? /https?:\/\/\S+/.exec(desc)?.[0] : undefined;
      const location = cur.LOCATION ? unescape(cur.LOCATION.value) : null;
      if (title && s.at && (url || descUrl))
        out.push({
          title,
          url: (url || descUrl)!,
          start: s.at,
          end: e.at,
          tz: s.tz,
          venue: location?.split(',')[0]?.trim() || null,
          address: location,
          online: !!location && /^https?:\/\//.test(location),
          description: desc?.slice(0, 3000) ?? null,
        });
      cur = null;
    } else if (cur) {
      const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(line);
      if (m) cur[m[1]!] = { params: m[2] ?? '', value: m[3] ?? '' };
    }
  }
  return out;
}

// ---------- Workers AI ----------

/** First JSON object in a model's answer (models sometimes wrap it in ```json fences or words). */
export function parseAiJson(text: string): unknown {
  const t = text.replace(/```(?:json)?/g, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    return null;
  }
}

const s = (max: number) =>
  z
    .union([z.string(), z.number()])
    .nullish()
    .transform((v) =>
      v === null || v === undefined ? null : String(v).trim().slice(0, max) || null,
    );
const topicList = z
  .array(z.string())
  .nullish()
  .transform((list) =>
    (list ?? [])
      .map((t) => TOPICS.find((x) => x.toLowerCase() === t.trim().toLowerCase()))
      .filter((t): t is (typeof TOPICS)[number] => !!t)
      .slice(0, 3),
  );

/** One event the AI read on a listing page. */
export const AiListedEvent = z.object({
  title: s(200),
  url: s(1000),
  start: s(40),
  end: s(40),
  city: s(80),
  country: s(80),
  online: z.boolean().nullish(),
  venue: s(200),
  price: s(60),
  free: z.boolean().nullish(),
  organiser: s(120),
  tech: z.boolean().nullish(),
  topics: topicList,
});
export const AiListingAnswer = z.object({ events: z.array(z.unknown()).default([]) });

/** The AI's verdict on events read from JSON-LD or a calendar: which are tech, their topics. */
export const AiClassifyAnswer = z.object({
  events: z
    .array(z.object({ i: z.coerce.number().int(), tech: z.boolean().nullish(), topics: topicList }))
    .default([]),
});

/** What the AI read on an event's own page. */
export const AiDetailAnswer = z.object({
  title: s(200),
  start: s(40),
  end: s(40),
  city: s(80),
  country: s(80),
  online: z.boolean().nullish(),
  venue: s(200),
  address: s(300),
  price: s(60),
  free: z.boolean().nullish(),
  language: s(60),
  organiser: s(120),
  summary: s(400),
  description: s(3000),
  program: z
    .array(z.object({ time: s(20), title: s(200) }))
    .nullish()
    .transform((l) =>
      (l ?? [])
        .filter((p) => p.title)
        .map((p) => ({ time: p.time ?? '', title: p.title! }))
        .slice(0, 30),
    ),
  lineup: z
    .array(z.string())
    .nullish()
    .transform((l) =>
      (l ?? [])
        .map((x) => x.trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 30),
    ),
  topics: topicList,
  big: z.boolean().nullish(),
  tech: z.boolean().nullish(),
});
export type AiDetail = z.infer<typeof AiDetailAnswer>;

/** The team's "What to look for" (Sources tab) when never saved. */
export const DEFAULT_LOOK_FOR =
  'Tech, startup, AI, fintech, developer, product, design, cybersecurity, climate tech and investor events. Not job fairs, crypto trading courses, MLM, real estate, defence or general sales seminars, and not academic paper conferences that charge authors fees.';

export const SYSTEM = `You read web pages for the Tech agenda of La French Tech Bangkok, a list of technology events in Bangkok, Thailand, Singapore, Southeast Asia (ASEAN) and France. You answer with one JSON object only, no other text. You never invent facts: a value the page does not give is null.`;

const today = (now: Date) => now.toISOString().slice(0, 10);

/** Read the events listed on a page that has no machine-readable events. */
export function listingPrompt(page: string, url: string, lookFor: string, now: Date) {
  return `Page: ${url}
Today: ${today(now)}
What counts as a tech event: ${lookFor}

List every event on this page that starts today or later. For each one give:
{"title", "url" (the event's own link from the page, absolute), "start" and "end" ("YYYY-MM-DDTHH:MM" local time at the venue, or "YYYY-MM-DD" when no time), "city", "country", "online" (true when it only happens online), "venue", "price" (exactly as written on the page, in its own currency, never converted, e.g. "Free", "฿450", "S$290"; several ticket types as a range from the cheapest to the dearest, e.g. "฿450 – ฿900"; leave out a 0 that is only a waitlist or "get notified" option), "free" (true, false or null), "organiser", "tech" (true when it is a tech event as defined above), "topics" (0 to 3 of: ${TOPICS.join(', ')})}

Answer: {"events": [ ... ]} (at most 40 events, an empty list when there are none).

Page content:
${page}`;
}

/** Which events (read from JSON-LD or a calendar feed) are tech events. */
export function classifyPrompt(
  list: { title: string; description?: string | null }[],
  lookFor: string,
) {
  const items = list
    .map((e, i) => `${i}. ${e.title}${e.description ? ` — ${e.description.slice(0, 240)}` : ''}`)
    .join('\n');
  return `What counts as a tech event: ${lookFor}

For each event below, say whether it is a tech event and give 0 to 3 topics from: ${TOPICS.join(', ')}.
Answer: {"events": [{"i": 0, "tech": true, "topics": ["AI"]}, ...]} with one entry per event.

Events:
${items}`;
}

/** Read an event's own page. */
export function detailPrompt(page: string, url: string, known: Candidate, lookFor: string) {
  return `Event page: ${url}
Already known: ${JSON.stringify({ title: known.title, start: known.start, venue: known.venue, price: known.price })}
What counts as a tech event: ${lookFor}

From the page, give:
{"title", "start" and "end" ("YYYY-MM-DDTHH:MM" local time at the venue), "city", "country", "online", "venue", "address", "price" (exactly as written on the page, in its own currency, never converted; "Free" when free; several ticket types as a range from the cheapest to the dearest, e.g. "฿450 – ฿900"; leave out a 0 that is only a waitlist or "get notified" option), "free" (true/false/null), "language", "organiser", "summary" (one or two plain sentences on what the event is, in English, no hype), "description" (the organiser's description, up to 15 lines, in English, plain text), "program" ([{"time": "HH:MM", "title"}], the agenda if the page has one), "lineup" (speakers, hosts or partners named on the page, "Name (Company)"), "topics" (0 to 3 of: ${TOPICS.join(', ')}), "big" (true only for a large conference, summit, festival or expo whose page shows its size: several days, thousands of attendees, dozens of speakers or exhibitors; false for meetups, talks, workshops and academic paper conferences), "tech" (true when it is a tech event as defined above)}
Copy dates, venue and prices only from this page; null when the page does not say.

Page content:
${page}`;
}

/** Warnings shown to the team under an event in To review. */
export function notesFor(e: {
  startsAt: Date | null;
  price: string | null;
  venue: string | null;
  region: string;
  imageKey: string | null;
  summary: string | null;
}) {
  const notes: string[] = [];
  if (!e.startsAt) notes.push('Date not found on the page: add it before publishing.');
  if (!e.price) notes.push('Price not found on the page.');
  if (!e.venue && e.region !== 'online') notes.push('Venue not found on the page.');
  if (!e.imageKey) notes.push('No picture found: the card shows the organiser’s name instead.');
  if (!e.summary) notes.push('No summary: the card shows the title only.');
  return notes;
}

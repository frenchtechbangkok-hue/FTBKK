// Tech agenda: the checks around reading an event's page (pure, tested in test/agenda-check.test.ts).
// - Listing sites (dev.events, fintechnews…) are never the final link: the organiser's page is found.
// - Pictures: the event's photo first, then the organiser's logo or icon.
// - Prices: as written on the organiser's page, in its own currency, a range of the paid tickets.
// - Double check: date, venue, price and link are compared with the page's own text before an
//   event goes live by itself; a second model settles a disagreement (lib/agenda-run.ts).
// - Re-checks: when each event is read again, more often as it gets close.
import { z } from 'zod';
import { decodeEntities, titleSimilarity } from './agenda';
import { dateFormat } from './format';

// ---------- listing sites and the organiser's own page ----------

/** Sites that list other people's events: their page is never the event's final link. */
const AGGREGATOR_HOSTS = [
  'dev.events',
  'fintechnews.sg',
  'fintechnews.id',
  'fintechnews.my',
  'fintechnews.ph',
  'fintechnews.ch',
  'fintechnews.hk',
  'allevents.in',
  '10times.com',
  'wysera.ai',
  'eventbrowse.com',
  'conferenceindex.org',
  'createwith.com',
  'luminik.io',
  'showsbee.com',
  'infosec-conferences.com',
  'bigevent.io',
  'au-startups.com',
  'confs.tech',
  'eventseye.com',
  'tradefairdates.com',
  'expopromoter.com',
  'nferias.com',
  'dealroom.co',
  'startupblink.com',
];
/** Search and list pages of ticket sites (their event pages are fine). */
const AGGREGATOR_PATHS: [RegExp, RegExp][] = [
  [/(^|\.)eventbrite\./, /^\/(d|b|o)\//],
  [/(^|\.)meetup\.com$/, /^\/(find|[a-z]{2}-[a-z]{2}\/find)\b/],
  [/(^|\.)luma\.com$|(^|\.)lu\.ma$/, /^\/(discover|[a-z]+\/?$)/],
];
const SOCIAL =
  /(^|\.)(facebook|fb|instagram|twitter|x|linkedin|youtube|youtu|tiktok|t|wa|whatsapp|line|telegram|google|goo|apple|maps\.app\.goo|bit)\.(com|me|ly|gl|be|co)$/;

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

/** Whether a link is a listing site's page rather than the organiser's. */
export function isAggregator(url: string) {
  const h = host(url);
  if (!h) return false;
  if (AGGREGATOR_HOSTS.some((a) => h === a || h.endsWith(`.${a}`))) return true;
  let path = '/';
  try {
    path = new URL(url).pathname;
  } catch {
    return false;
  }
  return AGGREGATOR_PATHS.some(([hRe, pRe]) => hRe.test(h) && pRe.test(path));
}

/** Attribute values of every tag of one kind, in any attribute order. */
function tags(html: string, name: string) {
  const out: Record<string, string>[] = [];
  const re = new RegExp(`<${name}\\b([^>]*)>`, 'gi');
  for (const m of html.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of m[1]!.matchAll(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g))
      attrs[a[1]!.toLowerCase()] = decodeEntities(a[3] ?? a[4] ?? a[5] ?? '');
    out.push(attrs);
  }
  return out;
}
const abs = (u: string | undefined | null, base: string) => {
  if (!u || /^(data|javascript|mailto|tel):/i.test(u.trim())) return null;
  try {
    return new URL(u.trim(), base).href;
  } catch {
    return null;
  }
};
/** `?url=` and `?u=` redirect links lead to their target. */
function unwrap(u: string) {
  try {
    const x = new URL(u);
    for (const k of ['url', 'u', 'target', 'redirect', 'dest']) {
      const v = x.searchParams.get(k);
      if (v && /^https?:\/\//.test(v)) return v;
    }
  } catch {
    /* kept as is */
  }
  return u;
}

/** The page's own title (og:title, else <title>), for "is this the same event?". */
export function pageTitle(html: string) {
  const og = tags(html, 'meta').find(
    (m) => (m.property ?? m.name)?.toLowerCase() === 'og:title' && m.content,
  )?.content;
  if (og) return og.trim();
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  return t ? decodeEntities(t).replace(/\s+/g, ' ').trim() : null;
}

const OFFICIAL_WORDS =
  /(official|website|web site|visit|event page|register|registration|tickets?|book|site officiel|inscription|more info)/i;
const SKIP_LINK =
  /\/(share|sharer|intent|login|signin|signup|privacy|terms|cookie|calendar|ical|feed)\b|\.(ics|pdf|jpg|png|gif|svg)(\?|$)/i;

/**
 * The organiser's page as a listing page links to it, best first: JSON-LD url/sameAs on another
 * site, then outside links scored by their words ("Official website", "Register") and by the
 * event's title in the link or its address.
 */
export function officialLinks(html: string, base: string, event: { title: string }) {
  const own = host(base);
  const scored = new Map<string, number>();
  const add = (u: string | null, score: number) => {
    if (!u) return;
    const v = unwrap(u);
    const h = host(v);
    if (!h || h === own || h.endsWith(`.${own}`) || SOCIAL.test(h) || isAggregator(v)) return;
    if (SKIP_LINK.test(v)) return;
    scored.set(v, Math.max(scored.get(v) ?? 0, score));
  };
  for (const m of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    for (const u of m[1]!.matchAll(/"(?:url|sameAs)"\s*:\s*"([^"]+)"/g))
      add(abs(u[1]!.replace(/\\\//g, '/'), base), 10);
  }
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(m[1]!);
    const u = abs(decodeEntities(href?.[2] ?? href?.[3] ?? ''), base);
    if (!u) continue;
    const text = decodeEntities(m[2]!.replace(/<[^>]+>/g, ' ')).trim();
    let score = 1;
    if (OFFICIAL_WORDS.test(text) || OFFICIAL_WORDS.test(m[1]!)) score += 5;
    score += Math.round(titleSimilarity(text, event.title) * 4);
    score += Math.round(titleSimilarity(u.replace(/[/._-]+/g, ' '), event.title) * 4);
    add(u, score);
  }
  return [...scored.entries()]
    .filter(([, s]) => s >= 3)
    .sort((a, b) => b[1] - a[1])
    .map(([u]) => u)
    .slice(0, 5);
}

/** A link to the page's tickets or registration on the same site or a ticket site. */
export function ticketLink(html: string, base: string) {
  const own = host(base);
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(m[1]!);
    const u = abs(decodeEntities(href?.[2] ?? href?.[3] ?? ''), base);
    if (!u || u.split('#')[0] === base.split('#')[0]) continue;
    const text = decodeEntities(m[2]!.replace(/<[^>]+>/g, ' '));
    if (
      !/ticket|register|registration|pricing|price|passes|billet|tarif|inscription/i.test(
        `${text} ${u}`,
      )
    )
      continue;
    const h = host(u);
    if (
      h === own ||
      /(eventbrite|ti\.to|tito|luma|lu\.ma|eventyay|peatix|zipevent|ticketmelon|eventpop|weezevent|billetweb|hopin|swapcard)/.test(
        h,
      )
    )
      return u;
  }
  return null;
}

// ---------- pictures ----------

/**
 * Picture links on a page, best first, each with its kind: the event's photo (JSON-LD image,
 * og:image, twitter:image), then the organiser's logo (header logo, JSON-LD logo, app icons).
 */
export function imageCandidates(html: string, base: string, ldImage?: string | null) {
  const out: { url: string; kind: 'photo' | 'logo' }[] = [];
  const add = (u: string | null | undefined, kind: 'photo' | 'logo') => {
    const v = abs(u ?? null, base);
    if (v && !out.some((o) => o.url === v)) out.push({ url: v, kind });
  };
  add(ldImage, 'photo');
  const metas = tags(html, 'meta');
  const meta = (...names: string[]) =>
    metas.filter((m) => names.includes((m.property ?? m.name ?? m.itemprop ?? '').toLowerCase()));
  for (const m of meta('og:image:secure_url', 'og:image', 'og:image:url')) add(m.content, 'photo');
  for (const m of meta('twitter:image', 'twitter:image:src', 'image')) add(m.content, 'photo');
  const links = tags(html, 'link');
  for (const l of links) if ((l.rel ?? '').toLowerCase() === 'image_src') add(l.href, 'photo');
  for (const img of tags(html, 'img')) {
    const hint = `${img.class ?? ''} ${img.alt ?? ''} ${img.id ?? ''} ${img.src ?? ''}`;
    if (/logo/i.test(hint)) add(img.src ?? img['data-src'], 'logo');
  }
  for (const m of html.matchAll(/"logo"\s*:\s*(?:\{[^}]*?"url"\s*:\s*)?"([^"]+)"/g))
    add(m[1]!.replace(/\\\//g, '/'), 'logo');
  const icons = links
    .filter((l) => /apple-touch-icon|(^|\s)icon(\s|$)/i.test(l.rel ?? ''))
    .map((l) => ({
      href: l.href,
      size: Number(/(\d+)x\d+/.exec(l.sizes ?? '')?.[1] ?? 0),
      apple: /apple/i.test(l.rel ?? ''),
    }))
    .filter((l) => l.apple || l.size >= 96)
    .sort((a, b) => b.size - a.size);
  for (const i of icons) add(i.href, 'logo');
  return out.slice(0, 8);
}

/** What a downloaded picture is, from its first bytes (servers often send the wrong type). */
export function sniffImage(bytes: Uint8Array) {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8) return { type: 'image/jpeg', ext: 'jpg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return { type: 'image/png', ext: 'png' };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { type: 'image/gif', ext: 'gif' };
  const ascii = String.fromCharCode(...b.slice(0, 12));
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP')
    return { type: 'image/webp', ext: 'webp' };
  if (ascii.slice(4, 12).startsWith('ftypavif') || ascii.slice(4, 12).startsWith('ftypavis'))
    return { type: 'image/avif', ext: 'avif' };
  return null;
}

// ---------- prices ----------

const CURRENCIES: [RegExp, string][] = [
  [/฿|\bTHB\b|\bbaht\b|บาท/i, '฿'],
  [/\bS\$|\bSGD\b/i, 'S$'],
  [/\bUS\$|\bUSD\b/i, 'US$'],
  [/€|\bEUR\b/i, '€'],
  [/\bRM\b|\bMYR\b/i, 'RM'],
  [/\bRp\.?|\bIDR\b/i, 'Rp'],
  [/₱|\bPHP\b/i, '₱'],
  [/₫|\bVND\b/i, '₫'],
  [/\$/, '$'],
];
// "1,500", "1.500,00", "12.50", "400"; never a number glued to more digits ("$150 2027" is not 150,202).
const AMOUNT = String.raw`\d{1,3}(?:[,.]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?(?!\d)`;
const SYMBOL = String.raw`฿|THB|S\$|SGD|US\$|USD|€|EUR|RM|MYR|Rp\.?|IDR|₱|PHP|₫|VND|£|GBP|\$`;
const AFTER = String.raw`THB|baht|Baht|บาท|SGD|USD|EUR|MYR|IDR|PHP|VND|GBP|€|£`;
const MONEY_RE = () =>
  new RegExp(String.raw`(${SYMBOL})\s?(${AMOUNT})|(${AMOUNT})\s?(${AFTER})(?![A-Za-z])`, 'g');
const symbolOf = (raw: string) =>
  ([...CURRENCIES, [/£|\bGBP\b/i, '£'] as [RegExp, string]].find(([r]) => r.test(raw))?.[1] ??
    '') as string;

const toNumber = (s: string) => {
  const t = s.replace(/\s/g, '');
  // "1.999,00" (European): dots for thousands, comma for decimals.
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  // "499,00": comma for decimals.
  if (/^\d+,\d{2}$/.test(t)) return Number(t.replace(',', '.'));
  // "1.500" or "1,500" as thousands; "12.50" as decimals.
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
  return Number(t.replace(/,/g, ''));
};
const money = (sym: string, n: number) =>
  `${sym}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/** Amounts above this are not a ticket (a funding round, a prize, a member count). Rp and ₫ aside. */
const MAX_TICKET: Record<string, number> = { Rp: 100_000_000, '₫': 500_000_000, '฿': 300_000 };

/** The amounts of a text, with their currency: years, counts and huge sums left out. */
function amountsIn(text: string) {
  const found: { n: number; sym: string }[] = [];
  for (const m of text.matchAll(MONEY_RE())) {
    const sym = symbolOf(m[1] ?? m[4] ?? '');
    const n = toNumber(m[2] ?? m[3] ?? '');
    if (!sym || Number.isNaN(n)) continue;
    if (/^20\d\d$/.test(String(n))) continue; // a year read as a price ("€2027")
    if (n > (MAX_TICKET[sym] ?? 20_000)) continue;
    found.push({ n, sym });
  }
  return found;
}

/** A range of paid tickets in one currency, as the team shows it ("฿450 – ฿900", "Up to US$929.58"). */
function rangeOf(sym: string, nums: number[]) {
  const paid = nums.filter((n) => n > 0);
  if (!paid.length) return 'Free';
  const low = Math.min(...paid);
  const high = Math.max(...paid);
  // A 0 next to a paid ticket is a "Get notified" or waitlist option: "Up to US$929.58".
  if (low === high)
    return paid.length < nums.length ? `Up to ${money(sym, high)}` : money(sym, low);
  // A "1" or "3" next to a €2,195 pass is a code, a quantity or a discount, not a ticket.
  if (low < high * 0.05) return `Up to ${money(sym, high)}`;
  return `${money(sym, low)} – ${money(sym, high)}`;
}

const FREE_WORDS =
  /\b(free (admission|entry|event|of charge|to attend|registration|ticket)|entry is free|admission (is )?free|free for all|no charge|gratuit|เข้าฟรี)\b/i;

/**
 * Prices written on a page ("from 400 THB for students", "S$290", "€125 – €495"), as the team
 * shows them: the range of the paid tickets in the page's currency. Null when none is found.
 * Give it ticket lines only (ticketLines): any other amount on a page is not a ticket.
 */
export function pricesInText(text: string) {
  const found = amountsIn(text);
  if (!found.length) return FREE_WORDS.test(text) ? 'Free' : null;
  const counts = new Map<string, number>();
  for (const f of found) counts.set(f.sym, (counts.get(f.sym) ?? 0) + 1);
  const sym = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  return rangeOf(
    sym,
    found.filter((f) => f.sym === sym).map((f) => f.n),
  );
}

/** Words that make a line about tickets; other words that make an amount something else. */
const TICKET_WORDS =
  /\b(tickets?|pass(es)?|admission|early[ -]?bird|regular|standard|vip|delegate|registration fee|entry fee|fees?|price|pricing|tarifs?|billets?|students?|ค่าเข้า|บัตร)\b/i;
const NOT_A_TICKET =
  /\b(members?|attendees|participants|people|followers|prize|prizes|raised|funding|fund|invest(ed|ment|ors?)?|billion|million|bn|mn|save|saving|off|discount|sponsor(s|ship)?|grant|revenue|valuation|market|salary|jobs?|worth|award)\b/i;

/** The lines of a page that talk about tickets, without counts, prizes or funding. */
export function ticketLines(text: string) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length < 400 && TICKET_WORDS.test(l) && !NOT_A_TICKET.test(l))
    .join('\n');
}

/** Whether every amount of a price is written next to a currency on a ticket line of the page. */
export function priceOnPage(price: string, text: string) {
  if (/^free\b/i.test(price.trim()))
    return FREE_WORDS.test(text) || /\bfree\b/i.test(ticketLines(text));
  const want = amountsIn(normalisePrice(price) ?? price).map((a) => a.n);
  if (!want.length) return false;
  const have = new Set(amountsIn(ticketLines(text)).map((a) => a.n));
  return want.every((n) => have.has(n));
}

/** Words an AI or a listing writes when it has no value (stored as nothing). */
export const PLACEHOLDER =
  /^(not shown|not stated|not given|n\/?a|none|null|unknown|tb[ac]|to be (announced|confirmed)|-+)\.?$/i;
export const clean = (s: string | null | undefined) => {
  const t = s?.trim();
  return t && !PLACEHOLDER.test(t) ? t : null;
};

/**
 * One way of writing prices on the site: "THB3,000.00" → "฿3,000", "€499,00 – €1.999,00" →
 * "€499 – €1,999", "140 € HT" → "€140 HT", "$0 – $615.41" → "Up to $615.41". Wording without
 * amounts ("By invitation", "Free trade registration") stays as it is; nothing usable → null.
 */
export function normalisePrice(price: string | null | undefined) {
  const p = clean(price);
  if (!p) return null;
  if (/^free\b/i.test(p) && !amountsIn(p).length) return p.replace(/^free\b/i, 'Free');
  const found = amountsIn(p);
  if (!found.length) return /\d/.test(p) ? null : p;
  // Several currencies or extra wording ("members", "+VAT", "per student") are kept as written,
  // only the amounts are tidied.
  const sym = found[0]!.sym;
  const tail = (p.match(/\b(HT|TTC|excl\.? VAT|incl\.? VAT|\+ ?VAT)\b.*$/i)?.[0] ?? '').trim();
  const words = p
    .replace(MONEY_RE(), '')
    .replace(/\b(HT|TTC|excl\.? VAT|incl\.? VAT|\+ ?VAT)\b.*$/i, '')
    .replace(/[–\-—to,;/()]+/gi, ' ')
    .replace(/\b(from|up|starting|at|only|tickets?)\b/gi, ' ')
    .trim();
  if (words || /[();]/.test(p) || found.some((f) => f.sym !== sym)) {
    return p.replace(MONEY_RE(), (m, s1, a1, a2, s2) =>
      money(symbolOf(s1 ?? s2 ?? ''), toNumber(a1 ?? a2 ?? '')),
    );
  }
  const r = rangeOf(
    sym,
    found.map((f) => f.n),
  );
  const range =
    /^up to\b/i.test(p) && found.length === 1
      ? `Up to ${r}`
      : /^from\b/i.test(p) && found.length === 1
        ? `From ${r}`
        : r;
  return tail ? `${range} ${tail}` : range;
}

/** Whether two prices say the same thing, however they are written. */
export const samePrice = (a: string | null | undefined, b: string | null | undefined) =>
  (normalisePrice(a) ?? '').toLowerCase() === (normalisePrice(b) ?? '').toLowerCase();

// ---------- what the AI gets to read ----------

const KEYWORDS =
  /ticket|price|pricing|pass\b|register|registration|fee|THB|฿|S\$|US\$|USD|€|venue|location|address|date|when|where|agenda|speaker/i;

/** The page's start plus the passages around tickets, dates and the venue, within max characters. */
export function trimForAi(text: string, max: number) {
  if (text.length <= max) return text;
  const head = text.slice(0, Math.floor(max * 0.55));
  const parts: string[] = [];
  let used = head.length;
  const lines = text.slice(head.length).split(/\n/);
  let at = head.length;
  for (const line of lines) {
    if (used > max - 200) break;
    if (KEYWORDS.test(line)) {
      const from = Math.max(head.length, at - 250);
      const piece = text.slice(from, Math.min(text.length, at + line.length + 350));
      parts.push(piece);
      used += piece.length + 5;
    }
    at += line.length + 1;
  }
  return `${head}\n…\n${parts.join('\n…\n')}`.slice(0, max);
}

// ---------- double check ----------

export type Check = 'ok' | 'unconfirmed' | 'conflict';
export interface Checks {
  date: Check;
  venue: Check;
  price: Check;
  link: Check;
}

const EN_MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const FR_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** The day of an instant in the event's time zone (year, month 1-12, day). */
export function localDay(d: Date, tz: string) {
  const parts = dateFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(d);
  const p = (t: string) => Number(parts.find((x) => x.type === t)?.value);
  return { y: p('year'), m: p('month'), d: p('day') };
}

/** Whether the page's text gives this day ("8 March 2027", "March 8", "2027-03-08", "8 mars", "08/03/2027"). */
export function dateOnPage(d: Date, tz: string, text: string) {
  const { y, m, d: day } = localDay(d, tz);
  const t = text.toLowerCase().replace(/\s+/g, ' ');
  const mm = String(m).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  if (
    t.includes(`${y}-${mm}-${dd}`) ||
    t.includes(`${dd}/${mm}/${y}`) ||
    t.includes(`${dd}.${mm}.${y}`)
  )
    return true;
  for (const name of [EN_MONTHS[m - 1]!, FR_MONTHS[m - 1]!]) {
    for (const n of [name, name.slice(0, 3)]) {
      const single = new RegExp(
        String.raw`(\b0?${day}(st|nd|rd|th|er)?\s+${n}\b)|(\b${n}\.?\s+0?${day}(st|nd|rd|th)?\b)`,
        'i',
      );
      if (single.test(t)) return true;
      // A range that holds the day: "7-9 March", "March 7 – 9", "du 7 au 9 mars".
      const ranges = [
        new RegExp(
          String.raw`\b(\d{1,2})(?:st|nd|rd|th|er)?\s*(?:-|–|to|au|and|&)\s*(\d{1,2})(?:st|nd|rd|th)?\s+${n}\b`,
          'gi',
        ),
        new RegExp(
          String.raw`\b${n}\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s*(?:-|–|to|and|&)\s*(\d{1,2})\b`,
          'gi',
        ),
      ];
      for (const re of ranges)
        for (const r of t.matchAll(re)) if (+r[1]! <= day && day <= +r[2]!) return true;
    }
  }
  return false;
}

/**
 * Compares what was read with the page's own text: each of date, venue, price and link is ok,
 * unconfirmed (not found on the page) or in conflict (two readings disagree).
 */
export function verifyFacts(
  v: {
    startsAt: Date | null;
    otherStart?: Date | null;
    tz: string;
    venue: string | null;
    city: string | null;
    price: string | null;
    url: string;
    titleMatches: boolean;
  },
  text: string,
): Checks {
  const t = text.toLowerCase();
  let date: Check = 'unconfirmed';
  if (v.startsAt) {
    const a = localDay(v.startsAt, v.tz);
    const b = v.otherStart ? localDay(v.otherStart, v.tz) : null;
    if (b && (a.y !== b.y || a.m !== b.m || a.d !== b.d)) date = 'conflict';
    else if (b || dateOnPage(v.startsAt, v.tz, text)) date = 'ok';
  }
  let venue: Check = 'unconfirmed';
  if (v.venue) {
    const ws = v.venue
      .toLowerCase()
      .split(/[^a-z0-9฀-๿]+/)
      .filter((w) => w.length > 2);
    const hits = ws.filter((w) => t.includes(w)).length;
    if ((ws.length && hits / ws.length >= 0.6) || (v.city && t.includes(v.city.toLowerCase())))
      venue = 'ok';
  }
  const price: Check = !v.price ? 'unconfirmed' : priceOnPage(v.price, text) ? 'ok' : 'conflict';
  const link: Check = isAggregator(v.url) ? 'conflict' : v.titleMatches ? 'ok' : 'unconfirmed';
  return { date, venue, price, link };
}

/** The checks as notes for the team (To review), only the ones that need a look. */
export function checkNotes(c: Checks, detail: { listingDate?: string; pageDate?: string } = {}) {
  const notes: string[] = [];
  if (c.date === 'conflict')
    notes.push(
      `Date differs${detail.listingDate && detail.pageDate ? `: the listing says ${detail.listingDate}, the page says ${detail.pageDate}` : ' between the listing and the page'}. Check it.`,
    );
  if (c.date === 'unconfirmed') notes.push('Date not found in the page text: check it.');
  if (c.link === 'conflict')
    notes.push('Link is a listing site: the organiser’s page was not found.');
  if (c.link === 'unconfirmed')
    notes.push('The page’s title does not match the event’s name: check the link.');
  if (c.price === 'conflict') notes.push('Price not found as such on the page: check it.');
  return notes;
}

/** A second model settles a date that two readings disagree on, quoting the page. */
export function verifyPrompt(
  excerpt: string,
  url: string,
  title: string,
  readings: { start?: string | null; venue?: string | null; price?: string | null },
) {
  return `Event page: ${url}
Event: ${title}
Two readings of this page disagree or could not be confirmed: ${JSON.stringify(readings)}

From the page text below only, give the event's start date, venue and ticket prices, each with the exact words of the page it comes from:
{"start": "YYYY-MM-DD" or null, "start_quote", "venue" or null, "venue_quote", "price" (as written, own currency, a range of the paid tickets, e.g. "฿400 – ฿8,000") or null, "price_quote"}

Page text:
${excerpt}`;
}
export const AiVerifyAnswer = z.object({
  start: z.string().nullish(),
  start_quote: z.string().nullish(),
  venue: z.string().nullish(),
  venue_quote: z.string().nullish(),
  price: z.string().nullish(),
  price_quote: z.string().nullish(),
});

/** A quote the model gives is only trusted when it is really on the page. */
export function quoteOnPage(quote: string | null | undefined, text: string) {
  if (!quote) return false;
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const q = norm(quote);
  return q.length >= 4 && norm(text).includes(q.slice(0, 120));
}

// ---------- reading events again ----------

const DAY = 86_400_000;

/**
 * When an event's page is read again: every 14 days when it is more than 60 days away (7 when
 * the price, picture or venue is still missing), weekly within 60 days, every 2 days within 14,
 * daily in the last 3 days, never once it is over.
 */
export function nextEventCheck(
  startsAt: Date | null,
  endsAt: Date | null,
  now: Date,
  missing: boolean,
) {
  const last = (endsAt ?? startsAt)?.getTime();
  if (last !== undefined && last < now.getTime()) return null;
  const away = startsAt ? (startsAt.getTime() - now.getTime()) / DAY : 90;
  const every = away > 60 ? (missing ? 7 : 14) : away > 14 ? 7 : away > 3 ? 2 : 1;
  return new Date(now.getTime() + every * DAY);
}

/** A failed re-read waits 1, 2, then 4 days. */
export const retryAfter = (fails: number, now: Date) =>
  new Date(now.getTime() + Math.min(4, 2 ** Math.max(0, fails - 1)) * DAY);

/** Words on a page saying the event will not take place as planned. */
export const CANCELLED = /\b(cancel+ed|postponed|annulé|reporté|rescheduled|ยกเลิก|เลื่อน)\b/i;

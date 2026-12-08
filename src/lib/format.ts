export const TZ = 'Asia/Bangkok';

export function mediaUrl(key: string | null | undefined): string | null {
  return key ? `/media/${key.split('/').map(encodeURIComponent).join('/')}` : null;
}

/**
 * A shared Intl.DateTimeFormat for these options. Building one (time zone and locale data) costs
 * about a tenth of a millisecond of Worker CPU, and a page used to build one per date shown: the
 * events page alone spent ~30 ms there. Built on first use, then kept for the life of the isolate
 * (nothing date-dependent is computed here, only the formatter).
 */
const formatters = new Map<string, Intl.DateTimeFormat>();
export function dateFormat(locale: string, opts: Intl.DateTimeFormatOptions) {
  const key = `${locale}|${JSON.stringify(opts)}`;
  let f = formatters.get(key);
  if (!f) formatters.set(key, (f = new Intl.DateTimeFormat(locale, opts)));
  return f;
}

/**
 * dateFormat() for a constant at module scope: nothing is built when the module loads (that runs
 * on every cold start of the Worker), only on the first format() call.
 */
export function lazyDateFormat(locale: string, opts: Intl.DateTimeFormatOptions) {
  return { format: (d?: Date | number) => dateFormat(locale, opts).format(d) };
}

/** A date or time in Bangkok's time zone (the site's events and posts), with shared formatters. */
export function bangkok(
  d: Date | string | number,
  opts: Intl.DateTimeFormatOptions,
  locale = 'en-GB',
) {
  return dateFormat(locale, { timeZone: TZ, ...opts }).format(new Date(d));
}

export function formatDate(d: Date | string | number, opts: Intl.DateTimeFormatOptions = {}) {
  return bangkok(d, { day: 'numeric', month: 'long', year: 'numeric', ...opts });
}

export function formatTime(d: Date | string | number) {
  return bangkok(d, { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatEventDate(
  start: Date | string | number,
  end?: Date | string | number | null,
) {
  const day = formatDate(start, { weekday: 'short' });
  return end ? `${day}, ${formatTime(start)} – ${formatTime(end)}` : `${day}, ${formatTime(start)}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

export function slugify(s: string) {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Minutes to read a text (220 words a minute), counted without building an array of words. */
export function readingMinutes(md: string) {
  let words = 0;
  let inWord = false;
  for (let i = 0; i < (md ?? '').length; i++) {
    const c = md.charCodeAt(i);
    const space = c === 32 || (c >= 9 && c <= 13) || c === 160;
    if (!space && !inWord) words++;
    inWord = !space;
  }
  return Math.max(1, Math.round(words / 220));
}

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

/** "2026-11-03" as "3 November 2026", without Intl (cheap enough for a constant at module scope). */
export function dayLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}

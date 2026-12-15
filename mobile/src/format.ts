/** Dates in Bangkok time, the way the web admin writes them. */
const TZ = 'Asia/Bangkok';

const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts });
const dayFmt = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const timeFmt = fmt({ hour: '2-digit', minute: '2-digit' });
const shortFmt = fmt({ day: 'numeric', month: 'short' });

export const day = (iso: string) => dayFmt.format(new Date(iso));
export const time = (iso: string) => timeFmt.format(new Date(iso));
export const dayTime = (iso: string) => `${day(iso)}, ${time(iso)}`;

/** "5 min ago", "3 h ago", "2 days ago", "12 Nov". */
export function ago(iso: string, now = new Date()) {
  const min = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  const days = Math.floor(min / (24 * 60));
  return days < 7 ? `${days} day${days === 1 ? '' : 's'} ago` : shortFmt.format(new Date(iso));
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–');

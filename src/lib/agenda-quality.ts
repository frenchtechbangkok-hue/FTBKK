/**
 * Tech agenda editorial rules (pure, tested in test/agenda-quality.test.ts): which events the
 * agenda keeps, which ones count as large, and whether the engine can publish one by itself.
 *
 * Eric's rule (December 2026): the agenda is about Bangkok. In Bangkok and the rest of Thailand
 * every tech event is welcome, small meetups included. Elsewhere (Singapore, the rest of ASEAN,
 * France, online) only large events: major conferences, summits, expos, festivals.
 */
import { THAI_CITY, type Region } from './agenda';

export type Verdict = { keep: boolean; reason: string | null; large: boolean; big: boolean };

export interface Judged {
  title: string;
  url: string;
  region: Region | string;
  organiser?: string | null;
  /** The stored city, to catch an event abroad filed under Bangkok by its source. */
  city?: string | null;
  /** Only a listing site's page is known (the organiser's page was not found). */
  listingOnly?: boolean;
  startsAt: Date | null;
  endsAt?: Date | null;
  lineup?: string[];
  price?: string | null;
  /** The AI's "large event" answer, one signal among others. */
  aiBig?: boolean | null;
  /** The page's start, for words like "call for papers" (optional). */
  text?: string | null;
}

/** Thailand: every tech event. */
export const localRegion = (region: string) => region === 'bangkok' || region === 'thailand';

export const THAI_PLACE = new RegExp(`${THAI_CITY.source}|online|virtual`, 'i');

/** Paper-selling "international conferences" (fees for authors, any topic, any city). */
const PAPER_MILL_HOSTS =
  /(^|\.)(iferp\.(in|org)|academicsworld\.org|waset\.org|iser\.co|ired\.org|theiier\.org|conferencealerts\.(com|co\.in)|allconferencealert\.(com|net)|conferenceindex\.org|internationalconferencealerts\.com|isar\.(in|co\.in)|ocean-conference|worldresearchsociety|researchfora\.(net|com)|researchleagues|tars\.co|asr\.(org|co)|globalconference|scienceconferences?\.|academicfora|itrc\.|eurasiaresearch|conferencefora|10times\.com\/.*-international-conference)/i;
const PAPER_MILL_NAMES =
  /\b(IFERP|academics ?world|WASET|IRED|ISER|IIER|Research ?Fora|World Research Society|Eurasia Research|Conference Alerts|Science Conferences?|Abrar Ullah)\b/i;
const PAPER_WORDS =
  /\b(call for papers|paper submission|submit (your|a) paper|abstract submission|proceedings|scopus|author registration|presenter fee|listener fee|ISBN|web of science|journal publication)\b/i;
const PAPER_TITLE =
  /^(\d+(st|nd|rd|th)\s+)?(world|international|global|asia[- ]pacific)\s+(conference|congress|symposium)\s+on\b|\bconference on (applied )?(science|engineering|technology|management|education|social science)/i;
/** A numbered academic edition ("51st World Conference on…", "ICSTE 2026", "APIET 2027"). */
const ACADEMIC_ACRONYM = /\((I|A)[A-Z]{3,6}\)\s*20\d\d|\b(ICSTE|WCASET|APIET|ICGAI|ICADIS)\b/;

/** Not tech: defence, naval, carbon markets, construction, property, jobs. */
const OFF_TOPIC =
  /\b(defen[cs]e|naval|maritime security|military|army|IMDEX|carbon markets?|carbon credits?|CBAM|WORLDBEX|construction|real estate|property expo|condo|job ?fair|career fair|recruitment fair|forex|trading course|MLM|wedding|beauty|halal|food ?(expo|festival)|agri(culture)? expo)\b/i;

/** Small formats: welcome in Thailand, left out elsewhere. */
const SMALL =
  /\b(meet ?ups?|mingle|networking (night|evening|drinks)|drinks|after ?work|apéro|happy hour|breakfast|lunch|brunch|dinner|fireside|talks?|workshops?|masterclass|webinar|bootcamp|office hours|roast|pitch (night|battle|&|and)|pitch & connect|demo night|hack night|study group|book club|community call|ama|panel discussion|info session|open house|x'?mas|christmas)\b/i;
/** Formats that are large by nature (2 points), and words that often come with size (1 point). */
const LARGE_FORMATS =
  /\b(summit|expo|exhibition|festival|congress|convention|trade show|tech week)\b/i;
const LARGE_WORDS = /\b(conference|forum|show|week|world|global|asia|international|apac)\b/i;

/**
 * Large events kept outside Thailand whatever the page says (the flagship events of the
 * December 2026 research): matched on the address or the title.
 */
const FLAGSHIPS =
  /\b(vivatech|viva ?technology|waicf|world ai cannes|devoxx|changenow|bpifrance inno g[ée]n[ée]ration|\bbig 20\d\d|ai day 20\d\d|france digitale|station f|black ?hat|def ?con|money ?20\/20|gitex|atxsg|asia tech ?x|token ?2049|singapore fintech festival|fintechfestival|\bsff\b|switch 20\d\d|superai|sibos|tech week singapore|govware|signal week|paris blockchain week|web summit|rise conference|echelon|wild digital|innovfest|e27|coinfest|money ?asia|seamless asia|ieee cai|fossasia|pycon|aws summit|google i\/o|cloud expo asia|data centre world|big data (& ai )?world|techinasia|tech in asia|slush|bitcoin asia|ethcc|vivatech)\b/i;

const HOURS = 3600_000;

/** Several numbers that say how large an event is; 2 or more outside Thailand, 3 for France. */
export function largeScore(e: Judged) {
  const text = `${e.title} ${e.url}`;
  let score = 0;
  if (FLAGSHIPS.test(text)) score += 3;
  if (LARGE_FORMATS.test(e.title)) score += 2;
  else if (LARGE_WORDS.test(e.title)) score++;
  if (e.startsAt && e.endsAt && e.endsAt.getTime() - e.startsAt.getTime() >= 20 * HOURS) score++;
  if ((e.lineup?.length ?? 0) >= 12) score++;
  if (e.aiBig) score++;
  if (SMALL.test(e.title)) score -= 3;
  // Known only from a listing site: size words and the AI's guess are not enough.
  if (e.listingOnly) score -= 2;
  return score;
}

/** Whether the agenda keeps an event, and whether it shows as a big conference. */
export function judge(e: Judged): Verdict {
  const host = (() => {
    try {
      return new URL(e.url).hostname + new URL(e.url).pathname;
    } catch {
      return e.url;
    }
  })();
  const no = (reason: string): Verdict => ({ keep: false, reason, large: false, big: false });
  if (
    PAPER_MILL_HOSTS.test(host) ||
    PAPER_MILL_NAMES.test(e.organiser ?? '') ||
    ACADEMIC_ACRONYM.test(e.title) ||
    (PAPER_TITLE.test(e.title) &&
      (!e.text || PAPER_WORDS.test(e.text) || /US\$|\$/.test(e.price ?? '')))
  )
    return no('An academic paper conference (fees for authors), not a tech community event.');
  if (localRegion(String(e.region)) && e.city?.trim() && !THAI_PLACE.test(e.city))
    return no(`Not in Thailand (${e.city.trim().slice(0, 40)}): filed under the wrong region.`);
  if (OFF_TOPIC.test(e.title) || OFF_TOPIC.test(e.organiser ?? ''))
    return no('Not a tech event (defence, carbon markets, construction, property or jobs).');
  if (e.listingOnly && !e.organiser?.trim())
    return no(
      'Only a listing site knows it: no organiser and no organiser page found, so nothing to check.',
    );
  const score = largeScore(e);
  const large = score >= (e.region === 'france' ? 3 : 2);
  if (!localRegion(e.region) && !large)
    return no(
      'Outside Thailand the agenda keeps only large events (conferences, summits, expos, festivals).',
    );
  return { keep: true, reason: null, large, big: score >= 3 && !SMALL.test(e.title) };
}

/**
 * What can be dropped from a listing's title alone, before its page is read: paper conferences,
 * non-tech events, and small formats outside Thailand. A large event abroad is only judged
 * once its page is read (its size is not in a listing's title).
 */
export function dropOnSight(e: Judged) {
  const v = judge(e);
  if (v.keep) return null;
  if (!localRegion(e.region) && !SMALL.test(e.title) && v.reason?.startsWith('Outside'))
    return null;
  return v.reason;
}

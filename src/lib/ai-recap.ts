// "Write an event recap with AI" (Admin > Blog posts): the pure part, unit tested. What the model
// is told about a past event, and how its answer becomes a draft post. Loading from D1/R2 and the
// Workers AI calls are in ai-recap-run.ts.
//
// PDPA: the model never sees a registrant's name, email, phone or company. Attendees are described
// in aggregate only (counts by profile, sector, kind of job, how they heard of the event), and the
// free-text feedback and notes are cleaned of contact details and handed over as material for
// themes, never to be quoted or attributed. Speakers and partners are public (event page): named.
import { z } from 'zod';
import { PROFILE_TYPES } from './members';

/** Writes the post (Workers AI, needs Workers Paid). */
export const RECAP_MODEL = '@cf/deepseek-ai/deepseek-v4.1-flash-1017';
/** Used when the main model fails or isn't available (e.g. on the Workers Free plan). */
export const RECAP_FALLBACK_MODEL = '@cf/openai/gpt-oss-120b';
/** Speech to text, run on pieces of a recording cut by the admin's browser. */
export const TRANSCRIBE_MODEL = '@cf/openai/whisper-large-v3-turbo';
/** The optional cover illustration. */
export const ILLUSTRATION_MODEL = '@cf/black-forest-labs/flux-1-schnell';

/** Length caps (characters) so everything fits the fallback model's 128k-token context. */
export const MAX_TRANSCRIPT_CHARS = 150_000;
export const MAX_DOCUMENT_CHARS = 40_000;
export const MAX_DOCUMENTS_CHARS = 100_000;
const MAX_FREE_TEXTS = 40;
const MAX_FREE_TEXT_CHARS = 300;

/** The form on /admin/posts/ai-recap (sent as JSON). */
export const RecapRequestSchema = z.object({
  eventId: z.coerce.number().int().positive(),
  instructions: z.string().trim().max(4000).default(''),
  transcript: z
    .string()
    .max(MAX_TRANSCRIPT_CHARS + 10_000)
    .default(''),
  language: z.enum(['en', 'fr']).default('en'),
  slidePictures: z.boolean().default(true),
  illustration: z.boolean().default(false),
});
export type RecapRequest = z.infer<typeof RecapRequestSchema>;

/** One piece of a recording (about a minute of 16 kHz mono WAV, base64), from the browser. */
export const TranscribeSchema = z.object({
  audio: z
    .string()
    .min(100)
    .max(8 * 1024 * 1024)
    .regex(/^[A-Za-z0-9+/=]+$/, 'Not base64 audio.'),
  language: z.enum(['', 'en', 'fr', 'th']).default(''),
  /** The end of the text so far, so names and words stay consistent across pieces. */
  prompt: z.string().max(1000).default(''),
});

/** Where the browser puts a slide page picture once it has rendered and uploaded it. */
export const SlideImagesSchema = z.object({
  postId: z.coerce.number().int().positive(),
  images: z
    .array(
      z.object({
        marker: z.string().max(100),
        url: z
          .string()
          .max(500)
          .regex(/^\/media\//),
        alt: z.string().max(300).default(''),
      }),
    )
    .max(20),
});

// ---------- the audience, in aggregate ----------

export interface AttendeeRow {
  status: string;
  guests: number;
  role: string | null;
  howHeard: string | null;
  walkIn: boolean;
  /** From their membership, when they are a member. */
  profileType: string | null;
  interests: string[] | null;
}

/** Kinds of job, from the free-text job title (first match wins). */
const JOB_KINDS: [string, RegExp][] = [
  ['Founders and CEOs', /\b(founder|co-?founder|ceo|chief executive|owner|entrepreneur)\b/i],
  [
    'Other C-level and directors',
    /\b(c[tfmo]o|chief|director|managing partner|head of|vp|vice president|president|partner|general manager)\b/i,
  ],
  ['Investors', /\b(investor|investment|venture|vc|angel|fund)\b/i],
  [
    'Engineers and developers',
    /\b(engineer|developer|dev|cto|architect|data|scientist|programmer|software|it)\b/i,
  ],
  ['Product and design', /\b(product|designer|ux|ui)\b/i],
  ['Sales and business development', /\b(sales|business development|bd|account|commercial)\b/i],
  ['Marketing and communication', /\b(marketing|growth|communication|brand|content|pr)\b/i],
  [
    'Consultants and freelancers',
    /\b(consultant|consulting|advisor|adviser|freelance|freelancer)\b/i,
  ],
  ['Managers', /\b(manager|lead|officer|coordinator)\b/i],
  ['Students', /\b(student|intern|trainee)\b/i],
  [
    'Public sector and chambers',
    /\b(embassy|consul|chamber|government|ministry|attach[ée]|business france)\b/i,
  ],
];

export function jobKind(role: string | null | undefined): string | null {
  const r = (role ?? '').trim();
  if (!r) return null;
  return JOB_KINDS.find(([, re]) => re.test(r))?.[0] ?? 'Other roles';
}

const tally = (values: (string | null | undefined)[]) => {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
const line = (title: string, rows: [string, number][], max = 8) =>
  rows.length
    ? `${title}: ${rows
        .slice(0, max)
        .map(([k, n]) => `${k} ${n}`)
        .join(', ')}`
    : '';

/** The people who came (or registered, when nobody was checked in), counted, never named. */
export function audienceSummary(rows: AttendeeRow[], noCheckIn = false): string {
  const attended = noCheckIn ? [] : rows.filter((r) => r.status === 'attended');
  const counted = attended.length
    ? attended
    : rows.filter((r) => r.status === 'registered' || r.status === 'attended');
  if (!counted.length) return 'No attendance figures.';
  const people = counted.reduce((n, r) => n + 1 + Math.max(0, r.guests || 0), 0);
  const registered = rows.filter((r) => r.status !== 'cancelled' && r.status !== 'waitlist');
  const profiles = PROFILE_TYPES as Record<string, string>;
  const out = [
    attended.length
      ? `${people} people came (checked in at the door), out of ${registered.length} registrations.`
      : `${people} people registered.`,
    line('Kinds of job (from job titles)', tally(counted.map((r) => jobKind(r.role)))),
    line(
      'Members by profile',
      tally(counted.map((r) => (r.profileType ? (profiles[r.profileType] ?? null) : null))),
    ),
    line('Sectors of interest (members)', tally(counted.flatMap((r) => r.interests ?? []))),
    line(
      'How they heard of the event',
      tally(counted.map((r) => normaliseHowHeard(r.howHeard))),
      5,
    ),
    counted.some((r) => r.walkIn) ? `Walk-ins: ${counted.filter((r) => r.walkIn).length}.` : '',
  ];
  return out.filter(Boolean).join('\n');
}

function normaliseHowHeard(v: string | null) {
  const s = (v ?? '').trim().toLowerCase();
  if (!s) return null;
  if (/linkedin/.test(s)) return 'LinkedIn';
  if (/facebook|fb\b/.test(s)) return 'Facebook';
  if (/instagram/.test(s)) return 'Instagram';
  if (/whats ?app|line\b|group/.test(s)) return 'Messaging groups';
  if (/friend|colleague|word|someone|mouth/.test(s)) return 'Word of mouth';
  if (/newsletter|email|mail/.test(s)) return 'Our emails';
  if (/web|site|google|search/.test(s)) return 'Website or search';
  if (/member|french tech|ftbkk/.test(s)) return 'French Tech community';
  return 'Other';
}

/** Removes what could identify someone in a free text: emails, phone numbers, links, @handles. */
export function scrubPersonal(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '[link]')
    .replace(/(^|\s)@\w{2,}/g, '$1[handle]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone]');
}

/** Feedback comments or registrant notes, cleaned, shortened and capped. */
export function freeTexts(texts: (string | null | undefined)[]): string[] {
  return texts
    .map((t) => scrubPersonal((t ?? '').replace(/\s+/g, ' ').trim()))
    .filter((t) => t.length >= 3)
    .slice(0, MAX_FREE_TEXTS)
    .map((t) => (t.length > MAX_FREE_TEXT_CHARS ? `${t.slice(0, MAX_FREE_TEXT_CHARS)}…` : t));
}

// ---------- the prompt ----------

export interface RecapSource {
  event: {
    title: string;
    date: string;
    venue: string;
    online: boolean;
    summary: string;
    description: string;
    url: string;
  };
  speakers: { name: string; role: string; talk: string; bio: string; organisation: string }[];
  partners: { name: string; role: string }[];
  figures: string[];
  audience: string;
  ratings: { average: number; count: number } | null;
  feedback: string[];
  notes: string[];
  photos: { n: number; alt: string }[];
  /** Text of the slides (PDF), page by page ("### Page N" headings). */
  documents: { n: number; label: string; text: string; pdf: boolean }[];
  transcript: string;
  instructions: string;
  language: 'en' | 'fr';
  slidePictures: boolean;
}

export function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max)}\n[… cut here, too long]` : text;
}

export const SYSTEM_PROMPT = `You write blog posts for La French Tech Bangkok, the community of French and francophone tech founders, investors and professionals in Thailand. You turn what happened at one of its past events into a recap article for the website.

Style: warm, clear and concrete, written for busy professionals. Short paragraphs, informative "##" section headings, a bullet list of key takeaways. No hype, no invented facts: use only what the material says. When the material is thin, keep the post short rather than padding it.

Privacy (Thai PDPA), strict rules:
- Never name, describe or quote an individual attendee. Only the speakers, hosts and partners listed in the material may be named.
- Attendee figures are aggregates: use them as such ("about forty founders and investors").
- Feedback comments and attendee notes are background to sense the mood and the themes. Never quote them or attribute them.
- Never write an email address, phone number or personal link.

Quotes: only quote a speaker when the transcript says it word for word, and say who said it.`;

export function buildRecapPrompt(s: RecapSource): string {
  const lang = s.language === 'fr' ? 'French' : 'English';
  const parts: string[] = [];
  parts.push(`# The event
Title: ${s.event.title}
Date: ${s.event.date}
Where: ${s.event.online ? 'Online' : s.event.venue || 'Bangkok'}
Event page: ${s.event.url}
${s.event.summary ? `Summary: ${s.event.summary}\n` : ''}
## Description (written before the event)
${clip(s.event.description, 12_000) || '(none)'}`);
  if (s.speakers.length)
    parts.push(
      `# Speakers (may be named)\n${s.speakers
        .map(
          (p) =>
            `- ${p.name}${p.role ? ` (${p.role})` : ''}${p.organisation ? `, ${p.organisation}` : ''}${p.talk ? `: talk "${p.talk}"` : ''}${p.bio ? `\n  Bio: ${p.bio.slice(0, 600)}` : ''}`,
        )
        .join('\n')}`,
    );
  if (s.partners.length)
    parts.push(
      `# Hosts, sponsors and partners (may be named)\n${s.partners.map((p) => `- ${p.name} (${p.role})`).join('\n')}`,
    );
  parts.push(`# Who came (aggregate only)
${s.audience}${s.figures.length ? `\nKey figures shown on the event page: ${s.figures.join(' · ')}` : ''}${
    s.ratings
      ? `\nFeedback: average ${s.ratings.average.toFixed(1)}/5 from ${s.ratings.count} ratings.`
      : ''
  }`);
  if (s.notes.length)
    parts.push(
      `# What attendees said they were looking for when registering (themes only, never quote)\n${s.notes.map((t) => `- ${t}`).join('\n')}`,
    );
  if (s.feedback.length)
    parts.push(
      `# Feedback comments after the event (themes only, never quote)\n${s.feedback.map((t) => `- ${t}`).join('\n')}`,
    );
  if (s.documents.length) {
    let budget = MAX_DOCUMENTS_CHARS;
    parts.push(
      `# Documents shared after the event\n${s.documents
        .map((d) => {
          const text = clip(d.text, Math.min(MAX_DOCUMENT_CHARS, Math.max(budget, 2000)));
          budget -= text.length;
          return `## Document ${d.n}: ${d.label}${d.pdf ? ' (PDF, pages marked "### Page N")' : ''}\n${text || '(no text could be read)'}`;
        })
        .join('\n\n')}`,
    );
  }
  if (s.transcript.trim())
    parts.push(`# Transcript of the recording\n${clip(s.transcript.trim(), MAX_TRANSCRIPT_CHARS)}`);
  if (s.photos.length)
    parts.push(
      `# Event photos you can place in the post\n${s.photos
        .map((p) => `- Photo ${p.n}: ${p.alt || '(no description)'}`)
        .join('\n')}`,
    );
  const pdfs = s.documents.filter((d) => d.pdf);
  parts.push(`# What the team wants
${s.instructions || '(no particular instructions: a balanced recap)'}

# Your task
Write the recap article in ${lang}, about 600 to 1,100 words, Markdown. Open with what the event was and why it mattered, then the key insights shared (the most useful part), a "Key takeaways" bullet list, and a short closing inviting readers to the next events and to join the community.
Visuals: put each one on its own line, between paragraphs.
${s.photos.length ? `- Up to 3 event photos with {{photo: N}} (N = photo number), where they fit best; prefer photos with a description.\n` : ''}${
    s.slidePictures && pdfs.length
      ? `- Up to 3 slide pages that show a key chart, figure or framework, with {{slide: D, page P}} (D = document number, P = page number) followed on the next line by an italic caption.\n`
      : ''
  }- No other images and no raw links to images.

Answer in exactly this format, with nothing before it:
TITLE: <title, at most 90 characters, no quotes>
EXCERPT: <one or two sentences for the blog list>
SEO_DESCRIPTION: <at most 155 characters>
COVER_PROMPT: <an English prompt for an abstract editorial illustration of the event's theme: no people, no faces, no text, no logos>
---
<the article body in Markdown, without the title>`);
  return parts.join('\n\n');
}

// ---------- the answer ----------

export interface RecapDraft {
  title: string;
  excerpt: string;
  seoDescription: string;
  coverPrompt: string;
  bodyMd: string;
}

/** Splits the model's answer (header lines, ---, body); tolerant of small format slips. */
export function parseRecapAnswer(answer: string, fallbackTitle: string): RecapDraft {
  // Reasoning models may leave their thinking in <think> tags.
  const text = answer.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const sep = text.search(/^-{3,}\s*$/m);
  const head = sep >= 0 ? text.slice(0, sep) : '';
  let body = sep >= 0 ? text.slice(sep).replace(/^-{3,}\s*\n?/, '') : text;
  const field = (name: string) =>
    (head.match(new RegExp(`^\\**${name}\\**\\s*:\\s*(.+)$`, 'mi'))?.[1] ?? '')
      .replace(/^["“]|["”]$/g, '')
      .trim();
  // A leading "# Title" repeats the title: the post page shows it already.
  body = body.replace(/^\s*#\s+[^\n]+\n+/, '').trim();
  const title = field('TITLE') || `Recap: ${fallbackTitle}`;
  return {
    title: title.slice(0, 200),
    excerpt: scrubPersonal(field('EXCERPT')).slice(0, 1000),
    seoDescription: scrubPersonal(field('SEO_DESCRIPTION')).slice(0, 300),
    coverPrompt: field('COVER_PROMPT').slice(0, 1000),
    bodyMd: scrubPersonal(body),
  };
}

export interface SlideRequest {
  marker: string;
  /** 1-based, as in the prompt. */
  document: number;
  page: number;
}

/**
 * Puts the photos in (Markdown images) and lists the slide pages the browser must render; markers
 * pointing at nothing are dropped.
 */
export function placeVisuals(
  body: string,
  photos: { n: number; url: string; alt: string }[],
  pdfs: { n: number; pages?: number }[],
): { bodyMd: string; slides: SlideRequest[] } {
  const slides: SlideRequest[] = [];
  let out = body.replace(/\{\{\s*photo\s*:\s*(\d+)\s*\}\}/gi, (_m, n: string) => {
    const p = photos.find((x) => x.n === Number(n));
    return p ? `![${p.alt.replace(/[[\]]/g, '')}](${p.url})` : '';
  });
  out = out.replace(
    /\{\{\s*slide\s*:\s*(\d+)\s*,?\s*(?:page|p\.?)?\s*(\d+)\s*\}\}/gi,
    (m, d: string, p: string) => {
      const doc = pdfs.find((x) => x.n === Number(d));
      const page = Number(p);
      if (!doc || page < 1 || (doc.pages && page > doc.pages) || slides.length >= 3) return '';
      const marker = `{{slide-picture: ${d}-${p}}}`;
      if (!slides.some((s) => s.marker === marker))
        slides.push({ marker, document: Number(d), page });
      return marker;
    },
  );
  return { bodyMd: out.replace(/\n{3,}/g, '\n\n').trim(), slides };
}

/** Replaces the slide markers with the uploaded pictures; leftover markers disappear. */
export function fillSlideMarkers(
  body: string,
  images: { marker: string; url: string; alt: string }[],
): string {
  let out = body;
  for (const img of images)
    out = out.split(img.marker).join(`![${img.alt.replace(/[[\]]/g, '')}](${img.url})`);
  return out
    .replace(/\{\{slide-picture: [^}]*\}\}\n?(\*[^*\n]+\*\n?)?/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The text of a chat model's answer (OpenAI-style choices, or the older `response`). */
export function answerText(res: unknown): string {
  const r = res as {
    choices?: { message?: { content?: string | null } }[];
    response?: string;
    output?: { content?: { text?: string }[] }[];
  };
  return (
    r?.choices?.[0]?.message?.content ??
    r?.response ??
    r?.output
      ?.flatMap((o) => o.content ?? [])
      .map((c) => c.text ?? '')
      .join('') ??
    ''
  );
}

// "Write an event recap with AI": gathers a past event's material from D1 and R2, asks Workers AI
// for the article and saves it as a draft post. The prompt and the PDPA rules are in ai-recap.ts.
// Only waiting on Workers AI takes time: the Worker's own CPU work stays small (Free plan).
import { env } from 'cloudflare:workers';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import {
  eventFeedback,
  eventSpeakers,
  eventSponsors,
  events,
  members,
  people,
  posts,
  registrations,
  type Event,
} from '../db/schema';
import {
  ILLUSTRATION_MODEL,
  RECAP_FALLBACK_MODEL,
  RECAP_MODEL,
  SYSTEM_PROMPT,
  TRANSCRIBE_MODEL,
  answerText,
  audienceSummary,
  buildRecapPrompt,
  freeTexts,
  parseRecapAnswer,
  placeVisuals,
  type RecapRequest,
  type RecapSource,
  type SlideRequest,
} from './ai-recap';
import { recapFiguresFor } from './recap-stats';
import { formatDate, mediaUrl, slugify } from './format';
import { uniqueContentSlug } from './admin';
import { siteUrl } from './site';
import { audit } from './orgs';
import { randomToken } from './tokens';

type Ai = { run: (model: string, input: unknown) => Promise<unknown> } & Pick<
  Env['AI'],
  'toMarkdown'
>;
const ai = () => env.AI as unknown as Ai;

/** Past published events, newest first, for the picker. */
export async function pastEvents() {
  return getDb()
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      recap: events.recap,
    })
    .from(events)
    .where(and(eq(events.status, 'published'), sql`${events.startsAt} < unixepoch()`))
    .orderBy(sql`${events.startsAt} desc`)
    .limit(100);
}

/** The text of the event's PDF slides (Workers AI Markdown conversion; PDFs cost nothing). */
async function readDocuments(event: Event) {
  const slides = event.recap?.slides ?? [];
  const docs: RecapSource['documents'] = [];
  const pdfs: { n: number; key: string; pages?: number }[] = [];
  for (const [i, s] of slides.entries()) {
    const n = i + 1;
    if (!s.key || !/\.pdf$/i.test(s.key)) {
      docs.push({ n, label: `${s.label} (link: ${s.url ?? ''}, not read)`, text: '', pdf: false });
      continue;
    }
    const obj = await env.MEDIA.get(s.key);
    if (!obj) continue;
    try {
      const res = await ai().toMarkdown({
        name: s.key.split('/').pop() ?? 'slides.pdf',
        blob: new Blob([await obj.arrayBuffer()], { type: 'application/pdf' }),
      });
      const text = 'data' in res ? res.data : '';
      const pages = [...text.matchAll(/^### Page (\d+)/gm)].length || undefined;
      docs.push({ n, label: s.label, text, pdf: true });
      pdfs.push({ n, key: s.key, pages });
    } catch (e) {
      console.warn('[ai-recap] toMarkdown failed', s.key, e);
      docs.push({ n, label: s.label, text: '', pdf: false });
    }
  }
  return { docs, pdfs };
}

/** Everything the model may know about the event (see ai-recap.ts for what is left out). */
export async function loadRecapSource(event: Event, req: RecapRequest) {
  const db = getDb();
  const [attendees, ratings, speakers, partners, figures] = await Promise.all([
    db
      .select({
        status: registrations.status,
        guests: registrations.guests,
        role: registrations.role,
        howHeard: registrations.howHeard,
        walkIn: registrations.walkIn,
        note: registrations.note,
        profileType: members.profileType,
        interests: members.interests,
      })
      .from(registrations)
      .leftJoin(
        members,
        and(eq(members.email, sql`lower(${registrations.email})`), eq(members.status, 'active')),
      )
      .where(eq(registrations.eventId, event.id)),
    db
      .select({ rating: eventFeedback.rating, comment: eventFeedback.comment })
      .from(eventFeedback)
      .where(eq(eventFeedback.eventId, event.id)),
    db
      .select({
        name: people.name,
        title: people.title,
        organisation: people.organisationName,
        role: eventSpeakers.role,
        talk: eventSpeakers.talkTitle,
        bio: eventSpeakers.bio,
      })
      .from(eventSpeakers)
      .innerJoin(people, eq(people.id, eventSpeakers.personId))
      .where(eq(eventSpeakers.eventId, event.id))
      .orderBy(asc(eventSpeakers.sortOrder)),
    db
      .select({ name: eventSponsors.name, role: eventSponsors.role })
      .from(eventSponsors)
      .where(eq(eventSponsors.eventId, event.id))
      .orderBy(asc(eventSponsors.sortOrder)),
    recapFiguresFor(event.id),
  ]);
  const { docs, pdfs } = await readDocuments(event);
  const rated = ratings.map((r) => r.rating).filter((r) => r >= 1 && r <= 5);
  const photos = (event.recap?.photos ?? []).map((p, i) => ({
    n: i + 1,
    alt: p.alt ?? '',
    url: mediaUrl(p.key) ?? '',
    key: p.key,
  }));
  const source: RecapSource = {
    event: {
      title: event.title,
      date: formatDate(event.startsAt, { weekday: 'long' }),
      venue: [event.venue, event.address].filter(Boolean).join(', '),
      online: event.online,
      summary: event.summary ?? '',
      description: event.bodyMd,
      url: siteUrl(`/events/${event.slug}`),
    },
    speakers: speakers.map((s) => ({
      name: s.name,
      role: [s.role && s.role !== 'speaker' ? s.role : '', s.title ?? '']
        .filter(Boolean)
        .join(', '),
      organisation: s.organisation ?? '',
      talk: s.talk ?? '',
      bio: s.bio ?? '',
    })),
    partners,
    figures: figures.map((f) => `${f.value} ${f.label}`),
    audience: audienceSummary(attendees, event.noCheckIn),
    ratings: rated.length
      ? { average: rated.reduce((a, b) => a + b, 0) / rated.length, count: rated.length }
      : null,
    feedback: freeTexts(ratings.map((r) => r.comment)),
    notes: freeTexts(attendees.map((a) => a.note)),
    photos: photos.map(({ n, alt }) => ({ n, alt })),
    documents: docs,
    transcript: req.transcript,
    instructions: req.instructions,
    language: req.language,
    slidePictures: req.slidePictures,
  };
  return { source, photos, pdfs };
}

/** Asks the main model, then the fallback one if it fails. */
async function writeWithAi(prompt: string) {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: prompt },
  ];
  const attempts = [
    {
      model: RECAP_MODEL,
      input: { messages, max_completion_tokens: 8000, reasoning_effort: 'low' },
    },
    {
      model: RECAP_FALLBACK_MODEL,
      input: { messages, max_completion_tokens: 8000, reasoning_effort: 'medium' },
    },
  ];
  let lastError: unknown;
  for (const a of attempts) {
    try {
      const text = answerText(await ai().run(a.model, a.input));
      if (text.trim().length > 200) return { text, model: a.model };
      lastError = new Error(`Empty answer from ${a.model}`);
    } catch (e) {
      console.warn('[ai-recap] model failed', a.model, e);
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('The AI did not answer.');
}

/** An abstract cover picture (no people), stored in R2. Null when it fails. */
async function illustrate(prompt: string, title: string) {
  try {
    const res = (await ai().run(ILLUSTRATION_MODEL, {
      prompt: `${prompt || `Abstract editorial illustration about: ${title}`}. Flat modern editorial illustration, deep blue and red accents on white, no people, no faces, no text, no letters, no logos.`,
      steps: 6,
    })) as { image?: string };
    if (!res.image) return null;
    const bytes = Uint8Array.from(atob(res.image), (c) => c.charCodeAt(0));
    const key = `posts/ai-cover-${slugify(title).slice(0, 40)}-${randomToken(6)}.jpg`;
    await env.MEDIA.put(key, bytes, {
      httpMetadata: { contentType: 'image/jpeg' },
      customMetadata: { name: encodeURIComponent(`AI illustration – ${title}`.slice(0, 200)) },
    });
    return key;
  } catch (e) {
    console.warn('[ai-recap] illustration failed', e);
    return null;
  }
}

export interface RecapResult {
  postId: number;
  model: string;
  /** Slide pages for the browser to render, upload and put in place of their marker. */
  slides: (SlideRequest & { url: string })[];
}

/** The whole job: read, write, save as a draft. `step` reports progress to the admin's screen. */
export async function writeRecapPost(
  event: Event,
  req: RecapRequest,
  actor: string,
  step: (text: string) => void,
): Promise<RecapResult> {
  step('Reading the event, its figures and its documents…');
  const { source, photos, pdfs } = await loadRecapSource(event, req);
  step(
    `Writing the article (${source.documents.filter((d) => d.pdf).length} PDF, ${
      source.transcript ? 'a transcript, ' : ''
    }${photos.length} photos)… this takes one to two minutes.`,
  );
  const { text, model } = await writeWithAi(buildRecapPrompt(source));
  const draft = parseRecapAnswer(text, event.title);
  const placed = placeVisuals(draft.bodyMd, photos, pdfs);
  let coverKey = photos[0]?.key ?? event.coverKey ?? null;
  if (req.illustration) {
    step('Drawing the cover illustration…');
    coverKey = (await illustrate(draft.coverPrompt, draft.title)) ?? coverKey;
  }
  step('Saving the draft…');
  const db = getDb();
  const slug = await uniqueContentSlug(posts, slugify(draft.title).slice(0, 80));
  const [post] = await db
    .insert(posts)
    .values({
      slug,
      title: draft.title,
      excerpt: draft.excerpt || null,
      bodyMd: placed.bodyMd,
      coverKey,
      status: 'draft',
      seoDescription: draft.seoDescription || null,
    })
    .returning({ id: posts.id });
  // The event's Recap section links to its write-up: this draft, unless one is chosen already.
  if (!event.recap?.postId) {
    const recap = event.recap ?? { photos: [], slides: [] };
    await db
      .update(events)
      .set({ recap: { ...recap, postId: post.id } })
      .where(eq(events.id, event.id));
  }
  await audit(actor, 'ai-recap', 'post', post.id, null, {
    title: draft.title,
    eventId: event.id,
    model,
  });
  return {
    postId: post.id,
    model,
    slides: placed.slides.map((s) => ({
      ...s,
      url: mediaUrl(pdfs.find((p) => p.n === s.document)?.key) ?? '',
    })),
  };
}

/** One piece of a recording to text. */
export async function transcribe(audio: string, language: string, prompt: string) {
  const res = (await ai().run(TRANSCRIBE_MODEL, {
    audio,
    task: 'transcribe',
    vad_filter: true,
    ...(language ? { language } : {}),
    ...(prompt ? { initial_prompt: prompt } : {}),
  })) as { text?: string };
  return (res.text ?? '').trim();
}

export async function eventById(id: number) {
  const [e] = await getDb().select().from(events).where(eq(events.id, id)).limit(1);
  return e ?? null;
}

/** Puts the slide pictures in the draft. */
export async function setPostBody(postId: number, fill: (body: string) => string) {
  const db = getDb();
  const [p] = await db.select({ bodyMd: posts.bodyMd }).from(posts).where(eq(posts.id, postId));
  if (!p) return false;
  await db
    .update(posts)
    .set({ bodyMd: fill(p.bodyMd) })
    .where(eq(posts.id, postId));
  return true;
}

/**
 * What the board's phone app (mobile/) shows and changes, as plain JSON for /api/app/*. Each
 * loader reuses the admin's own logic (dashboard, moderation, members, check-in, newsletters), so
 * the app and the web admin always agree. Dates go out as ISO strings (JSON.stringify).
 */
import { and, asc, count, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';
import { getDb } from '../db';
import {
  communityEmails,
  events,
  members,
  newsletters,
  posts,
  registrations,
  submissions,
  type AgendaEvent,
  type Submission,
} from '../db/schema';
import { folderLabel, notesFor, topicLabel } from './messages';
import { eventById, publishedList, reviewList } from './agenda-admin';
import { agendaDate, regionLabel } from './agenda';
import {
  adminFirstName,
  daysUntil,
  greeting,
  loadActivity,
  loadWaitingCounts,
  loadWeek,
  waitingItems,
} from './dashboard';
import { registrationCount } from './registrations';
import { reviewItems } from './moderation';
import { PROFILE_TYPES, type ProfileType } from './members';
import { normalizeCode, ticketCode } from './ticket';
import { campaignsFigures, emailTotals, sendFigures, type EmailTotals } from './email-metrics';
import { campaignOf } from './newsletters';
import { siteUrl } from './site';
import { mediaUrl } from './format';
import { expandDownloads, withoutCardTags } from './markdown';
import { audit } from './orgs';
import { DAY_MS } from './lifecycle';

/** A picture or file on the site as a full address: the phone has no site to resolve "/media/…". */
const absoluteMedia = (key: string | null | undefined) => {
  const u = mediaUrl(key);
  return u ? siteUrl(u) : null;
};

/** Which app screen a "Waiting for you" line opens (the web page when the app has none). */
const WAITING_SCREENS: Record<string, string> = {
  '/admin/ecosystem': 'listings',
  '/admin/members': 'members',
  '/admin/posts': 'posts',
  '/admin/submissions': 'messages',
  '/admin/tech-agenda': 'agenda',
};

/** Home: greeting, what is waiting, the last 7 days, the next events and the latest activity. */
export async function appHome(email: string, now = new Date()) {
  const db = getDb();
  const [name, counts, week, upcoming, activity] = await Promise.all([
    adminFirstName(email),
    loadWaitingCounts(now),
    loadWeek(now),
    db
      .select({
        id: events.id,
        title: events.title,
        startsAt: events.startsAt,
        venue: events.venue,
        online: events.online,
        capacity: events.capacity,
        noCheckIn: events.noCheckIn,
        noRegistration: events.noRegistration,
        registered: registrationCount(['registered', 'attended']),
        attended: registrationCount(['attended']),
        waitlist: registrationCount(['waitlist']),
      })
      .from(events)
      .where(
        and(eq(events.status, 'published'), gte(events.startsAt, new Date(now.getTime() - DAY_MS))),
      )
      .orderBy(asc(events.startsAt))
      .limit(3),
    loadActivity(8),
  ]);
  return {
    greeting: name ? `${greeting(now)}, ${name}` : greeting(now),
    waiting: waitingItems(counts).map((w) => ({
      count: w.count,
      label: w.label,
      note: w.note ?? null,
      alert: !!w.noteAlert,
      screen: WAITING_SCREENS[w.href.split('?')[0]!] ?? null,
      url: siteUrl(w.href),
    })),
    week: {
      registrations: week.registrations,
      members: week.members,
    },
    events: upcoming.map((e) => ({ ...e, when: daysUntil(e.startsAt, now) })),
    activity: activity.map((a) => ({ at: a.at, kind: a.kind, text: a.text })),
  };
}

// ---------- members ----------

export async function appMembers(tab: 'review' | 'recent', now = new Date()) {
  const db = getDb();
  const rows = await db
    .select()
    .from(members)
    .where(
      tab === 'review'
        ? and(eq(members.status, 'active'), isNull(members.reviewedAt))
        : and(
            inArray(members.status, ['active', 'suspended']),
            gte(members.confirmedAt, new Date(now.getTime() - 30 * DAY_MS)),
          ),
    )
    .orderBy(desc(members.confirmedAt))
    .limit(200);
  return rows.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    company: m.company,
    jobTitle: m.jobTitle,
    linkedin: m.linkedin,
    profile: PROFILE_TYPES[m.profileType as ProfileType] ?? m.profileType,
    interests: m.interests,
    howHeard: m.howHeard,
    status: m.status,
    joinedAt: m.confirmedAt ?? m.createdAt,
    reviewedBy: m.reviewedBy,
    notes: m.notes,
  }));
}

// ---------- ecosystem listings ----------

const KIND_LABELS = {
  listing: 'New listing',
  change: 'Listing change',
  claim: 'Claim',
  membership: 'Company membership',
} as const;

export async function appListings() {
  return (await reviewItems()).map((it) => ({
    kind: it.kind,
    kindLabel: KIND_LABELS[it.kind],
    id: it.id,
    title: it.title,
    at: it.at,
    org: {
      id: it.org.id,
      name: it.org.name,
      website: it.org.website,
      logo: absoluteMedia(it.org.logoKey),
    },
    details: it.details.map(([label, value]) => ({ label, value })),
    diff: (it.diff ?? []).map(([field, before, after]) => ({ field, before, after })),
    url: siteUrl(`/admin/ecosystem/${it.org.id}`),
  }));
}

// ---------- events and check-in ----------

const eventColumns = {
  id: events.id,
  title: events.title,
  slug: events.slug,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  venue: events.venue,
  online: events.online,
  status: events.status,
  capacity: events.capacity,
  noCheckIn: events.noCheckIn,
  noRegistration: events.noRegistration,
  registered: registrationCount(['registered', 'attended']),
  attended: registrationCount(['attended']),
  waitlist: registrationCount(['waitlist']),
};

/** Coming up (drafts too, soonest first) and the last few past events. */
export async function appEvents(now = new Date()) {
  const db = getDb();
  const since = new Date(now.getTime() - DAY_MS);
  const [upcoming, past] = await Promise.all([
    db
      .select(eventColumns)
      .from(events)
      .where(and(gte(events.startsAt, since), inArray(events.status, ['published', 'draft'])))
      .orderBy(asc(events.startsAt))
      .limit(20),
    db
      .select(eventColumns)
      .from(events)
      .where(and(lt(events.startsAt, since), eq(events.status, 'published')))
      .orderBy(desc(events.startsAt))
      .limit(6),
  ]);
  return { upcoming, past };
}

/** One event and its people, with each ticket code so the app can scan the QR at the door. */
export async function appEvent(id: number) {
  const db = getDb();
  const [event] = await db.select(eventColumns).from(events).where(eq(events.id, id));
  if (!event) return null;
  const rows = await db
    .select({
      id: registrations.id,
      name: registrations.name,
      email: registrations.email,
      company: registrations.company,
      phone: registrations.phone,
      status: registrations.status,
      guests: registrations.guests,
      note: registrations.note,
      walkIn: registrations.walkIn,
      checkedInAt: registrations.checkedInAt,
      token: registrations.token,
    })
    .from(registrations)
    .where(
      and(
        eq(registrations.eventId, id),
        inArray(registrations.status, ['registered', 'attended', 'waitlist']),
      ),
    )
    .orderBy(asc(registrations.name));
  const people = await Promise.all(
    rows.map(async ({ token, ...r }) => ({ ...r, code: normalizeCode(await ticketCode(token)) })),
  );
  return {
    event: { ...event, url: siteUrl(`/events/${event.slug}`) },
    people,
    webCheckIn: siteUrl(`/admin/events/${id}/checkin`),
  };
}

// ---------- blog posts ----------

export async function appPosts() {
  const rows = await getDb()
    .select({
      id: posts.id,
      title: posts.title,
      slug: posts.slug,
      excerpt: posts.excerpt,
      status: posts.status,
      publishedAt: posts.publishedAt,
      updatedAt: posts.updatedAt,
      coverKey: posts.coverKey,
      authors: posts.authors,
    })
    .from(posts)
    .orderBy(desc(posts.updatedAt))
    .limit(40);
  return rows.map(({ coverKey, ...p }) => ({
    ...p,
    authors: p.authors.map((a) => a.name),
    cover: absoluteMedia(coverKey),
    url: siteUrl(`/blog/${p.slug}`),
  }));
}

export async function appPost(id: number) {
  const [p] = await getDb().select().from(posts).where(eq(posts.id, id));
  if (!p) return null;
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    excerpt: p.excerpt,
    bodyMd: p.bodyMd,
    status: p.status,
    publishedAt: p.publishedAt,
    updatedAt: p.updatedAt,
    authors: p.authors.map((a) => a.name),
    cover: absoluteMedia(p.coverKey),
    html: await postPreviewHtml(p.bodyMd, p.attachments),
    url: siteUrl(`/blog/${p.slug}`),
    editUrl: siteUrl(`/admin/posts/${p.id}`),
  };
}

/**
 * The post's text as the blog shows it (Markdown to safe HTML, {{download:}} links expanded), with
 * every site link and picture made absolute, for the app's preview. Event cards and buttons
 * ({{event:}}, {{button:}}) are left out: the web page shows them.
 */
export async function postPreviewHtml(
  md: string,
  attachments: { name: string; key: string; size?: number }[],
) {
  const { renderMarkdown } = await import('./markdown-render');
  const html = renderMarkdown(withoutCardTags(expandDownloads(md, attachments, mediaUrl)));
  return html.replace(/(src|href)="\/(?!\/)/g, (_all, attr: string) => `${attr}="${siteUrl('/')}`);
}

/**
 * Publishes a post now (a scheduled date in the future becomes now too), or takes it back to
 * draft. Same audit entry as saving it in the web admin.
 */
export async function setPostStatus(id: number, publish: boolean, actor: string, now = new Date()) {
  const db = getDb();
  const [p] = await db.select().from(posts).where(eq(posts.id, id));
  if (!p) return null;
  const publishedAt = publish
    ? p.publishedAt && p.publishedAt <= now
      ? p.publishedAt
      : now
    : p.publishedAt;
  const status = publish ? 'published' : 'draft';
  await db.update(posts).set({ status, publishedAt, updatedAt: now }).where(eq(posts.id, id));
  await audit(actor, 'update', 'post', id, { status: p.status }, { title: p.title, status });
  return { id, status, publishedAt };
}

// ---------- emails sent ----------

const rates = (t: EmailTotals | null | undefined) =>
  t && t.sent
    ? {
        sent: t.sent,
        delivered: t.delivered,
        opened: t.opened,
        clicked: t.clicked,
        bounced: t.bounced,
        complained: t.complained,
      }
    : null;

/** Newsletters and community emails sent lately with their figures, and the last 30 days. */
export async function appEmails(now = new Date()) {
  const db = getDb();
  const [sentNewsletters, scheduled, community, month] = await Promise.all([
    db
      .select({
        id: newsletters.id,
        subject: newsletters.subject,
        status: newsletters.status,
        sentAt: newsletters.sentAt,
        recipients: newsletters.recipients,
        sentCount: newsletters.sentCount,
      })
      .from(newsletters)
      .where(inArray(newsletters.status, ['sent', 'sending', 'failed']))
      .orderBy(desc(newsletters.sentAt), desc(newsletters.id))
      .limit(10),
    db
      .select({
        id: newsletters.id,
        subject: newsletters.subject,
        scheduledAt: newsletters.scheduledAt,
      })
      .from(newsletters)
      .where(eq(newsletters.status, 'scheduled'))
      .orderBy(asc(newsletters.scheduledAt))
      .limit(5),
    db
      .select({
        id: communityEmails.id,
        subject: communityEmails.subject,
        audience: communityEmails.audience,
        recipients: communityEmails.recipients,
        sentBy: communityEmails.sentBy,
        at: communityEmails.createdAt,
      })
      .from(communityEmails)
      .orderBy(desc(communityEmails.createdAt))
      .limit(10),
    emailTotals({ from: new Date(now.getTime() - 30 * DAY_MS), to: now }).catch(() => null),
  ]);
  const [nlFigures, communityFigures] = await Promise.all([
    campaignsFigures(sentNewsletters.map((n) => campaignOf(n.id))),
    sendFigures(community.map((c) => ({ subject: c.subject, at: c.at }))),
  ]);
  return {
    last30Days: rates(month),
    scheduled: scheduled.map((n) => ({ ...n, url: siteUrl(`/admin/newsletters/${n.id}`) })),
    newsletters: sentNewsletters.map((n) => ({
      ...n,
      figures: rates(nlFigures.get(campaignOf(n.id))),
      url: siteUrl(`/admin/newsletters/${n.id}`),
    })),
    community: community.map((c, i) => ({ ...c, figures: rates(communityFigures[i]) })),
  };
}

// ---------- messages received (contact form) ----------

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** The folders the app shows: what still needs an answer, and what was dealt with. */
export const APP_MESSAGE_FOLDERS = ['new', 'answered', 'handled'] as const;
export type AppMessageFolder = (typeof APP_MESSAGE_FOLDERS)[number];

function messageRow(s: Submission) {
  const p = s.payload;
  return {
    id: s.id,
    name: str(p.name) || 'Anonymous',
    email: str(p.email),
    company: str(p.company) || null,
    topic: topicLabel(p.topic) || s.type,
    preview: str(p.message).replace(/\s+/g, ' ').slice(0, 160),
    status: s.status,
    createdAt: s.createdAt,
  };
}

/** Messages > Inbox, Answered or Handled: newest first, with each folder's count. */
export async function appMessages(folder: AppMessageFolder) {
  const db = getDb();
  const [rows, counts] = await Promise.all([
    db
      .select()
      .from(submissions)
      .where(eq(submissions.status, folder))
      .orderBy(desc(submissions.createdAt))
      .limit(100),
    db
      .select({ status: submissions.status, n: count() })
      .from(submissions)
      .where(inArray(submissions.status, [...APP_MESSAGE_FOLDERS]))
      .groupBy(submissions.status),
  ]);
  return {
    folder,
    counts: Object.fromEntries(
      APP_MESSAGE_FOLDERS.map((f) => [f, counts.find((c) => c.status === f)?.n ?? 0]),
    ) as Record<AppMessageFolder, number>,
    messages: rows.map(messageRow),
  };
}

/** One message: the whole text, the other fields the form sent, and the team's notes on it. */
export async function appMessage(id: number) {
  const [s] = await getDb().select().from(submissions).where(eq(submissions.id, id)).limit(1);
  if (!s) return null;
  const notes = (await notesFor([id])).get(id) ?? [];
  const shown = new Set(['name', 'email', 'company', 'topic', 'message']);
  return {
    ...messageRow(s),
    message: str(s.payload.message),
    folderLabel: folderLabel(s.status),
    details: Object.entries(s.payload)
      .filter(
        ([k, v]) => !shown.has(k) && (typeof v === 'string' || typeof v === 'number') && v !== '',
      )
      .map(([k, v]) => ({ label: k.replace(/([a-z])([A-Z])/g, '$1 $2'), value: String(v) })),
    notes: notes.map((n) => ({
      id: n.id,
      kind: n.kind,
      body: n.body,
      author: n.author,
      at: n.createdAt,
    })),
    url: siteUrl(`/admin/submissions?folder=${s.status}`),
  };
}

// ---------- Tech agenda (third-party events) ----------

function agendaRow(e: AgendaEvent) {
  return {
    id: e.id,
    title: e.title,
    status: e.status,
    when: agendaDate(e),
    startsAt: e.startsAt,
    region: regionLabel(e.region),
    city: e.city,
    organiser: e.organiser,
    price: e.price,
    big: e.big,
    image: absoluteMedia(e.imageKey) ?? (e.imageUrl?.startsWith('https://') ? e.imageUrl : null),
    warnings: e.notes.length,
    maybeDuplicate: e.dupOf !== null,
  };
}

/** Tech agenda: what waits for a decision, then what is published and coming up. */
export async function appAgenda(now = new Date()) {
  const [review, upcoming] = await Promise.all([reviewList(), publishedList('upcoming', now)]);
  return {
    review: review.map(agendaRow),
    upcoming: upcoming.slice(0, 60).map(agendaRow),
    upcomingTotal: upcoming.length,
    url: siteUrl('/admin/tech-agenda'),
  };
}

/** One agenda event with what the team needs to decide. */
export async function appAgendaEvent(id: number) {
  const e = await eventById(id);
  if (!e) return null;
  const dup = e.dupOf ? await eventById(e.dupOf) : null;
  return {
    ...agendaRow(e),
    summary: e.summary,
    description: e.description,
    venue: e.venue,
    address: e.address,
    language: e.language,
    topics: e.topics,
    lineup: e.lineup,
    notes: e.notes,
    foundVia: e.foundVia,
    suggestedBy: e.suggestedBy,
    duplicateOf: dup ? { id: dup.id, title: dup.title, status: dup.status } : null,
    link: e.url,
    publicUrl: e.status === 'published' ? siteUrl(`/tech-agenda/${e.slug}`) : null,
    editUrl: siteUrl(`/admin/tech-agenda/${e.id}`),
  };
}

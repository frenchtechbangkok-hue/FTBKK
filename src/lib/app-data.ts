/**
 * What the board's phone app (mobile/) shows and changes, as plain JSON for /api/app/*. Each
 * loader reuses the admin's own logic (dashboard, moderation, members, check-in, newsletters), so
 * the app and the web admin always agree. Dates go out as ISO strings (JSON.stringify).
 */
import { and, asc, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';
import { getDb } from '../db';
import { communityEmails, events, members, newsletters, posts, registrations } from '../db/schema';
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
import { audit } from './orgs';
import { DAY_MS } from './lifecycle';

/** Which app screen a "Waiting for you" line opens (the web page when the app has none). */
const WAITING_SCREENS: Record<string, string> = {
  '/admin/ecosystem': 'listings',
  '/admin/members': 'members',
  '/admin/posts': 'posts',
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
      logo: mediaUrl(it.org.logoKey),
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
    cover: mediaUrl(coverKey),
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
    cover: mediaUrl(p.coverKey),
    url: siteUrl(`/blog/${p.slug}`),
    editUrl: siteUrl(`/admin/posts/${p.id}`),
  };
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

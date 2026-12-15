import { and, desc, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import { getDb } from '../db';
import {
  auditLog,
  events,
  members,
  newsletters,
  organisations,
  posts,
  registrations,
  socialPosts,
  submissions,
} from '../db/schema';
import { moderationQueue } from './cron-directory';
import {
  EMAIL_TEMPLATES,
  applyTemplate,
  loadTemplateText,
  type EmailText,
} from './email-templates';
import { DAY_MS, MODERATION_TARGET_DAYS, ageDays, daysUntil } from './lifecycle';
import { newMemberLine, newMembersSince } from './members';
import { siteUrl } from './orgs';
import { alertEmails } from './alerts';
import { sendEmail } from './email';
import { getSettings } from './settings';
import { failedSocialPosts } from './dashboard';
import { TZ, formatDate, formatEventDate, dateFormat } from './format';
import { bullet } from './email-outline';

/**
 * The weekly summary to the team (Settings > General > Admin notifications), every Monday at
 * 9:00 Bangkok, also on a quiet week: first what waits for the team (each item with a link to
 * where to act on it), then what happened in the last 7 days and what is coming up in the next 7.
 * It is the only email the team gets about listings, claims, owner changes and company membership
 * applications waiting in Ecosystem > To review. Settings > Weekly summary switches each part on or off;
 * Emails > Weekly summary edits the words around it.
 */

export const SUMMARY_KEY = 'admin.directory-digest';

/** The groups, in the order they show: the calls to action first. */
export const SUMMARY_GROUPS = {
  todo: 'To do',
  week: 'This week',
  next: 'Coming up',
} as const;
type Group = keyof typeof SUMMARY_GROUPS;

/** The parts of the summary, in the order they show. Every part is on until switched off. */
export const SUMMARY_PARTS = [
  {
    key: 'directory',
    group: 'todo',
    label: 'Ecosystem listings to validate',
    hint: 'Every new listing, claim, owner change and company membership application waiting in Ecosystem > To review, oldest first, with how long it has waited.',
  },
  {
    key: 'members-to-review',
    group: 'todo',
    label: 'Members to review',
    hint: 'How many are still in Members > To review.',
  },
  {
    key: 'unread-messages',
    group: 'todo',
    label: 'Messages to answer',
    hint: 'Messages still in New.',
  },
  {
    key: 'social-failed',
    group: 'todo',
    label: 'Failed social media posts',
    hint: 'Posts of the last 14 days that could not be published.',
  },
  {
    key: 'renewals',
    group: 'todo',
    label: 'Listing renewals due this month',
    hint: 'Including the unclaimed ones.',
  },
  {
    key: 'drafts',
    group: 'todo',
    label: 'Blog posts in draft',
    hint: 'Most recently edited first.',
  },
  {
    key: 'new-members',
    group: 'week',
    label: 'New members',
    hint: 'Who joined, with their job, what describes them and how they heard of us.',
  },
  {
    key: 'registrations',
    group: 'week',
    label: 'Event registrations',
    hint: 'New registrations of the week, per upcoming event.',
  },
  {
    key: 'events-held',
    group: 'week',
    label: 'Events held',
    hint: 'Events of the past 7 days, with how many came.',
  },
  {
    key: 'posts-published',
    group: 'week',
    label: 'Blog posts published',
    hint: 'Posts that went online this week.',
  },
  {
    key: 'newsletters-sent',
    group: 'week',
    label: 'Newsletters sent',
    hint: 'Newsletters sent this week, with how many people got them.',
  },
  {
    key: 'messages',
    group: 'week',
    label: 'Messages received',
    hint: 'Contact form messages of the week (not spam).',
  },
  {
    key: 'listings',
    group: 'week',
    label: 'Ecosystem listings',
    hint: 'Listings added or published this week.',
  },
  {
    key: 'upcoming-events',
    group: 'next',
    label: 'Events in the next 7 days',
    hint: 'Date, registered and waiting list.',
  },
  {
    key: 'scheduled',
    group: 'next',
    label: 'Scheduled newsletters and social media posts',
    hint: 'What goes out in the next 7 days.',
  },
  {
    key: 'member-renewals',
    group: 'next',
    label: 'Membership renewals',
    hint: 'Members whose yearly membership is due in the next 7 days.',
  },
] as const satisfies readonly { key: string; group: Group; label: string; hint: string }[];
export type SummaryPart = (typeof SUMMARY_PARTS)[number]['key'];
export const SUMMARY_PART_KEYS = SUMMARY_PARTS.map((p) => p.key) as [SummaryPart, ...SummaryPart[]];

/** The parts switched on: everything unless Settings > Weekly summary turned some off. */
export const partsOn = (off: readonly string[]) =>
  new Set(SUMMARY_PART_KEYS.filter((k) => !off.includes(k)));

/** "no new member", "1 new member", "3 new members". */
export function count(n: number, one: string, many = `${one}s`) {
  return n ? `${n} ${n === 1 ? one : many}` : `no ${one}`;
}

export const newMembersCount = (n: number) => count(n, 'new member');

/** A text saved before {summary} existed gets it at the end, so the parts always show. */
export function withSummary<T extends Pick<EmailText, 'body'>>(text: T | null): T | null {
  return text && !text.body.includes('{summary}')
    ? { ...text, body: `${text.body}\n\n{summary}` }
    : text;
}

export interface EventLine {
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  newThisWeek: number;
  registered: number;
  waitlist: number;
  attended: number;
  /** A "no check-in" event: nobody counted at the door. */
  noCheckIn?: boolean;
}

const when = (e: Pick<EventLine, 'startsAt' | 'endsAt'>) => formatEventDate(e.startsAt, e.endsAt);

export function registrationLine(e: EventLine) {
  return `${e.title} (${formatDate(e.startsAt, { year: undefined })}): ${e.newThisWeek} new, ${e.registered} registered in all.`;
}

export function upcomingLine(e: EventLine) {
  const parts = [`${e.registered} registered`];
  if (e.waitlist) parts.push(`${e.waitlist} on the waiting list`);
  return `${e.title}, ${when(e)}: ${parts.join(', ')}.`;
}

export function heldLine(e: EventLine) {
  if (e.noCheckIn)
    return `${e.title}, ${when(e)}: ${e.registered + e.attended} registered (no check-in).`;
  return `${e.title}, ${when(e)}: ${e.attended} came of ${e.registered + e.attended} registered.`;
}

export function draftLine(p: { title: string; updatedAt: Date }) {
  return `${p.title} (last edited ${formatDate(p.updatedAt)}).`;
}

export function listingLine(o: { name: string; status: string; createdAt: Date }, since: Date) {
  const isNew = o.createdAt >= since;
  if (o.status === 'published') return `${o.name}: ${isNew ? 'added and published' : 'published'}.`;
  return `${o.name}: ${isNew ? 'added, ' : ''}${o.status === 'pending' ? 'waiting for review' : o.status}.`;
}

export const isMonday = (now: Date) =>
  dateFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(now) === 'Mon';

const secs = (d: Date) => Math.floor(d.getTime() / 1000);

/** Every figure the summary can show, for the 7 days before `now` and the 7 days after. */
export async function weeklySummaryData(now: Date) {
  const db = getDb();
  const since = new Date(now.getTime() - 7 * DAY_MS);
  const until = new Date(now.getTime() + 7 * DAY_MS);
  const [
    joined,
    toReview,
    q,
    evs,
    drafts,
    published,
    touched,
    messages,
    unread,
    sent,
    nl,
    social,
    renewing,
    socialFailed,
  ] = await Promise.all([
    newMembersSince(since, now),
    db
      .select({ n: sql<number>`count(*)` })
      .from(members)
      .where(and(eq(members.status, 'active'), isNull(members.reviewedAt))),
    moderationQueue(),
    db
      .select()
      .from(events)
      .where(and(eq(events.status, 'published'), gte(events.startsAt, since)))
      .orderBy(events.startsAt),
    db
      .select({ title: posts.title, updatedAt: posts.updatedAt })
      .from(posts)
      .where(eq(posts.status, 'draft'))
      .orderBy(desc(posts.updatedAt)),
    db
      .select({ title: posts.title, publishedAt: posts.publishedAt })
      .from(posts)
      .where(
        and(
          eq(posts.status, 'published'),
          gte(posts.publishedAt, since),
          lt(posts.publishedAt, now),
        ),
      )
      .orderBy(posts.publishedAt),
    db
      .select({ id: auditLog.entityId })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entity, 'organisation'),
          inArray(auditLog.action, ['approve', 'create']),
          gte(auditLog.at, since),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)` })
      .from(submissions)
      .where(
        and(
          gte(submissions.createdAt, since),
          ne(submissions.status, 'spam'),
          ne(submissions.status, 'deleted'),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)` })
      .from(submissions)
      .where(eq(submissions.status, 'new')),
    db
      .select({
        subject: newsletters.subject,
        sentAt: newsletters.sentAt,
        n: newsletters.sentCount,
      })
      .from(newsletters)
      .where(and(eq(newsletters.status, 'sent'), gte(newsletters.sentAt, since)))
      .orderBy(newsletters.sentAt),
    db
      .select({ subject: newsletters.subject, at: newsletters.scheduledAt })
      .from(newsletters)
      .where(
        and(
          eq(newsletters.status, 'scheduled'),
          gte(newsletters.scheduledAt, now),
          lt(newsletters.scheduledAt, until),
        ),
      )
      .orderBy(newsletters.scheduledAt),
    db
      .select({
        text: socialPosts.text,
        at: socialPosts.scheduledAt,
        networks: socialPosts.networks,
      })
      .from(socialPosts)
      .where(
        and(
          eq(socialPosts.status, 'scheduled'),
          gte(socialPosts.scheduledAt, now),
          lt(socialPosts.scheduledAt, until),
        ),
      )
      .orderBy(socialPosts.scheduledAt),
    db
      .select({ name: members.name, renewalDueAt: members.renewalDueAt })
      .from(members)
      .where(
        and(
          eq(members.status, 'active'),
          gte(members.renewalDueAt, now),
          lt(members.renewalDueAt, until),
        ),
      )
      .orderBy(members.renewalDueAt),
    failedSocialPosts(now),
  ]);

  const regs = evs.length
    ? await db
        .select({
          eventId: registrations.eventId,
          status: registrations.status,
          fresh: sql<number>`sum(case when ${registrations.createdAt} >= ${secs(since)} then 1 else 0 end)`,
          n: sql<number>`count(*)`,
        })
        .from(registrations)
        .where(
          inArray(
            registrations.eventId,
            evs.map((e) => e.id),
          ),
        )
        .groupBy(registrations.eventId, registrations.status)
    : [];
  const lines: (EventLine & { past: boolean })[] = evs.map((e) => {
    const mine = regs.filter((r) => r.eventId === e.id && r.status !== 'cancelled');
    const of = (s: string) => mine.filter((r) => r.status === s).reduce((t, r) => t + r.n, 0);
    return {
      title: e.title,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      past: e.startsAt < now,
      newThisWeek: mine.reduce((t, r) => t + (r.fresh ?? 0), 0),
      registered: of('registered'),
      waitlist: of('waitlist'),
      attended: of('attended'),
      noCheckIn: e.noCheckIn,
    };
  });

  const ids = [...new Set(touched.map((t) => t.id).filter((id): id is number => id != null))];
  const listings = await db
    .select({
      name: organisations.name,
      status: organisations.status,
      createdAt: organisations.createdAt,
    })
    .from(organisations)
    .where(
      and(
        inArray(organisations.status, ['pending', 'published']),
        ids.length
          ? sql`(${organisations.createdAt} >= ${secs(since)} OR ${inArray(organisations.id, ids)})`
          : gte(organisations.createdAt, since),
      ),
    )
    .orderBy(organisations.name);

  const ages = [
    ...q.pendingOrgs.map((o) => o.submittedAt ?? o.updatedAt),
    ...q.changes.map((c) => c.change.createdAt),
    ...q.pendingClaims.map((c) => c.claim.createdAt),
    ...q.applications.map((a) => a.app.createdAt),
  ].map((d) => ageDays(d, now));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const expiring = await db
    .select({
      name: organisations.name,
      renewalDueAt: organisations.renewalDueAt,
      owners: organisations.ownerEmails,
    })
    .from(organisations)
    .where(
      and(
        eq(organisations.status, 'published'),
        sql`${organisations.renewalDueAt} IS NOT NULL`,
        lt(organisations.renewalDueAt, monthEnd),
      ),
    );

  return {
    since,
    until,
    joined,
    toReview: Number(toReview[0]?.n ?? 0),
    queue: q,
    ages,
    held: lines.filter((e) => e.past),
    upcoming: lines.filter((e) => !e.past),
    drafts,
    published,
    listings,
    messages: Number(messages[0]?.n ?? 0),
    unread: Number(unread[0]?.n ?? 0),
    sent,
    scheduledNewsletters: nl,
    scheduledSocial: social,
    renewing,
    socialFailed,
    expiring,
  };
}
export type SummaryData = Awaited<ReturnType<typeof weeklySummaryData>>;

const short = (d: Date) =>
  formatDate(d, { weekday: 'short', day: 'numeric', month: 'short', year: undefined });

/** One item of a part: its lead (a name or title, shown in bold) and the rest of the line. */
type Item = [lead: string, rest: string] | string;

/** A part of the summary: its label, its figure (null when there is nothing) and its items. */
export interface Part {
  label: string;
  value: string | null;
  items: Item[];
}

/** Where the team acts on each to-do part: the link under it. */
export const TODO_LINKS: Partial<Record<SummaryPart, [label: string, path: string]>> = {
  directory: ['Review them in Ecosystem > To review', '/admin/ecosystem'],
  'members-to-review': ['Open Members > To review', '/admin/members'],
  'unread-messages': ['Open Messages', '/admin/submissions'],
  'social-failed': ['Open Social media', '/admin/social'],
  renewals: ['Open Ecosystem > Renewals', '/admin/ecosystem?tab=renewals'],
  drafts: ['Open Blog posts', '/admin/posts'],
};

/** One line per item waiting in Ecosystem > To review, oldest first. */
export function directoryItems(q: SummaryData['queue'], now: Date) {
  const wait = (d: Date) => {
    const k = ageDays(d, now);
    const late =
      k > MODERATION_TARGET_DAYS ? `, over the ${MODERATION_TARGET_DAYS}-day target` : '';
    return k < 1 ? 'waiting since today' : `waiting ${count(k, 'day')}${late}`;
  };
  const who = (name: string | null | undefined, email: string) =>
    name ? `${name} (${email})` : email;
  const items: { at: Date; item: Item }[] = [
    ...q.pendingOrgs.map((o) => {
      const at = o.submittedAt ?? o.updatedAt;
      const by = o.ownerEmails?.[0] ? ` from ${who(o.ownerName, o.ownerEmails[0])}` : '';
      return { at, item: [o.name, `: new listing${by}, ${wait(at)}.`] as Item };
    }),
    ...q.pendingClaims.map(({ claim, org }) => ({
      at: claim.createdAt,
      item: [
        org.name,
        `: claimed by ${who(claim.name, claim.email)}${claim.role ? `, ${claim.role}` : ''}. ${
          claim.domainMatches
            ? 'The email domain matches the website'
            : 'The email domain does NOT match the website, check before approving'
        }; ${wait(claim.createdAt)}.`,
      ] as Item,
    })),
    ...q.changes.map(({ change, org }) => ({
      at: change.createdAt,
      item: [
        org.name,
        `: ${change.email} asks to change ${Object.keys(change.changes ?? {}).join(', ') || 'the listing'}, ${wait(change.createdAt)}.`,
      ] as Item,
    })),
    ...q.applications.map(({ app, org }) => ({
      at: app.createdAt,
      item: [
        org.name,
        `: company membership application from ${who(app.contactName, app.email)}, ${wait(app.createdAt)}.`,
      ] as Item,
    })),
  ];
  return items.sort((a, b) => a.at.getTime() - b.at.getTime()).map((i) => i.item);
}

/** A line split after its lead, e.g. "Connect" + " (27 November): 12 new". */
const lead = (line: string, head: string): Item =>
  line.startsWith(head) ? [head, line.slice(head.length)] : line;

const n = (k: number) => (k ? String(k) : null);

/** One part: its figure and one item per member, event, post... */
export function partOf(key: SummaryPart, d: SummaryData, now: Date): Part {
  const label = SUMMARY_PARTS.find((p) => p.key === key)!.label;
  switch (key) {
    case 'new-members':
      return {
        label,
        value: n(d.joined.length),
        items: d.joined.slice(0, 50).map((m) => {
          const line = newMemberLine(m).replace(/^New member: /, '');
          return lead(line, m.name);
        }),
      };
    case 'registrations': {
      const fresh = d.upcoming.filter((e) => e.newThisWeek);
      const k = fresh.reduce((t, e) => t + e.newThisWeek, 0);
      return {
        label,
        value: k ? count(k, 'new registration') : null,
        items: fresh.map((e) => lead(registrationLine(e), e.title)),
      };
    }
    case 'events-held':
      return {
        label,
        value: n(d.held.length),
        items: d.held.map((e) => lead(heldLine(e), e.title)),
      };
    case 'posts-published':
      return {
        label,
        value: n(d.published.length),
        items: d.published.map((p) => [
          p.title,
          p.publishedAt ? ` (${short(p.publishedAt)}).` : '.',
        ]),
      };
    case 'newsletters-sent':
      return {
        label,
        value: n(d.sent.length),
        items: d.sent.map((x) => [
          x.subject,
          `${x.sentAt ? `, ${short(x.sentAt)}` : ''}, to ${x.n} people.`,
        ]),
      };
    case 'messages':
      return { label, value: n(d.messages), items: [] };
    case 'listings':
      return {
        label: 'Ecosystem listings added or published',
        value: n(d.listings.length),
        items: d.listings.slice(0, 30).map((o) => lead(listingLine(o, d.since), o.name)),
      };
    case 'upcoming-events': {
      const soon = d.upcoming.filter((e) => e.startsAt < d.until);
      return {
        label,
        value: n(soon.length),
        items: soon.map((e) => lead(upcomingLine(e), e.title)),
      };
    }
    case 'scheduled': {
      const items = [
        ...d.scheduledNewsletters.map((x) => ({
          at: x.at!,
          item: [`Newsletter "${x.subject}"`, `, ${short(x.at!)}.`] as Item,
        })),
        ...d.scheduledSocial.map((p) => ({
          at: p.at,
          item: [
            `${p.networks.join(', ') || 'Social media'} post`,
            `, ${short(p.at)}: ${p.text.length > 80 ? `${p.text.slice(0, 77)}...` : p.text}`,
          ] as Item,
        })),
      ].sort((a, b) => a.at.getTime() - b.at.getTime());
      return { label, value: n(items.length), items: items.map((i) => i.item) };
    }
    case 'member-renewals':
      return {
        label: 'Membership renewals due',
        value: n(d.renewing.length),
        items: d.renewing
          .slice(0, 30)
          .map((m) => [m.name, m.renewalDueAt ? `, ${short(m.renewalDueAt)}.` : '.']),
      };
    case 'social-failed':
      return { label, value: n(d.socialFailed), items: [] };
    case 'members-to-review':
      return { label, value: n(d.toReview), items: [] };
    case 'unread-messages':
      return { label, value: n(d.unread), items: [] };
    case 'drafts':
      return {
        label,
        value: n(d.drafts.length),
        items: d.drafts.slice(0, 20).map((p) => lead(draftLine(p), p.title)),
      };
    case 'directory': {
      const q = d.queue;
      const kinds = [
        [q.pendingOrgs.length, 'new listing'],
        [q.pendingClaims.length, 'claim'],
        [q.changes.length, 'owner change'],
        [q.applications.length, 'membership application'],
      ] as const;
      const items = directoryItems(q, now);
      if (!items.length) return { label, value: null, items: [] };
      return {
        label,
        value: kinds
          .filter(([k]) => k)
          .map(([k, w]) => count(k, w))
          .join(', '),
        items:
          items.length > 25 ? [...items.slice(0, 25), `And ${items.length - 25} more.`] : items,
      };
    }
    case 'renewals':
      return {
        label,
        value: n(d.expiring.length),
        items: d.expiring
          .slice(0, 20)
          .map((o) => [
            o.name,
            `${o.renewalDueAt ? `, ${formatDate(o.renewalDueAt)}` : ''}${o.owners.length ? '' : ' (unclaimed, invite someone to claim it)'}${o.renewalDueAt && daysUntil(o.renewalDueAt, now) < 0 ? ' (overdue)' : ''}.`,
          ]),
      };
  }
}

/** The note gathering a group's parts with nothing in them. */
const EMPTY_NOTE: Record<Group, string> = {
  week: 'Nothing this week',
  next: 'Nothing planned',
  todo: 'All clear',
};

/** The week's key figures, as tiles under the This week heading. */
export function summaryTiles(d: SummaryData) {
  const regs = d.upcoming.reduce((t, e) => t + e.newThisWeek, 0);
  return [
    `= ${d.joined.length} | ${d.joined.length === 1 ? 'new member' : 'new members'}`,
    `= ${regs} | ${regs === 1 ? 'new registration' : 'new registrations'}`,
    `= ${d.messages} | ${d.messages === 1 ? 'message received' : 'messages received'}`,
  ];
}

/**
 * The whole {summary}, in the line marks of lib/email-outline.ts: To do first (each part with a
 * link to where to act on it), then This week with its key figures, then Coming up. Each group
 * shows its parts that are switched on (label and figure in bold, one bullet per item); the parts
 * with nothing in them are gathered in one short note at the end of the group.
 */
export function summaryLines(d: SummaryData, on: Set<SummaryPart>, now: Date): string[] {
  const out: string[] = [];
  for (const [group, heading] of Object.entries(SUMMARY_GROUPS) as [Group, string][]) {
    const parts = SUMMARY_PARTS.filter((p) => p.group === group && on.has(p.key));
    if (!parts.length) continue;
    const sub =
      group === 'week'
        ? `${short(d.since)} to ${short(new Date(now.getTime() - 1))}`
        : group === 'next'
          ? `to ${short(new Date(d.until.getTime() - 1))}`
          : todoCount(d, on)
            ? count(todoCount(d, on), 'thing', 'things')
            : 'all clear';
    out.push(`# ${heading}${sub ? ` | ${sub}` : ''}`);
    if (group === 'week') out.push(...summaryTiles(d));
    const empty: string[] = [];
    for (const p of parts) {
      const part = partOf(p.key, d, now);
      if (part.value === null) {
        empty.push(part.label.charAt(0).toLowerCase() + part.label.slice(1));
        continue;
      }
      out.push(`##${group === 'todo' ? '!' : ''} ${part.label}: ${part.value}`);
      for (const it of part.items) out.push(typeof it === 'string' ? `- ${it}` : bullet(...it));
      const link = group === 'todo' ? TODO_LINKS[p.key] : undefined;
      if (link) out.push(`> ${link[0]} | ${siteUrl(link[1])}`);
    }
    if (empty.length) out.push(`~ ${EMPTY_NOTE[group]}: ${empty.join(', ')}.`);
  }
  return out;
}

/** How many things wait for the team, counting only the To do parts switched on. */
const TODO_COUNTS: Partial<Record<SummaryPart, (d: SummaryData) => number>> = {
  directory: (d) => d.ages.length,
  'members-to-review': (d) => d.toReview,
  'unread-messages': (d) => d.unread,
  'social-failed': (d) => d.socialFailed,
  drafts: (d) => d.drafts.length,
};
const todoCount = (d: SummaryData, on: Set<SummaryPart> = partsOn([])) =>
  Object.entries(TODO_COUNTS).reduce((t, [k, f]) => t + (on.has(k as SummaryPart) ? f!(d) : 0), 0);

/** The figures in the subject, e.g. "2 new members, 14 new registrations, 6 things to do". */
export function summaryCounts(d: SummaryData, on: Set<SummaryPart> = partsOn([])) {
  const regs = d.upcoming.reduce((t, e) => t + e.newThisWeek, 0);
  const todo = todoCount(d, on);
  return {
    members: newMembersCount(d.joined.length),
    registrations: count(regs, 'new registration'),
    todo: count(todo, 'thing to do', 'things to do'),
  };
}

/**
 * The summary as an email, with this week's real figures. `text` replaces the saved words (the
 * admin's "Send me this week's summary" uses the unsaved form).
 */
export async function weeklySummaryEmail(now: Date, text?: EmailText | null) {
  const [d, settings, saved] = await Promise.all([
    weeklySummaryData(now),
    getSettings(),
    text === undefined ? loadTemplateText(SUMMARY_KEY) : Promise.resolve(text),
  ]);
  const on = partsOn(settings.weeklySummaryOff ?? []);
  const w = applyTemplate(EMAIL_TEMPLATES[SUMMARY_KEY], withSummary(saved), {
    ...summaryCounts(d, on),
    week: `${short(d.since)} to ${short(new Date(now.getTime() - 1))}`,
    summary: summaryLines(d, on, now),
  });
  return {
    // The people who chose it by email (Settings > My alerts).
    to: await alertEmails('weeklySummary', settings),
    subject: w.subject,
    campaign: w.campaign,
    paragraphs: w.paragraphs,
    bodyHtml: w.bodyHtml,
    action: { label: w.buttonLabel, url: siteUrl('/admin') },
  };
}

/** Sends the summary to everyone who chose it by email, even on a quiet week. */
export async function sendWeeklySummary(now: Date) {
  const m = await weeklySummaryEmail(now);
  if (!m.to.length) return 'nobody wants it by email';
  await sendEmail(m);
  return 'sent';
}

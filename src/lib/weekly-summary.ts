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
import { adminNotifyEmails, siteUrl } from './orgs';
import { sendEmail } from './email';
import { getSettings } from './settings';
import { failedSocialPosts } from './dashboard';
import { TZ, formatDate, formatEventDate } from './format';
import { bullet } from './email-outline';

/**
 * The weekly summary to the team (Settings > General > Admin notifications), every Monday at
 * 9:00 Bangkok, also on a quiet week: what happened in the last 7 days, what is coming up in the
 * next 7, and what waits for the team. Settings > Weekly summary switches each part on or off;
 * Emails > Weekly summary edits the words around it.
 */

export const SUMMARY_KEY = 'admin.directory-digest';

export const SUMMARY_GROUPS = {
  week: 'This week',
  next: 'Coming up',
  todo: 'To do',
} as const;
type Group = keyof typeof SUMMARY_GROUPS;

/** The parts of the summary, in the order they show. Every part is on until switched off. */
export const SUMMARY_PARTS = [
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
    key: 'drafts',
    group: 'todo',
    label: 'Blog posts in draft',
    hint: 'Most recently edited first.',
  },
  {
    key: 'directory',
    group: 'todo',
    label: 'Directory to review',
    hint: "Listings, owner changes, claims and applications waiting, with the oldest one's age.",
  },
  {
    key: 'renewals',
    group: 'todo',
    label: 'Listing renewals due this month',
    hint: 'Including the unclaimed ones.',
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
  new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(now) === 'Mon';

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
      const total = d.ages.length;
      if (!total) return { label, value: null, items: [] };
      const oldest = Math.max(...d.ages);
      const q = d.queue;
      const kinds = [
        [q.pendingOrgs.length, 'new listing'],
        [q.changes.length, 'owner change'],
        [q.pendingClaims.length, 'claim'],
        [q.applications.length, 'membership application'],
      ] as const;
      return {
        label,
        value: kinds
          .filter(([k]) => k)
          .map(([k, w]) => count(k, w))
          .join(', '),
        items: [
          `Oldest waiting ${oldest} days${oldest > MODERATION_TARGET_DAYS ? `, over the ${MODERATION_TARGET_DAYS}-day target` : ''}.`,
        ],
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

/** The key figures at the top, as tiles. */
export function summaryTiles(d: SummaryData) {
  const regs = d.upcoming.reduce((t, e) => t + e.newThisWeek, 0);
  return [
    `= ${d.joined.length} | ${d.joined.length === 1 ? 'new member' : 'new members'}`,
    `= ${regs} | ${regs === 1 ? 'new registration' : 'new registrations'}`,
    `= ${todoCount(d)} | ${todoCount(d) === 1 ? 'thing to do' : 'things to do'}`,
  ];
}

/**
 * The whole {summary}, in the line marks of lib/email-outline.ts: the key figures, then each
 * group's heading with its parts that are switched on (label and figure in bold, one bullet per
 * item); the parts with nothing in them are gathered in one short note at the end of the group.
 */
export function summaryLines(d: SummaryData, on: Set<SummaryPart>, now: Date): string[] {
  const out: string[] = summaryTiles(d);
  for (const [group, heading] of Object.entries(SUMMARY_GROUPS) as [Group, string][]) {
    const parts = SUMMARY_PARTS.filter((p) => p.group === group && on.has(p.key));
    if (!parts.length) continue;
    const sub =
      group === 'week'
        ? `${short(d.since)} to ${short(new Date(now.getTime() - 1))}`
        : group === 'next'
          ? `to ${short(new Date(d.until.getTime() - 1))}`
          : '';
    out.push(`# ${heading}${sub ? ` | ${sub}` : ''}`);
    const empty: string[] = [];
    for (const p of parts) {
      const part = partOf(p.key, d, now);
      if (part.value === null) {
        empty.push(part.label.charAt(0).toLowerCase() + part.label.slice(1));
        continue;
      }
      out.push(`##${group === 'todo' ? '!' : ''} ${part.label}: ${part.value}`);
      for (const it of part.items) out.push(typeof it === 'string' ? `- ${it}` : bullet(...it));
    }
    if (empty.length) out.push(`~ ${EMPTY_NOTE[group]}: ${empty.join(', ')}.`);
  }
  return out;
}

const todoCount = (d: SummaryData) =>
  d.toReview + d.unread + d.drafts.length + d.ages.length + d.socialFailed;

/** The figures in the subject, e.g. "2 new members, 14 new registrations, 6 things to do". */
export function summaryCounts(d: SummaryData) {
  const regs = d.upcoming.reduce((t, e) => t + e.newThisWeek, 0);
  const todo = todoCount(d);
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
    ...summaryCounts(d),
    week: `${short(d.since)} to ${short(new Date(now.getTime() - 1))}`,
    summary: summaryLines(d, on, now),
  });
  return {
    to: await adminNotifyEmails(settings),
    subject: w.subject,
    campaign: w.campaign,
    paragraphs: w.paragraphs,
    bodyHtml: w.bodyHtml,
    action: { label: w.buttonLabel, url: siteUrl('/admin') },
  };
}

/** Sends the summary to the Admin notifications addresses. Always sends. */
export async function sendWeeklySummary(now: Date) {
  await sendEmail(await weeklySummaryEmail(now));
  return 'sent';
}

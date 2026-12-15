/**
 * Sends the team's alerts (lib/alerts.ts) by push and by email, each person as they chose:
 * - every 5 minutes (cron), what arrived since their last alert: new members, listings to
 *   validate, contact messages (push only: their email goes out at once, lib/contact.ts) and blog
 *   posts that went live. One push per phone and one email per person gather it all;
 * - at 9:00 Bangkok: "Event today" (push and/or a short email) and the Monday summary's push.
 * The weekly summary's and the day-before emails pick their addresses with alertEmails().
 */
import { and, eq, gt, isNotNull, isNull, lte } from 'drizzle-orm';
import { getDb } from '../db';
import { alertPrefs, appDevices, members, posts, submissions } from '../db/schema';
import { moderationQueue } from './cron-directory';
import { sendEmail, type EmailMessage } from './email';
import { formatEventDate, formatTime } from './format';
import { menuCounts } from './admin-menu';
import { siteUrl } from './site';
import { alertEmails, alertPeople, pushPeople, type AlertPrefs } from './alerts';
import {
  eventTodayMessage,
  eventsToday,
  postsMessage,
  pushDevices,
  pushTo,
  sendPush,
  waitingMessage,
  type PushMessage,
} from './app-push';

export interface NewStuff {
  members: { at: Date; name: string; company: string | null }[];
  listings: { at: Date; name: string; what: string }[];
  messages: { at: Date }[];
  posts: { at: Date; id: number; title: string; slug: string }[];
}

/** What arrived after `since` (posts: went live after `since`, up to `now`). */
export async function newSince(since: Date, now: Date): Promise<NewStuff> {
  const db = getDb();
  const [newMembers, messages, queue, live] = await Promise.all([
    db
      .select({ at: members.confirmedAt, name: members.name, company: members.company })
      .from(members)
      .where(
        and(
          eq(members.status, 'active'),
          isNull(members.reviewedAt),
          gt(members.confirmedAt, since),
        ),
      ),
    db
      .select({ at: submissions.createdAt })
      .from(submissions)
      .where(and(eq(submissions.status, 'new'), gt(submissions.createdAt, since))),
    moderationQueue(),
    db
      .select({ at: posts.publishedAt, id: posts.id, title: posts.title, slug: posts.slug })
      .from(posts)
      .where(
        and(
          eq(posts.status, 'published'),
          gt(posts.publishedAt, since),
          lte(posts.publishedAt, now),
        ),
      ),
  ]);
  const after = <T extends { at: Date }>(l: T[]) => l.filter((x) => x.at > since);
  return {
    members: newMembers.flatMap((m) => (m.at ? [{ ...m, at: m.at }] : [])),
    messages,
    listings: after([
      ...queue.pendingOrgs.map((o) => ({
        at: o.submittedAt ?? o.updatedAt,
        name: o.name,
        what: 'new listing',
      })),
      ...queue.changes.map((c) => ({ at: c.change.createdAt, name: c.org.name, what: 'change' })),
      ...queue.pendingClaims.map((c) => ({
        at: c.claim.createdAt,
        name: c.org.name,
        what: 'claim',
      })),
      ...queue.applications.map((a) => ({
        at: a.app.createdAt,
        name: a.org.name,
        what: 'company membership application',
      })),
    ]),
    posts: live.flatMap((p) => (p.at ? [{ ...p, at: p.at }] : [])),
  };
}

/** Only what this person wants on this channel. */
export function forPerson(stuff: NewStuff, prefs: AlertPrefs, channel: 'push' | 'email'): NewStuff {
  return {
    members: prefs.newMember[channel] ? stuff.members : [],
    listings: prefs.listing[channel] ? stuff.listings : [],
    // Contact messages have their own email, at once (lib/contact.ts).
    messages: channel === 'push' && prefs.message.push ? stuff.messages : [],
    posts: prefs.blogPost[channel] ? stuff.posts : [],
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The gathered "New on the website" email for one person, or null when nothing is new for them. */
export function newStuffEmail(
  stuff: NewStuff,
  since: Date | null,
  to: string,
): EmailMessage | null {
  const after = <T extends { at: Date }>(l: T[]) => l.filter((x) => !since || x.at > since);
  const m = after(stuff.members);
  const l = after(stuff.listings);
  const p = after(stuff.posts);
  if (!m.length && !l.length && !p.length) return null;
  const parts = [
    m.length && plural(m.length, 'new member'),
    l.length && plural(l.length, 'listing to validate', 'listings to validate'),
    p.length && plural(p.length, 'new blog post'),
  ].filter(Boolean) as string[];
  const paragraphs: string[] = [];
  const links: { label: string; url: string }[] = [];
  if (m.length) {
    paragraphs.push(
      [
        'New members to review:',
        ...m.map((x) => `- ${x.name}${x.company ? `, ${x.company}` : ''}`),
      ].join('\n'),
    );
    links.push({ label: 'Review the new members', url: siteUrl('/admin/members') });
  }
  if (l.length) {
    paragraphs.push(
      ['Ecosystem listings to validate:', ...l.map((x) => `- ${x.name} (${x.what})`)].join('\n'),
    );
    links.push({ label: 'Validate the listings', url: siteUrl('/admin/ecosystem') });
  }
  if (p.length) {
    paragraphs.push(
      ['Now on the blog:', ...p.map((x) => `- ${x.title}: ${siteUrl(`/blog/${x.slug}`)}`)].join(
        '\n',
      ),
    );
  }
  const [first, ...more] = links;
  return {
    to,
    subject: `New on the website: ${parts.join(', ')}`,
    campaign: 'admin.alerts',
    paragraphs,
    action: first ?? { label: 'Open the admin', url: siteUrl('/admin') },
    links: more,
    footer: 'You chose these alerts in Settings > My alerts, where you can change them.',
    footerLinks: [{ label: 'Change my alerts', url: siteUrl('/admin/alerts') }],
  };
}

/** The 5-minute job: push and gathered emails for what arrived since each one's last alert. */
export async function runNewAlerts(now: Date) {
  const db = getDb();
  const [devices, people] = await Promise.all([pushDevices(), alertPeople()]);
  const byEmail = new Map(people.map((p) => [p.email, p]));
  const pushMarks = devices.map((d) => d.notifiedUntil ?? d.createdAt);
  const emailers = people.filter(
    (p) => p.row && (p.prefs.newMember.email || p.prefs.listing.email || p.prefs.blogPost.email),
  );
  const emailMarks = emailers.map((p) => p.row!.emailedUntil ?? p.row!.updatedAt);
  const marks = [...pushMarks, ...emailMarks];
  if (!marks.length) return 'nobody';
  const since = new Date(Math.min(...marks.map((d) => d.getTime())));
  const stuff = await newSince(since, now);

  const pushes: PushMessage[] = [];
  for (const d of devices) {
    const person = byEmail.get(d.email.toLowerCase());
    if (!person) continue;
    const mine = forPerson(stuff, person.prefs, 'push');
    const mark = d.notifiedUntil ?? d.createdAt;
    const waiting = waitingMessage(
      {
        members: mine.members.map((x) => x.at),
        listings: mine.listings.map((x) => x.at),
        messages: mine.messages.map((x) => x.at),
      },
      mark,
    );
    const post = postsMessage(mine.posts, mark);
    if (waiting) pushes.push({ ...waiting, to: d.pushToken! });
    if (post) pushes.push({ ...post, to: d.pushToken! });
  }
  const emails = emailers.flatMap((p) => {
    const msg = newStuffEmail(
      forPerson(stuff, p.prefs, 'email'),
      p.row!.emailedUntil ?? p.row!.updatedAt,
      p.email,
    );
    return msg ? [msg] : [];
  });

  // Marked first, every phone and person: a slow or failing service never makes the same alert
  // repeat every 5 minutes, and what someone turned off is never sent later.
  await db.update(appDevices).set({ notifiedUntil: now }).where(isNotNull(appDevices.pushToken));
  await db.update(alertPrefs).set({ emailedUntil: now });

  const push = pushes.length ? await sendPush(pushes) : null;
  let emailed = 0;
  for (const m of emails) if ((await sendEmail(m)).ok) emailed++;
  return { push, emailed };
}

/** The "Event today" email. */
export function eventTodayEmail(
  e: Parameters<typeof eventTodayMessage>[0] & { venue: string | null; endsAt: Date | null },
  to: string[],
): EmailMessage {
  const checkin = siteUrl(`/admin/events/${e.id}/checkin`);
  return {
    to,
    subject: `Today: ${e.title}`,
    campaign: 'admin.event-today',
    paragraphs: [
      `${e.title} is today, starting at ${formatTime(e.startsAt)}.`,
      e.noRegistration
        ? 'No registration needed for this one.'
        : `${e.registered}${e.capacity ? ` of ${e.capacity}` : ''} registered so far.`,
    ],
    details: [
      ['When', [formatEventDate(e.startsAt, e.endsAt), e.venue].filter(Boolean).join(', ')],
    ],
    action:
      e.noCheckIn || e.noRegistration
        ? { label: 'See the event', url: siteUrl(`/admin/events/${e.id}`) }
        : { label: 'Open the check-in', url: checkin },
    footerLinks: [{ label: 'Change my alerts', url: siteUrl('/admin/alerts') }],
  };
}

/** The daily job (09:00 Bangkok): "Event today" for each published event of today. */
export async function alertEventsToday(now: Date) {
  const today = await eventsToday(now);
  if (!today.length) return 'no event today';
  const [push, to] = await Promise.all([pushPeople('eventToday'), alertEmails('eventToday')]);
  const out: unknown[] = [];
  for (const e of today) {
    out.push(await pushTo(push, eventTodayMessage(e)));
    if (to.length)
      out.push((await sendEmail(eventTodayEmail(e, to))).ok ? 'emailed' : 'not emailed');
  }
  return out;
}

/** The Monday summary's push, for those who want it: what is waiting now. */
export async function pushWeeklySummary(now: Date) {
  const people = await pushPeople('weeklySummary');
  if (!people.size) return 'nobody';
  const c = await menuCounts(now);
  const waiting = [
    c.members && plural(c.members, 'member'),
    c.directory && plural(c.directory, 'listing'),
    c.messages && plural(c.messages, 'message'),
  ].filter(Boolean);
  return pushTo(people, {
    title: 'Weekly summary',
    body: waiting.length
      ? `Waiting for you: ${waiting.join(', ')}. Tap to see them.`
      : 'Nothing waiting for you. Have a good week!',
    data: { screen: 'home' },
    sound: 'default',
  });
}

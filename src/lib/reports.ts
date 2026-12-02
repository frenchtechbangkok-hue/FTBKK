import { env } from 'cloudflare:workers';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { getDb } from '../db';
import { auditLog, eventFeedback, events, members, registrations } from '../db/schema';
import { COVER_KINDS, type EventKind } from './event-covers';
import {
  eventDetail,
  eventReport,
  eventRows,
  KIND_LABELS,
  type StatRegistration,
} from './event-stats';
import { memberReports } from './member-reports';
import { emailProvider } from './email';
import { emailEnv } from './email-setup';
import {
  emailRecordSpan,
  providerSources,
  emailsBySubject,
  emailTimeline,
  emailTotals,
  planUsage,
} from './email-metrics';
import { parsePeriod, periodBuckets } from './report-period';
import { getSettings } from './settings';
import { siteOrigin } from './site';
import { bucketDaily, loadTraffic, oldestTraffic, type TrafficReport } from './traffic';
import { emailVisitStats } from './email-visits';
import { campaignLabel } from './email-links';
import { EMAIL_TEMPLATES } from './email-templates';
import { loadCloudflareUsage, type CloudflareUsage } from './cloudflare-usage';

// Loads what the Reports tabs (and their CSV exports) need, with the filters in the URL.

const KINDS = [...COVER_KINDS, 'other'] as const;
export const kindOptions = KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }));

const earliestOf = (dates: (Date | null | undefined)[], now: Date) =>
  dates.reduce<Date>((min, d) => (d && d < min ? d : min), now);

/** Events, registrations, feedback and members: what the event figures are computed from. */
export async function loadEventStatData() {
  const db = getDb();
  const [eventList, regs, feedback, memberList] = await Promise.all([
    db
      .select({
        id: events.id,
        title: events.title,
        series: events.series,
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        capacity: events.capacity,
        status: events.status,
        inviteOnly: events.inviteOnly,
        listed: events.listed,
        noRegistration: events.noRegistration,
        noCheckIn: events.noCheckIn,
      })
      .from(events),
    db
      .select({
        eventId: registrations.eventId,
        name: registrations.name,
        email: registrations.email,
        status: registrations.status,
        createdAt: registrations.createdAt,
        checkedInAt: registrations.checkedInAt,
        howHeard: registrations.howHeard,
        guests: registrations.guests,
        walkIn: registrations.walkIn,
        company: registrations.company,
        feedbackSentAt: registrations.feedbackSentAt,
      })
      .from(registrations) as Promise<StatRegistration[]>,
    db
      .select({
        eventId: eventFeedback.eventId,
        rating: eventFeedback.rating,
        comment: eventFeedback.comment,
        createdAt: eventFeedback.createdAt,
      })
      .from(eventFeedback),
    db
      .select({
        email: members.email,
        status: members.status,
        memberSince: members.memberSince,
        confirmedAt: members.confirmedAt,
        createdAt: members.createdAt,
      })
      .from(members),
  ]);
  return { eventList, regs, feedback, memberList };
}

export async function loadEventReport(url: URL, now = new Date()) {
  const { eventList, regs, feedback, memberList } = await loadEventStatData();
  const period = parsePeriod(
    url.searchParams,
    now,
    earliestOf(
      eventList.filter((e) => e.status !== 'draft').map((e) => e.startsAt),
      now,
    ),
  );
  const type = url.searchParams.get('type');
  const kind = (KINDS as readonly string[]).includes(type ?? '') ? (type as EventKind) : null;
  const rows = eventRows(eventList, regs, feedback, memberList, now);
  const report = eventReport(
    rows,
    regs,
    feedback,
    { period, previous: period.previous, kind },
    now,
  );
  const eventId = Number(url.searchParams.get('event')) || null;
  const row = eventId ? rows.find((r) => r.event.id === eventId) : undefined;
  return {
    now,
    period,
    kind,
    rows,
    report,
    detail: row ? eventDetail(row, rows, regs, feedback, now) : null,
    /** Lowercased emails of active members, to mark the regulars who are members. */
    activeMembers: new Set(
      memberList.filter((m) => m.status === 'active').map((m) => m.email.toLowerCase()),
    ),
  };
}

export async function loadMemberReport(url: URL, now = new Date()) {
  const db = getDb();
  const [memberRows, eventRowsList, regRows, feedbackRows, renewalRows] = await Promise.all([
    db
      .select({
        id: members.id,
        email: members.email,
        name: members.name,
        status: members.status,
        profileType: members.profileType,
        interests: members.interests,
        howHeard: members.howHeard,
        memberSince: members.memberSince,
        confirmedAt: members.confirmedAt,
        createdAt: members.createdAt,
        renewalDueAt: members.renewalDueAt,
      })
      .from(members),
    db
      .select({
        id: events.id,
        title: events.title,
        startsAt: events.startsAt,
        status: events.status,
      })
      .from(events),
    db
      .select({
        eventId: registrations.eventId,
        name: registrations.name,
        email: registrations.email,
        status: registrations.status,
      })
      .from(registrations),
    db
      .select({
        eventId: eventFeedback.eventId,
        email: registrations.email,
        rating: eventFeedback.rating,
      })
      .from(eventFeedback)
      .innerJoin(registrations, eq(registrations.id, eventFeedback.registrationId))
      .where(isNotNull(eventFeedback.rating)),
    // Years that ended (lapsed) or were renewed, from the actions log.
    db
      .select({ memberId: auditLog.entityId, action: auditLog.action, at: auditLog.at })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entity, 'member'),
          inArray(auditLog.action, ['member_lapsed', 'member_renew']),
        ),
      ),
  ]);
  const period = parsePeriod(
    url.searchParams,
    now,
    earliestOf(
      [
        ...memberRows.map((m) => m.confirmedAt ?? m.createdAt),
        ...eventRowsList.filter((e) => e.status !== 'draft').map((e) => e.startsAt),
      ],
      now,
    ),
  );
  return {
    now,
    period,
    report: memberReports(
      memberRows,
      eventRowsList,
      regRows,
      feedbackRows,
      period,
      period.previous,
      now,
      renewalRows
        .filter((x) => x.memberId !== null)
        .map((x) => ({
          memberId: x.memberId!,
          action: x.action as 'member_lapsed' | 'member_renew',
          at: x.at,
        })),
    ),
  };
}

/**
 * Reports > Website traffic, from Cloudflare. Without the API token, says so and the page shows how
 * to connect it; `beacon` is false while Settings has no Web Analytics token (nothing collected).
 */
/** Cloudflare access for the traffic figures (Reports > Website traffic and the dashboard). */
export function trafficConfig(token: string, beaconToken: string) {
  return {
    token,
    accountId: env.CF_ACCOUNT_ID ?? '',
    siteTag: env.CF_WEB_ANALYTICS_SITE_TAG ?? '',
    beaconToken,
    host: siteOrigin().host,
    script: 'ft-bkk-site',
  };
}

export async function loadTrafficReport(url: URL, now = new Date()) {
  const period = parsePeriod(url.searchParams, now, oldestTraffic(now));
  const settings = await getSettings();
  const beacon = !!settings.analyticsToken;
  const token = env.CF_ANALYTICS_TOKEN ?? '';
  let report: TrafficReport | null = null;
  let error: string | null = null;
  if (token) {
    try {
      report = await loadTraffic(trafficConfig(token, settings.analyticsToken), period, now);
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const fromEmails = await loadEmailVisits(period).catch((e: unknown) => {
    console.error('[reports] email visits', e);
    return null;
  });
  return { period, beacon, connected: !!token, report, error, fromEmails };
}

/**
 * Visits that came through links in the site's own emails, counted by the Worker (Cloudflare Web
 * Analytics sees them as "Direct or unknown"): total, per chart bucket, per email and per page.
 */
async function loadEmailVisits(period: { from: Date; to: Date }) {
  const stats = await emailVisitStats(period);
  const { buckets } = periodBuckets(period);
  // Event emails show the event's title.
  const slugs = stats.campaigns
    .map(([c]) => c)
    .filter((c) => c.startsWith('event-'))
    .map((c) => c.slice(6));
  const titles = new Map<string, string>();
  if (slugs.length) {
    const rows = await getDb()
      .select({ slug: events.slug, title: events.title })
      .from(events)
      .where(inArray(events.slug, slugs));
    for (const r of rows) titles.set(`event-${r.slug}`, `Event email: ${r.title}`);
  }
  return {
    total: stats.total,
    series: bucketDaily(stats.byDay, buckets),
    campaigns: stats.campaigns.map(([c, n]): [string, number] => [
      titles.get(c) ?? campaignLabel(c, EMAIL_TEMPLATES),
      n,
    ]),
    pages: stats.pages,
  };
}

/**
 * Reports > Cloudflare usage: the account's usage this month and over the last 30 days, read from
 * Cloudflare's API with the traffic report's token, and the plan chosen on the page.
 */
export async function loadCloudflareUsageReport(now = new Date()) {
  const settings = await getSettings();
  const token = env.CF_ANALYTICS_TOKEN ?? '';
  let usage: CloudflareUsage | null = null;
  let error: string | null = null;
  if (token) {
    try {
      usage = await loadCloudflareUsage(trafficConfig(token, settings.analyticsToken), now);
    } catch (e) {
      error = (e as Error).message;
    }
  }
  return { plan: settings.cloudflarePlan, connected: !!token, usage, error };
}

/**
 * Reports > Emails, from the email_messages table filled by the providers' webhooks (Resend:
 * /api/resend-events; Amazon SES: /api/ses-events). Figures count the emails sent in the period.
 */
export async function loadEmailReport(url: URL, now = new Date()) {
  const e = await emailEnv();
  const provider = await emailProvider(e);
  const setup = {
    provider,
    resendWebhook: !!e.RESEND_WEBHOOK_SECRET,
    /** SES bounces and complaints arrive (SNS subscription), even without a configuration set. */
    sesFeedback: !!e.SES_EVENTS_KEY,
    sesEvents: !!e.SES_EVENTS_KEY && !!e.SES_CONFIGURATION_SET,
  };
  let span: { first: Date | null; last: Date | null } = { first: null, last: null };
  try {
    span = await emailRecordSpan();
  } catch (e) {
    // Before migration 0041 runs (a preview sharing the production database).
    return {
      period: parsePeriod(url.searchParams, now, now),
      setup,
      span,
      report: null,
      error: String(e),
    };
  }
  const period = parsePeriod(url.searchParams, now, span.first ?? now);
  const { unit, buckets } = periodBuckets(period);
  const [totals, previous, timeline, subjects, sources, usage] = await Promise.all([
    emailTotals(period),
    period.previous ? emailTotals(period.previous) : Promise.resolve(null),
    emailTimeline(period),
    emailsBySubject(period),
    providerSources(period),
    planUsage(provider, now),
  ]);
  const series = (pick: (t: (typeof timeline)[number]) => boolean) =>
    buckets.map(
      (b) => timeline.filter((t) => pick(t) && t.sentAt >= b.from && t.sentAt < b.to).length,
    );
  return {
    period,
    setup,
    span,
    error: null,
    report: {
      totals,
      previous,
      unit,
      buckets,
      sentSeries: series((t) => t.sent),
      deliveredSeries: series((t) => t.delivered),
      openedSeries: series((t) => t.opened),
      clickedSeries: series((t) => t.clicked),
      subjects,
      sources,
      usage,
    },
  };
}

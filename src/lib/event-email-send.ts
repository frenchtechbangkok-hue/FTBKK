import { and, count, eq, lte } from 'drizzle-orm';
import { env } from 'cloudflare:workers';
import { getDb } from '../db';
import { eventEmails, events, registrations, type Event } from '../db/schema';
import { sendEmailBatch, type EmailMessage } from './email';
import { loadTemplateText } from './email-templates';
import { eventBroadcast, recipientsFor, type Audience } from './event-emails';
import { audit } from './orgs';
import { emailSponsors, eventInvite, joinLinkEmail, type InviteFrom } from './registrations';
import { getSettings } from './settings';

/**
 * Sending the emails of an event's "Email registrants" page, now or at their time (the cron, every
 * 5 minutes), with an optional calendar invitation. The people are read when the email goes out,
 * so a scheduled email also reaches those who registered after it was set up.
 */

export type EventEmailRow = typeof eventEmails.$inferSelect;

export const ORGANIZER_NAME = 'La French Tech Bangkok';

/** The address in EMAIL_FROM ("Name <a@b.c>" or a@b.c). */
const fromAddress = () => {
  const from = String((env as unknown as Record<string, unknown>).EMAIL_FROM ?? '');
  return /<([^<>]+)>/.exec(from)?.[1] ?? from.trim();
};

/**
 * Who the calendar invitations of an event come from (the contact email in Settings, where Yes /
 * No answers land) and their sequence: one more than the invitations already sent for the event,
 * so calendars replace the earlier entry instead of adding a second one.
 */
export async function inviteFrom(eventId: number, contactEmail: string): Promise<InviteFrom> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(eventEmails)
    .where(
      and(
        eq(eventEmails.eventId, eventId),
        eq(eventEmails.calendar, true),
        eq(eventEmails.status, 'sent'),
      ),
    );
  return {
    organizer: { name: ORGANIZER_NAME, email: contactEmail || fromAddress() },
    sequence: (row?.n ?? 0) + 1,
  };
}

/** The people an audience covers right now, with their registration token and guests. */
async function recipientsNow(eventId: number, audience: Audience) {
  const rows = await getDb()
    .select({
      name: registrations.name,
      email: registrations.email,
      status: registrations.status,
      token: registrations.token,
      guests: registrations.guests,
    })
    .from(registrations)
    .where(eq(registrations.eventId, eventId));
  const guests = new Map(rows.map((r) => [r.email?.trim().toLowerCase(), r.guests ?? 0]));
  return recipientsFor(rows, audience).map((r) => ({ ...r, guests: guests.get(r.email) ?? 0 }));
}

/** One email per person for a saved row (its words, or the join-link template). */
export async function eventEmailMessages(
  event: Event,
  row: Pick<
    EventEmailRow,
    'kind' | 'subject' | 'body' | 'actionLabel' | 'actionUrl' | 'calendar' | 'eventId'
  >,
  to: { name: string; email: string; token?: string; guests?: number }[],
): Promise<{ messages: EmailMessage[]; problem?: string }> {
  const settings = await getSettings();
  const from = row.calendar ? await inviteFrom(event.id, settings.contactEmail) : undefined;
  if (row.kind === 'join-link') {
    if (!event.onlineUrl) return { messages: [], problem: 'The event has no link to join yet.' };
    const sp = await emailSponsors(event.id);
    const text = await loadTemplateText('event.join-link');
    const messages = to
      .map((r) => joinLinkEmail(event, r, sp, text, from))
      .filter((m): m is EmailMessage => m !== null)
      .map((m) => ({ ...m, replyTo: settings.contactEmail || undefined }));
    return { messages };
  }
  const words = {
    subject: row.subject,
    body: row.body,
    actionLabel: row.actionLabel ?? '',
    actionUrl: row.actionUrl ?? null,
  };
  const messages = to.map((r) => {
    const m = eventBroadcast(event, r, words, { replyTo: settings.contactEmail });
    return from
      ? { ...m, calendarInvite: eventInvite(event, r, from, m.paragraphs.join('\n\n')) }
      : m;
  });
  return { messages };
}

export interface DeliveryResult {
  ok: boolean;
  /** Emails that reached the provider (people skipped for a bounce or spam report aside). */
  delivered: number;
  suppressed: number;
  /** Addresses not reached when sending stopped half-way. */
  unreached: string[];
  error?: string;
}

/**
 * Sends a saved row now (status "sending" or "scheduled") and records the outcome on it: "sent"
 * with the count, or "failed" with the reason.
 */
export async function deliverEventEmail(row: EventEmailRow, event: Event): Promise<DeliveryResult> {
  const db = getDb();
  const fail = async (error: string, delivered = 0): Promise<DeliveryResult> => {
    await db
      .update(eventEmails)
      .set({ status: 'failed', error, recipients: delivered })
      .where(eq(eventEmails.id, row.id));
    return { ok: false, delivered, suppressed: 0, unreached: [], error };
  };
  if (event.status === 'cancelled') return fail('The event is cancelled.');
  const to = await recipientsNow(event.id, row.audience);
  if (!to.length) return fail('Nobody to send to: this audience has no one with an email address.');
  const { messages, problem } = await eventEmailMessages(event, row, to);
  if (problem) return fail(problem);
  const res = await sendEmailBatch(messages);
  const delivered = res.sent - res.suppressed;
  const unreached = res.ok ? [] : to.slice(res.sent).map((r) => r.email);
  if (res.ok || delivered > 0) {
    await audit(row.sentBy, 'email_registrants', 'event', event.id, null, {
      emailId: row.id,
      audience: row.audience,
      subject: row.subject,
      recipients: delivered,
      ...(row.kind === 'join-link' ? { joinLink: true } : {}),
      ...(row.calendar ? { calendar: true } : {}),
    });
  }
  if (!res.ok) {
    const error = res.sent
      ? `Sending stopped after ${res.sent} of ${to.length} emails (${res.error ?? 'email service error'}).`
      : `The email service refused the message (${res.error ?? 'unknown error'}).`;
    await fail(error, delivered);
    return { ok: false, delivered, suppressed: res.suppressed, unreached, error };
  }
  await db
    .update(eventEmails)
    .set({ status: 'sent', recipients: delivered, error: null })
    .where(eq(eventEmails.id, row.id));
  return { ok: true, delivered, suppressed: res.suppressed, unreached: [] };
}

/** Saves a join-link email for an event: sent now, or waiting for its time. */
export async function queueJoinLinkEmail(
  event: Event,
  opts: { when: 'now' | 'later'; sendAt: Date | null; calendar: boolean; actor: string },
) {
  const [row] = await getDb()
    .insert(eventEmails)
    .values({
      eventId: event.id,
      kind: 'join-link',
      audience: 'registered',
      subject: 'Link to join',
      body: '',
      recipients: 0,
      sentBy: opts.actor,
      status: opts.when === 'now' ? 'sending' : 'scheduled',
      sendAt: opts.when === 'later' ? opts.sendAt : null,
      calendar: opts.calendar,
    })
    .returning();
  if (opts.when === 'later')
    await audit(opts.actor, 'schedule_registrants_email', 'event', event.id, null, {
      emailId: row!.id,
      subject: 'Link to join',
      sendAt: opts.sendAt?.toISOString(),
    });
  return row!;
}

/**
 * Cron, every 5 minutes: sends the scheduled emails whose time has come. Each row is claimed
 * (scheduled -> sending) before sending, so two runs never send the same one.
 */
export async function runScheduledEventEmails(now: Date) {
  const db = getDb();
  const due = await db
    .select()
    .from(eventEmails)
    .where(and(eq(eventEmails.status, 'scheduled'), lte(eventEmails.sendAt, now)))
    .orderBy(eventEmails.sendAt);
  const results: Record<number, string> = {};
  for (const row of due) {
    const claimed = await db
      .update(eventEmails)
      .set({ status: 'sending' })
      .where(and(eq(eventEmails.id, row.id), eq(eventEmails.status, 'scheduled')))
      .returning({ id: eventEmails.id });
    if (!claimed.length) continue;
    const [event] = await db.select().from(events).where(eq(events.id, row.eventId));
    if (!event) continue;
    const res = await deliverEventEmail({ ...row, status: 'sending' }, event);
    results[row.id] = res.ok ? `sent ${res.delivered}` : `failed: ${res.error}`;
  }
  return results;
}

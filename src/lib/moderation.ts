import { z } from 'zod';
import { moderationQueue } from './cron-directory';
import { approveListing, audit, orgById, rejectListing } from './orgs';
import { decideChange, decideClaim, decideMembership } from './admin';
import { CATEGORIES } from './directory';
import type { Organisation } from '../db/schema';
import { blockSender, matchesPattern, senderPattern } from './blocked-senders';
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { organisations } from '../db/schema';

export type ReviewKind = 'listing' | 'change' | 'claim' | 'membership';

export interface ReviewItem {
  kind: ReviewKind;
  id: number;
  org: Organisation;
  at: Date;
  title: string;
  /** "Label: value" rows describing the request. */
  details: [string, string][];
  /** For a change request: field, current value, requested value. */
  diff?: [string, string, string][];
  /** Who sent the request (the addresses a block applies to). */
  emails: string[];
}

const show = (v: unknown) =>
  v === null || v === undefined || v === ''
    ? '–'
    : Array.isArray(v)
      ? v.join(', ') || '–'
      : String(v);

/** Everything waiting for a moderator, oldest first; only one organisation's when orgId is set. */
export async function reviewItems(orgId?: number): Promise<ReviewItem[]> {
  const q = await moderationQueue();
  const items: ReviewItem[] = [
    ...q.pendingOrgs.map((o) => ({
      kind: 'listing' as const,
      id: o.id,
      org: o,
      at: o.submittedAt ?? o.updatedAt,
      title: `New listing: ${o.name}`,
      emails: o.ownerEmails,
      details: [
        ['Category', CATEGORIES[o.category].label],
        ['Website', show(o.website)],
        ['Pitch', show(o.pitch)],
        [
          'Submitted by',
          o.ownerName ? `${o.ownerName} (${show(o.ownerEmails)})` : show(o.ownerEmails),
        ],
      ] as [string, string][],
    })),
    ...q.changes.map(({ change, org }) => ({
      kind: 'change' as const,
      id: change.id,
      org,
      at: change.createdAt,
      title: `Change to ${org.name}`,
      emails: [change.email],
      details: [['Asked by', change.email]] as [string, string][],
      diff: Object.entries(change.changes).map(
        ([k, v]) =>
          [k, show((org as unknown as Record<string, unknown>)[k]), show(v)] as [
            string,
            string,
            string,
          ],
      ),
    })),
    ...q.pendingClaims.map(({ claim, org }) => ({
      kind: 'claim' as const,
      id: claim.id,
      org,
      at: claim.createdAt,
      title: `Claim for ${org.name}`,
      emails: [claim.email],
      details: [
        ['Name', `${claim.name ?? '–'} (${claim.role ?? 'no role'})`],
        ['Email', claim.email],
        [
          'Email domain',
          claim.domainMatches
            ? 'matches the website'
            : `does NOT match the website (${org.website ?? 'none'})`,
        ],
        [
          'Current owners',
          org.ownerEmails.length
            ? `${org.ownerName ? `${org.ownerName}, ` : ''}${org.ownerEmails.join(', ')}`
            : 'unclaimed',
        ],
      ] as [string, string][],
    })),
    ...q.applications.map(({ app, org }) => ({
      kind: 'membership' as const,
      id: app.id,
      org,
      at: app.createdAt,
      title: `Company membership: ${org.name}`,
      emails: [app.email],
      details: [
        ['Contact', `${app.contactName} (${app.contactRole ?? '–'})`],
        ['Email', app.email],
        ['Motivation', app.motivation],
      ] as [string, string][],
    })),
  ];
  return items
    .filter((it) => orgId === undefined || it.org.id === orgId)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

export const DecisionForm = z.object({
  action: z.enum(['approve', 'reject']),
  kind: z.enum(['listing', 'change', 'claim', 'membership']),
  id: z.coerce.number().int(),
  reason: z.string().max(2000).optional().default(''),
  /** On reject: also block the sender's address or whole domain (no email is sent then). */
  block: z.enum(['none', 'address', 'domain']).optional().default('none'),
});

/** Reason saved on requests rejected because their sender is blocked (nobody is emailed). */
export const BLOCKED_REASON = 'Sender blocked as spam.';

async function rejectOne(
  kind: ReviewKind,
  id: number,
  reason: string,
  actor: string,
  notify: boolean,
) {
  if (kind === 'listing') {
    const org = await orgById(id);
    if (org?.status === 'pending' || (!notify && org?.status === 'unverified'))
      await rejectListing(org, reason, actor, notify);
  } else if (kind === 'change') await decideChange(id, false, reason, actor, notify);
  else if (kind === 'claim') await decideClaim(id, false, reason, actor, notify);
  else await decideMembership(id, false, reason, actor, notify);
}

/**
 * Approves or rejects one request (emails the person). Returns an error message, or null.
 * Rejecting with a block adds the address or domain to the blocked senders, emails nobody, and
 * also rejects the other open requests from the same sender (unverified listings included).
 */
export async function decide(input: z.infer<typeof DecisionForm>, actor: string) {
  const { action, kind, id, block } = input;
  const reason = input.reason.trim();
  const approve = action === 'approve';
  if (!approve && block !== 'none') {
    const queue = await reviewItems();
    const item = queue.find((it) => it.kind === kind && it.id === id);
    if (!item) return null;
    const patterns = [
      ...new Set(item.emails.map((e) => senderPattern(e, block)).filter((p) => p !== null)),
    ];
    if (!patterns.length) return 'This request has no email address to block.';
    for (const p of patterns) {
      await blockSender(p, actor);
      await audit(actor, 'block_sender', 'settings', null, null, { pattern: p });
    }
    const why = reason || BLOCKED_REASON;
    const fromSender = (emails: string[]) =>
      emails.some((e) => patterns.some((p) => matchesPattern(e, p)));
    for (const it of queue.filter((q) => fromSender(q.emails)))
      await rejectOne(it.kind, it.id, why, actor, false);
    // Listings still waiting for their email confirmation never reach the queue.
    const unverified = await getDb()
      .select()
      .from(organisations)
      .where(eq(organisations.status, 'unverified'));
    for (const o of unverified.filter((o) => fromSender(o.ownerEmails)))
      await rejectOne('listing', o.id, why, actor, false);
    return null;
  }
  if (!approve && reason.length < 5) {
    return 'Write a short reason when you reject. It is emailed to the person.';
  }
  if (kind === 'listing') {
    const org = await orgById(id);
    if (org?.status === 'pending') {
      if (approve) await approveListing(org, actor);
      else await rejectListing(org, reason, actor);
    }
  } else if (kind === 'change') await decideChange(id, approve, reason, actor);
  else if (kind === 'claim') await decideClaim(id, approve, reason, actor);
  else await decideMembership(id, approve, reason, actor);
  return null;
}

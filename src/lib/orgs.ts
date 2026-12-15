import { z } from 'zod';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { auditLog, organisations, type Organisation } from '../db/schema';
import {
  CATEGORY_KEYS,
  SECTORS,
  STAGES,
  partnerGroupList,
  type PartnerGroupRow,
} from './directory';
import { email, optionalText, optionalUrl, personName, personalEmail } from './forms';
import { getSettings, type Settings } from './settings';
import { sendEmail } from './email';
import { renderTemplate } from './email-templates';
import { issueToken } from './tokens';
import { renewalDates } from './lifecycle';
import { formatDate } from './format';

/** Fields an owner can edit (submit and manage forms). */
export const OrgFields = z.object({
  name: z.string().min(2, 'Enter the organisation name.').max(120),
  category: z.enum(CATEGORY_KEYS as [string, ...string[]], { error: 'Choose a category.' }),
  pitch: z.string().min(10, 'Write a one-line pitch (10 characters or more).').max(160),
  descriptionMd: z.string().max(4000).optional().default(''),
  website: optionalUrl(),
  linkedin: optionalUrl(),
  foundedYear: z
    .union([
      z.literal(''),
      z.coerce
        .number({ error: 'Enter a year, like 2019.' })
        .int('Enter a year, like 2019.')
        .min(1800, 'Enter a year from 1800 on.')
        // Checked per request: in Workers the clock reads 1970 while modules load, so a
        // `.max(new Date().getFullYear())` here would freeze the limit at 1970.
        .refine((y) => y <= new Date().getFullYear(), 'The founding year cannot be in the future.'),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  sectors: z.array(z.enum(SECTORS)).max(3, 'Pick up to 3 sectors.').default([]),
  stage: z
    .union([z.literal(''), z.enum(STAGES)])
    .optional()
    .transform((v) => v || null),
  teamSize: optionalText(40),
  hiring: z.boolean().optional().default(false),
  raising: z.boolean().optional().default(false),
  ticketSize: optionalText(80),
  frenchLink: optionalText(200),
  publicEmail: z
    .union([z.literal(''), email])
    .optional()
    .transform((v) => v || null),
});

export const SubmitSchema = OrgFields.extend({
  ownerFirstName: personName('Enter your first name.'),
  ownerLastName: personName('Enter your family name.'),
  ownerEmail: personalEmail,
  consentPublish: z.literal(true, { error: 'You need to agree to publication.' }),
  consentReconfirm: z.literal(true, { error: 'You need to agree to the yearly reconfirmation.' }),
});

/** Changes to these fields wait for a moderator; the rest publish at once. */
export const REVIEWED_FIELDS = ['name', 'category', 'logoKey', 'website'] as const;

export const ORG_ARRAY_FIELDS = ['sectors'];

/** "Somchai Jaidee": the owner's name as saved on the listing. */
export const fullName = (first: string, last: string) => `${first.trim()} ${last.trim()}`.trim();

import { siteUrl } from './site';
export { siteUrl };

export async function orgBySlug(slug: string) {
  const [o] = await getDb()
    .select()
    .from(organisations)
    .where(eq(organisations.slug, slug))
    .limit(1);
  return o ?? null;
}

export async function orgById(id: number) {
  const [o] = await getDb().select().from(organisations).where(eq(organisations.id, id)).limit(1);
  return o ?? null;
}

export async function orgsOwnedBy(addr: string) {
  return getDb()
    .select()
    .from(organisations)
    .where(
      and(
        sql`exists (select 1 from json_each(${organisations.ownerEmails}) where value = ${addr.toLowerCase()})`,
        notInArray(organisations.status, ['unverified', 'rejected']),
      ),
    );
}

export async function uniqueSlug(base: string) {
  let slug = base || 'organisation';
  for (let i = 2; await orgBySlug(slug); i++) slug = `${base}-${i}`;
  return slug;
}

export async function audit(
  actor: string,
  action: string,
  entity: string,
  entityId: number | null,
  before?: unknown,
  after?: unknown,
) {
  await getDb()
    .insert(auditLog)
    .values({ actor, action, entity, entityId, before: before ?? null, after: after ?? null });
}

/** The team's private note on a listing (Ecosystem > All listings and the listing's page). */
export const OrgNotesForm = z.object({
  id: z.coerce.number().int().positive(),
  adminNotes: z
    .string()
    .trim()
    .max(4000)
    .transform((s) => s || null),
});

export async function saveOrgNotes({ id, adminNotes }: z.infer<typeof OrgNotesForm>) {
  await getDb()
    .update(organisations)
    .set({ adminNotes, updatedAt: new Date() })
    .where(eq(organisations.id, id));
}

/** A partner group's key (checked against the saved groups by checkPartnerGroup). */
export const partnerKey = z.string().regex(/^[a-z0-9-]{1,40}$/, 'Choose a partner group.');

/** The current partner groups (Admin > Ecosystem > Partners, else the defaults). */
export async function getPartnerGroups() {
  return partnerGroupList((await getSettings()).partnerGroups);
}

/** An error when `key` is not one of the current groups (it was removed meanwhile). */
export async function checkPartnerGroup(key: string | null) {
  if (!key) return null;
  return (await getPartnerGroups()).some((g) => g.key === key)
    ? null
    : 'That partner group no longer exists.';
}

/** The partner group editor of Ecosystem > Partners: parallel arrays, one entry per row. */
export const PartnerGroupsForm = z.object({
  groupKey: z.array(z.union([z.literal(''), partnerKey])).max(50),
  groupLabel: z.array(z.string().max(60)).max(50),
  groupBlurb: z.array(z.string().max(200)).max(50),
  groupPosition: z.array(z.coerce.number().int().min(0).max(999)).max(50),
  groupRemove: z.array(partnerKey).max(50),
});

/** The editor's rows sorted by the position typed (ties keep the order shown). */
export function partnerGroupRows(f: z.infer<typeof PartnerGroupsForm>): PartnerGroupRow[] {
  const removed = new Set(f.groupRemove);
  return f.groupKey
    .map((key, i) => ({
      key,
      label: f.groupLabel[i] ?? '',
      blurb: f.groupBlurb[i] ?? '',
      remove: !!key && removed.has(key),
      position: f.groupPosition[i] ?? i,
      i,
    }))
    .sort((a, b) => a.position - b.position || a.i - b.i)
    .map(({ key, label, blurb, remove }) => ({ key, label, blurb, remove }));
}

/** One partner row of Ecosystem > Partners: its group (empty = no longer a partner), order, Home. */
export const PartnerForm = z.object({
  id: z.coerce.number().int().positive(),
  partnerType: z
    .union([z.literal(''), partnerKey])
    .optional()
    .transform((v) => v || null),
  partnerOrder: z.coerce.number().int().min(0).max(999).default(0),
  partnerHome: z
    .literal('on')
    .optional()
    .transform((v) => v === 'on'),
});

export async function savePartner(
  { id, partnerType, partnerOrder, partnerHome }: z.infer<typeof PartnerForm>,
  actor: string,
) {
  const before = await orgById(id);
  if (!before) return;
  const after = { partnerType, partnerOrder, partnerHome: !!partnerType && partnerHome };
  await getDb()
    .update(organisations)
    .set({ ...after, updatedAt: new Date() })
    .where(eq(organisations.id, id));
  await audit(
    actor,
    'partner',
    'organisation',
    id,
    {
      partnerType: before.partnerType,
      partnerOrder: before.partnerOrder,
      partnerHome: before.partnerHome,
    },
    after,
  );
}

/**
 * Who gets the admin emails (contact form messages, new members, directory requests and the
 * Monday summary): Settings > Admin notifications (stored as moderatorEmails), else the contact
 * email.
 */
export async function adminNotifyEmails(s?: Settings) {
  s ??= await getSettings();
  return s.moderatorEmails.length ? s.moderatorEmails : [s.contactEmail];
}

/** Public JSON shape for the directory island (never includes owner emails). */
export function publicOrg(o: Organisation) {
  return {
    slug: o.slug,
    name: o.name,
    pitch: o.pitch,
    category: o.category,
    sectors: o.sectors,
    stage: o.stage,
    hiring: o.hiring,
    raising: o.raising,
    badges: o.badges,
    member: o.memberStatus === 'member',
    partner: !!o.partnerType,
    logoKey: o.logoKey,
  };
}

export function emailDomainMatches(addr: string, website: string | null) {
  if (!website) return false;
  try {
    const host = new URL(website).hostname.replace(/^www\./, '').toLowerCase();
    const domain = addr.split('@')[1]?.toLowerCase() ?? '';
    return domain === host || domain.endsWith(`.${host}`) || host.endsWith(`.${domain}`);
  } catch {
    return false;
  }
}

// ---------- state transitions ----------

export async function approveListing(org: Organisation, actor: string, now = new Date()) {
  const { confirmedAt, renewalDueAt } = renewalDates(now);
  await getDb()
    .update(organisations)
    .set({
      status: 'published',
      confirmedAt,
      renewalDueAt,
      expiredAt: null,
      rejectionReason: null,
      updatedAt: now,
    })
    .where(eq(organisations.id, org.id));
  await audit(
    actor,
    'approve',
    'organisation',
    org.id,
    { status: org.status },
    { status: 'published' },
  );
  const w = await renderTemplate('directory.listing-approved', { org: org.name });
  for (const owner of org.ownerEmails) {
    const manage = await issueToken('confirm', owner, { orgId: org.id });
    await sendEmail({
      to: owner,
      subject: w.subject,
      campaign: w.campaign,
      paragraphs: w.paragraphs,
      bodyHtml: w.bodyHtml,
      action: { label: w.buttonLabel, url: siteUrl(`/ecosystem/${org.slug}`) },
      links: [
        { label: 'Update your listing', url: siteUrl('/ecosystem/manage') },
        { label: 'Confirm it is accurate', url: siteUrl(`/ecosystem/confirm?token=${manage}`) },
      ],
    });
  }
}

export async function rejectListing(
  org: Organisation,
  reason: string,
  actor: string,
  notify = true,
) {
  await getDb()
    .update(organisations)
    .set({ status: 'rejected', rejectionReason: reason, updatedAt: new Date() })
    .where(eq(organisations.id, org.id));
  await audit(
    actor,
    'reject',
    'organisation',
    org.id,
    { status: org.status },
    { status: 'rejected', reason },
  );
  if (notify && org.ownerEmails.length) {
    const w = await renderTemplate('directory.listing-rejected', { org: org.name, reason });
    await sendEmail({
      to: org.ownerEmails,
      subject: w.subject,
      campaign: w.campaign,
      paragraphs: w.paragraphs,
      bodyHtml: w.bodyHtml,
      action: { label: w.buttonLabel, url: siteUrl('/ecosystem/submit') },
    });
  }
}

/** Owner confirms the listing is accurate: resets the yearly cycle and reactivates if expired. */
export async function confirmListing(org: Organisation, by: string, now = new Date()) {
  const { confirmedAt, renewalDueAt } = renewalDates(now);
  const reactivate = org.status === 'expired';
  await getDb()
    .update(organisations)
    .set({
      confirmedAt,
      renewalDueAt,
      status: reactivate ? 'published' : org.status,
      expiredAt: null,
      memberStatus: org.memberStatus === 'lapsed' ? 'member' : org.memberStatus,
      updatedAt: now,
    })
    .where(eq(organisations.id, org.id));
  await audit(by, reactivate ? 'reactivate' : 'confirm', 'organisation', org.id, null, {
    renewalDueAt: renewalDueAt.toISOString(),
  });
  return { renewalDueAt, reactivated: reactivate };
}

export async function sendManageLinks(addr: string) {
  const owned = await orgsOwnedBy(addr);
  if (!owned.length) return;
  const token = await issueToken('manage', addr);
  const w = await renderTemplate('directory.manage-link', {
    listings: owned.length === 1 ? owned[0]!.name : `your ${owned.length} listings`,
  });
  await sendEmail({
    to: addr,
    subject: w.subject,
    campaign: w.campaign,
    paragraphs: w.paragraphs,
    bodyHtml: w.bodyHtml,
    action: { label: w.buttonLabel, url: siteUrl(`/ecosystem/manage/${token}`) },
  });
}

export async function sendRenewalReminder(org: Organisation, offset: number) {
  const due = org.renewalDueAt ? formatDate(org.renewalDueAt) : 'soon';
  const w = await renderTemplate(
    offset === 0 ? 'directory.renewal-today' : 'directory.renewal-reminder',
    { org: org.name, due },
  );
  for (const owner of org.ownerEmails) {
    const token = await issueToken('confirm', owner, { orgId: org.id });
    await sendEmail({
      to: owner,
      subject: w.subject,
      campaign: w.campaign,
      paragraphs: w.paragraphs,
      bodyHtml: w.bodyHtml,
      action: {
        label: w.buttonLabel,
        url: siteUrl(`/ecosystem/confirm?token=${token}`),
      },
      links: [
        { label: 'Update it first', url: siteUrl('/ecosystem/manage') },
        { label: 'See the listing', url: siteUrl(`/ecosystem/${org.slug}`) },
      ],
    });
  }
}

export async function sendExpiredNotice(org: Organisation) {
  const w = await renderTemplate('directory.hidden', { org: org.name });
  for (const owner of org.ownerEmails) {
    const token = await issueToken('confirm', owner, { orgId: org.id });
    await sendEmail({
      to: owner,
      subject: w.subject,
      campaign: w.campaign,
      paragraphs: w.paragraphs,
      bodyHtml: w.bodyHtml,
      action: {
        label: w.buttonLabel,
        url: siteUrl(`/ecosystem/confirm?token=${token}`),
      },
    });
  }
}

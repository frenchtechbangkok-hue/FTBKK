import { env } from 'cloudflare:workers';
import { suppressedAmong, suppressedEmails } from './email-suppressions';
import { sesSend, sesSendMany, type MimeMessage, type SesConfig } from './ses';
import { emailEnv, type EmailEnv } from './email-setup';
import { OTHER_CAMPAIGN, siteHosts, tagHtmlLinks, tagTextLinks } from './email-links';
import { siteOrigin } from './site';

export interface EmailAttachment {
  filename: string;
  content: string; // base64
  contentType?: string;
  /** Set to show the attachment inline: <img src="cid:…">. */
  contentId?: string;
}

export interface EmailMessage {
  to: string | string[];
  subject: string;
  /** Short paragraphs (plain text, no HTML; a line break shows as one). */
  paragraphs: string[];
  /**
   * Ready-made HTML for the body, used instead of the paragraphs in the HTML version (Markdown
   * messages, already sanitised and inline-styled by emailMarkdown); the paragraphs still make
   * the plain-text version.
   */
  bodyHtml?: string;
  /** A row of one-click choices, such as a 1 to 5 rating, shown before the button. */
  choices?: {
    question: string;
    options: { label: string; url: string; title?: string }[];
    hint?: string;
  };
  /** Optional call-to-action button. */
  action?: { label: string; url: string };
  /** Extra rows rendered as "Label: value" (event date, venue…). */
  details?: [string, string][];
  /** A row of logos (hosts, sponsors) under the details: absolute image URLs, alt = name. */
  logos?: { src: string; alt: string; url?: string }[];
  /** Optional secondary links under the button. */
  links?: { label: string; url: string }[];
  footer?: string;
  /** The person's "Manage or delete my data" page (/my-data?token=…), linked in the footer. */
  dataUrl?: string;
  /** Event ticket: QR code (an inline attachment with this content id) and its code. */
  ticket?: { code: string; qrCid: string; url: string };
  /** A picture shown where a ticket would be (an online event's cover): absolute URL, alt text. */
  cover?: { src: string; alt: string; url?: string };
  replyTo?: string;
  attachments?: EmailAttachment[];
  /**
   * A calendar invitation (iCalendar text with METHOD:REQUEST, from eventIcs with `invite`):
   * Outlook and Gmail show the email as a meeting invite and add it to the calendar.
   */
  calendarInvite?: string;
  /**
   * Which email this is, for Reports > Website traffic: the template key ("member.welcome"),
   * "event-<slug>" or "community-<subject>". Links to the site get it as utm_campaign
   * (src/lib/email-links.ts). Empty = "other".
   */
  campaign?: string;
  /**
   * Which service sends it (Admin > Email delivery): set by newsletters; otherwise read from the
   * campaign (emailKindOf).
   */
  kind?: EmailKind;
  /** The preview line mail apps show after the subject (hidden in the email itself). */
  preheader?: string;
  /** A small link above the content, such as "View in your browser". */
  topLink?: { label: string; url: string };
  /** Small links in the footer, such as "Unsubscribe". */
  footerLinks?: { label: string; url: string }[];
  /** Extra email headers (List-Unsubscribe). */
  headers?: Record<string, string>;
}

/**
 * The campaign as a provider tag (SES and Resend allow letters, digits, _ and -): sent with every
 * email so the provider's events say which email they are about (email_messages.campaign).
 */
export const campaignTag = (c: string | undefined) =>
  (c || OTHER_CAMPAIGN).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 200);

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Label of the footer link to the person's /my-data page. */
export const DATA_LINK_LABEL = 'Manage or delete my data';

/**
 * One branded template for every email on the site (HTML + plain text). Links to the public site
 * get the email's tags so its visits show in Reports > Website traffic (src/lib/email-links.ts).
 */
export function renderEmail(m: EmailMessage) {
  const { html, text } = renderUntagged(m);
  const hosts = siteHosts(siteOrigin().host);
  const campaign = m.campaign || OTHER_CAMPAIGN;
  return { html: tagHtmlLinks(html, campaign, hosts), text: tagTextLinks(text, campaign, hosts) };
}

function renderUntagged(m: EmailMessage) {
  // Inline copies of the theme tokens (src/styles/global.css): email clients ignore stylesheets.
  const navy = '#160b47';
  const brand = '#d6223d';
  const details = m.details?.length
    ? `<table role="presentation" style="margin:16px 0;border-collapse:collapse">${m.details
        .map(
          ([k, v]) =>
            `<tr><td style="padding:4px 12px 4px 0;color:#5c5a73;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;color:#1a1530">${esc(v)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const logos = m.logos?.length
    ? `<p style="margin:0 0 16px">${m.logos
        .map((l) => {
          const img = `<img src="${esc(l.src)}" alt="${esc(l.alt)}" height="40" style="height:40px;width:auto;max-width:140px;vertical-align:middle;border:0;margin:0 16px 8px 0">`;
          return l.url ? `<a href="${esc(l.url)}">${img}</a>` : img;
        })
        .join('')}</p>`
    : '';
  const choices = m.choices
    ? `<p style="margin:20px 0 8px;font-weight:600;color:${navy}">${esc(m.choices.question)}</p>
<table role="presentation" style="border-collapse:separate;border-spacing:0 0"><tr>${m.choices.options
        .map(
          (o) =>
            `<td style="padding:0 8px 0 0"><a href="${esc(o.url)}"${o.title ? ` title="${esc(o.title)}"` : ''} style="display:inline-block;width:44px;height:44px;line-height:44px;text-align:center;border:2px solid ${navy};border-radius:10px;color:${navy};font-weight:700;font-size:18px;text-decoration:none">${esc(o.label)}</a></td>`,
        )
        .join('')}</tr></table>${
        m.choices.hint
          ? `<p style="margin:8px 0 0;font-size:13px;color:#5c5a73">${esc(m.choices.hint)}</p>`
          : ''
      }`
    : '';
  const button = m.action
    ? `<p style="margin:24px 0"><a href="${esc(m.action.url)}" style="background:${brand};color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600;display:inline-block">${esc(m.action.label)}</a></p>`
    : '';
  const links = m.links?.length
    ? `<p style="margin:8px 0;font-size:14px">${m.links
        .map((l) => `<a href="${esc(l.url)}" style="color:#0062ff">${esc(l.label)}</a>`)
        .join(' &nbsp;·&nbsp; ')}</p>`
    : '';
  const ticket = m.ticket
    ? `<table role="presentation" style="margin:20px 0;border:1px solid #e0dfe8;border-radius:12px;width:100%"><tr><td align="center" style="padding:20px">
<p style="margin:0 0 8px;font-size:13px;letter-spacing:.08em;color:#5c5a73;text-transform:uppercase">Your ticket</p>
<img src="cid:${esc(m.ticket.qrCid)}" width="200" height="200" alt="QR code for ticket ${esc(m.ticket.code)}" style="display:block;width:200px;height:200px">
<p style="margin:8px 0 0;font-family:'Courier New',monospace;font-size:22px;font-weight:700;letter-spacing:.12em;color:${navy}">${esc(m.ticket.code)}</p>
<p style="margin:8px 0 0;font-size:13px;color:#5c5a73">Show it at the entrance. <a href="${esc(m.ticket.url)}" style="color:#0062ff">Open it on your phone</a></p>
</td></tr></table>`
    : '';
  const coverImg = m.cover
    ? `<img src="${esc(m.cover.src)}" width="504" alt="${esc(m.cover.alt)}" style="display:block;width:100%;max-width:504px;height:auto;border:0;border-radius:12px">`
    : '';
  const cover = m.cover
    ? `<p style="margin:20px 0">${m.cover.url ? `<a href="${esc(m.cover.url)}">${coverImg}</a>` : coverImg}</p>`
    : '';
  const preheader = m.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f5f5f5">${esc(m.preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>`
    : '';
  const topLink = m.topLink
    ? `<tr><td style="padding:0 0 8px;text-align:center;font-size:12px;color:#5c5a73"><a href="${esc(m.topLink.url)}" style="color:#5c5a73;text-decoration:underline">${esc(m.topLink.label)}</a></td></tr>`
    : '';
  const footerLinks = (m.footerLinks ?? [])
    .map(
      (l) =>
        `<br><a href="${esc(l.url)}" style="color:#5c5a73;text-decoration:underline">${esc(l.label)}</a>`,
    )
    .join('');
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif">
${preheader}<table role="presentation" width="100%" style="background:#f5f5f5;padding:24px 0"><tr><td align="center">
${topLink ? `<table role="presentation" width="560" style="max-width:560px;width:100%">${topLink}</table>` : ''}
<table role="presentation" width="560" style="max-width:560px;width:100%;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${navy};padding:20px 28px;color:#fff;font-weight:700;font-size:18px">La French Tech Bangkok</td></tr>
<tr><td style="padding:28px;color:#1a1530;font-size:16px;line-height:1.6">
${m.bodyHtml ?? m.paragraphs.map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}
${details}${logos}${ticket}${cover}${choices}${button}${links}
</td></tr>
<tr><td style="padding:16px 28px;background:#f5f5f5;color:#5c5a73;font-size:12px">${esc(m.footer ?? 'La French Tech Bangkok · a volunteer-run community · french-tech-bangkok.com')}${
    m.dataUrl
      ? `<br><a href="${esc(m.dataUrl)}" style="color:#5c5a73;text-decoration:underline">${DATA_LINK_LABEL}</a>`
      : ''
  }${footerLinks}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    ...m.paragraphs,
    ...(m.details ?? []).map(([k, v]) => `${k}: ${v}`),
    ...(m.ticket
      ? [`Your ticket: ${m.ticket.code} (show it at the entrance): ${m.ticket.url}`]
      : []),
    ...(m.choices
      ? [
          [
            `${m.choices.question}${m.choices.hint ? ` (${m.choices.hint})` : ''}:`,
            ...m.choices.options.map((o) => `${o.title ?? o.label}: ${o.url}`),
          ].join('\n'),
        ]
      : []),
    ...(m.action ? [`${m.action.label}: ${m.action.url}`] : []),
    ...(m.links ?? []).map((l) => `${l.label}: ${l.url}`),
    '',
    '--',
    m.footer ?? 'La French Tech Bangkok',
    ...(m.dataUrl ? [`${DATA_LINK_LABEL}: ${m.dataUrl}`] : []),
    ...(m.footerLinks ?? []).map((l) => `${l.label}: ${l.url}`),
  ].join('\n\n');
  return { html, text };
}

// ---------- sending: Resend or Amazon SES (Admin > Email delivery, else EMAIL_PROVIDER) ----------

export type EmailProvider = 'resend' | 'ses';
export const PROVIDER_NAMES: Record<EmailProvider, string> = {
  resend: 'Resend',
  ses: 'Amazon SES',
};

/** EMAIL_PROVIDER in wrangler.jsonc ("resend" by default): used until a service is chosen in the admin. */
export const defaultEmailProvider = (): EmailProvider =>
  env.EMAIL_PROVIDER === 'ses' ? 'ses' : 'resend';

/**
 * The four kinds of email, each sent through its own service (Admin > Email delivery):
 * automatic emails to one person (registrations, tickets, confirmations, notifications), bulk
 * automatic emails (the same message to many people at once, see BULK_CAMPAIGNS), emails the
 * team writes to a list (Email the community, an event's attendees) and newsletters.
 */
export type EmailKind = 'transactional' | 'bulk' | 'community' | 'newsletter';
export const EMAIL_KINDS: EmailKind[] = ['transactional', 'bulk', 'community', 'newsletter'];
export const EMAIL_KIND_NAMES: Record<EmailKind, string> = {
  transactional: 'Automatic emails',
  bulk: 'Bulk automatic emails',
  community: 'Community emails',
  newsletter: 'Newsletters',
};

/**
 * The automatic emails sent to many people at once (their template keys): the reminder the day
 * before an event, the feedback request the day after, the notice when an event is cancelled and
 * Contacts > Invite to join.
 */
export const BULK_CAMPAIGNS = [
  'event.reminder',
  'event.join-link',
  'event.feedback',
  'event.cancelled',
  'member.claim',
];

/** The kind of an email, from its campaign unless it says (newsletter-3, community-…, event-…). */
export function emailKindOf(m: Pick<EmailMessage, 'campaign' | 'kind'>): EmailKind {
  if (m.kind) return m.kind;
  const c = m.campaign ?? '';
  if (BULK_CAMPAIGNS.includes(c)) return 'bulk';
  if (c.startsWith('newsletter-')) return 'newsletter';
  if (c.startsWith('community-') || c.startsWith('event-')) return 'community';
  return 'transactional';
}

const isProvider = (v: unknown): v is EmailProvider => v === 'resend' || v === 'ses';

/** The services chosen in Admin > Email delivery (settings emailProvider and emailProviders). */
async function chosenProviders() {
  const out: {
    main: unknown;
    byKind: Partial<Record<EmailKind, unknown>>;
    /** Automatic fallback to the other service (on unless switched off). */
    fallback: boolean;
  } = { main: null, byKind: {}, fallback: true };
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM settings WHERE key IN ('emailProvider', 'emailProviders', 'emailFallback')",
    ).all<{ key: string; value: string }>();
    for (const r of results) {
      const v: unknown = JSON.parse(r.value);
      if (r.key === 'emailProvider') out.main = v;
      else if (r.key === 'emailFallback') out.fallback = v !== false;
      else if (v && typeof v === 'object') out.byKind = v as typeof out.byKind;
    }
  } catch {
    // No database (tests) or table not migrated yet.
  }
  return out;
}

/**
 * The provider an email goes through. Automatic emails: the service chosen in Admin > Email
 * delivery (settings key `emailProvider`), else EMAIL_PROVIDER. Bulk automatic emails, community
 * emails and newsletters: their own choice (`emailProviders`), else the same as automatic emails. A chosen service whose
 * key was removed falls back too.
 */
export async function emailProvider(
  e?: EmailEnv,
  kind: EmailKind = 'transactional',
): Promise<EmailProvider> {
  const { main, byKind } = await chosenProviders();
  const own = kind === 'transactional' ? null : byKind[kind];
  if (isProvider(own) && (await providerReady(own, e))) return own;
  if (isProvider(main) && (await providerReady(main, e))) return main;
  return defaultEmailProvider();
}

/** The service of each kind of email, for Admin > Email delivery and the reports. */
export async function emailProviders(e?: EmailEnv): Promise<Record<EmailKind, EmailProvider>> {
  const all = await Promise.all(EMAIL_KINDS.map((k) => emailProvider(e, k)));
  return Object.fromEntries(EMAIL_KINDS.map((k, i) => [k, all[i]!])) as Record<
    EmailKind,
    EmailProvider
  >;
}

/**
 * The plan's caps: EMAIL_DAILY_LIMIT and EMAIL_MONTHLY_LIMIT are Resend's free plan (100 a day,
 * 3,000 a month), so they only count while Resend sends. 0 = no cap.
 */
export const providerLimits = async (p: EmailProvider, e?: EmailEnv) => {
  if (p !== 'resend') return { daily: 0, monthly: 0 };
  const v = e ?? (await emailEnv());
  return {
    daily: Number(v.EMAIL_DAILY_LIMIT || 0) || 0,
    monthly: Number(v.EMAIL_MONTHLY_LIMIT || 0) || 0,
  };
};

const sesConfig = (e: EmailEnv): SesConfig | null =>
  e.AWS_SES_ACCESS_KEY_ID && e.AWS_SES_SECRET_ACCESS_KEY
    ? {
        accessKeyId: e.AWS_SES_ACCESS_KEY_ID,
        secretAccessKey: e.AWS_SES_SECRET_ACCESS_KEY,
        region: e.AWS_REGION || 'ap-southeast-2',
        configurationSet: e.SES_CONFIGURATION_SET || undefined,
      }
    : null;

/**
 * Whether a provider has its key(s), so an admin can send a test through it. The keys come from
 * Admin > Email delivery > Setup, else the Worker's secrets (src/lib/email-setup.ts).
 */
export const providerReady = async (p: EmailProvider, e?: EmailEnv) => {
  const v = e ?? (await emailEnv());
  return p === 'ses' ? !!sesConfig(v) : !!v.RESEND_API_KEY;
};

/** SES's maximum send rate (emails per second) for bulk sends; SES_SEND_RATE, default 10. */
const sesRate = (e: EmailEnv) => Number(e.SES_SEND_RATE) || 10;

/**
 * True while the sender is Resend's test address (onboarding@resend.dev): Resend then only
 * delivers to the Resend account's own email, so members and attendees get nothing until the
 * domain is verified in Resend and EMAIL_FROM uses it.
 */
export const usingTestSender = async () => {
  const e = await emailEnv();
  return (
    (await emailProvider(e)) === 'resend' &&
    !!e.RESEND_API_KEY &&
    /@resend\.dev>?\s*$/i.test(e.EMAIL_FROM ?? '')
  );
};

const recipients = (m: EmailMessage) => (Array.isArray(m.to) ? m.to : [m.to]).filter(Boolean);

function toMime(e: EmailEnv, m: EmailMessage, to: string[]): MimeMessage {
  const { html, text } = renderEmail(m);
  return {
    from: e.EMAIL_FROM,
    to,
    replyTo: m.replyTo,
    subject: m.subject,
    html,
    text,
    attachments: m.attachments,
    calendar: m.calendarInvite,
    headers: m.headers,
    tags: { campaign: campaignTag(m.campaign) },
  };
}

/** Without the provider's key (local dev) the email is logged instead of sent. */
function logOnly(m: EmailMessage, to: string[]) {
  console.log(`[email:dev] to=${to.join(',')} subject="${m.subject}"\n${renderEmail(m).text}`);
}

/** Resend has no way to add a text/calendar part: the invitation goes as invite.ics. */
function resendAttachments(m: EmailMessage) {
  const files = (m.attachments ?? []).map((a) => ({
    filename: a.filename,
    content: a.content,
    content_type: a.contentType,
    content_id: a.contentId,
  }));
  if (m.calendarInvite) {
    const bytes = new TextEncoder().encode(m.calendarInvite);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    files.push({
      filename: 'invite.ics',
      content: btoa(bin),
      content_type: 'text/calendar; charset=utf-8; method=REQUEST',
      content_id: undefined,
    });
  }
  return files.length ? files : undefined;
}

async function resendSend(e: EmailEnv, m: EmailMessage, to: string[]): Promise<SendResult> {
  const { html, text } = renderEmail(m);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: e.EMAIL_FROM,
      to,
      subject: m.subject,
      html,
      text,
      reply_to: m.replyTo,
      headers: m.headers,
      tags: [{ name: 'campaign', value: campaignTag(m.campaign) }],
      attachments: resendAttachments(m),
    }),
  }).catch((err: unknown) => String(err));
  if (typeof res === 'string') {
    console.error('[email] Resend unreachable', res);
    return { ok: false, error: res };
  }
  if (!res.ok) {
    const error = `${res.status} ${await res.text()}`;
    console.error('[email] Resend error', error);
    return { ok: false, error };
  }
  return { ok: true };
}

// ---------- automatic fallback to the other service ----------

export const otherProvider = (p: EmailProvider): EmailProvider => (p === 'ses' ? 'resend' : 'ses');

/**
 * Whether a refusal is about the email or its recipients (an invalid or malformed address), so
 * the other service would refuse it too: no fallback then. Everything else falls back: network
 * errors, rate limits and quotas (429), the service's own errors (5xx), a key that no longer
 * works (401, 403), a paused or suspended account.
 */
export function isRecipientError(error: string | undefined): boolean {
  if (!error) return false;
  const status = Number(/^(\d{3})\b/.exec(error)?.[1] ?? 0);
  if (status !== 400 && status !== 422) return false;
  return /missing final '@domain'|(invalid|illegal|malformed)[^.]{0,60}(address|recipient|`to`|"to"|\bto\b)|(address|recipient)[^.]{0,30}(invalid|illegal|malformed)/i.test(
    error,
  );
}

/**
 * How many more emails Resend takes today and this month under EMAIL_DAILY_LIMIT and
 * EMAIL_MONTHLY_LIMIT (its free plan), counted from the emails Resend reported (Reports > Emails,
 * UTC days as Resend counts). Infinity when no cap is set.
 */
export async function resendRoom(e: EmailEnv, now = new Date()): Promise<number> {
  const { daily, monthly } = await providerLimits('resend', e);
  if (!daily && !monthly) return Infinity;
  const secs = (d: Date) => Math.floor(d.getTime() / 1000);
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const month = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  try {
    const row = await env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN sent_at >= ?1 THEN recipients ELSE 0 END), 0) AS today,
         COALESCE(SUM(recipients), 0) AS month
       FROM email_messages WHERE provider = 'resend' AND failed_at IS NULL AND sent_at >= ?2`,
    )
      .bind(secs(new Date(day)), secs(new Date(month)))
      .first<{ today: number; month: number }>();
    const left = [
      daily ? daily - Number(row?.today ?? 0) : Infinity,
      monthly ? monthly - Number(row?.month ?? 0) : Infinity,
    ];
    return Math.max(0, Math.min(...left));
  } catch {
    // No database (tests) or table not migrated yet: nothing counted.
    return Infinity;
  }
}

const capReason = async (e: EmailEnv) => {
  const { daily, monthly } = await providerLimits('resend', e);
  return `Resend's limit reached (${[daily && `${daily} a day`, monthly && `${monthly} a month`].filter(Boolean).join(', ')})`;
};

/** The fallback a send may use: the other service, when switched on and it has its key. */
async function fallbackFor(e: EmailEnv, p: EmailProvider): Promise<EmailProvider | null> {
  if (!(await chosenProviders()).fallback) return null;
  const other = otherProvider(p);
  return (await providerReady(other, e)) ? other : null;
}

/** Whether emails sent through `p` would fall back to the other service if needed. */
export const fallbackReady = async (p: EmailProvider, e?: EmailEnv) =>
  !!(await fallbackFor(e ?? (await emailEnv()), p));

export interface EmailFallback {
  kind: EmailKind;
  campaign?: string;
  subject?: string;
  from: EmailProvider;
  to: EmailProvider;
  reason: string;
  emails: number;
  ok: boolean;
}

/** Keeps a fallback for Admin > Email delivery (email_fallbacks, migration 0057). */
export async function recordFallback(f: EmailFallback) {
  console.warn(
    `[email] fallback ${f.from} -> ${f.to} (${f.emails} email(s), ${f.ok ? 'sent' : 'failed too'}): ${f.reason}`,
  );
  try {
    await env.DB.prepare(
      `INSERT INTO email_fallbacks (kind, campaign, subject, from_provider, to_provider, reason, emails, ok)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
    )
      .bind(
        f.kind,
        f.campaign ?? null,
        f.subject?.slice(0, 200) ?? null,
        f.from,
        f.to,
        f.reason.slice(0, 300),
        f.emails,
        f.ok ? 1 : 0,
      )
      .run();
  } catch (err) {
    // Before migration 0057 (the live version on a migrated database is fine; a preview may not be).
    console.error('[email] could not record the fallback', err);
  }
}

export interface FallbackRow {
  id: number;
  kind: string;
  campaign: string | null;
  subject: string | null;
  from: EmailProvider;
  to: EmailProvider;
  reason: string;
  emails: number;
  ok: boolean;
  createdAt: Date;
}

/** The latest fallbacks, newest first, for Admin > Email delivery. */
export async function recentFallbacks(limit = 30): Promise<FallbackRow[]> {
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, kind, campaign, subject, from_provider, to_provider, reason, emails, ok, created_at
       FROM email_fallbacks ORDER BY created_at DESC, id DESC LIMIT ?1`,
    )
      .bind(limit)
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: Number(r.id),
      kind: String(r.kind),
      campaign: (r.campaign as string | null) ?? null,
      subject: (r.subject as string | null) ?? null,
      from: r.from_provider as EmailProvider,
      to: r.to_provider as EmailProvider,
      reason: String(r.reason),
      emails: Number(r.emails),
      ok: !!r.ok,
      createdAt: new Date(Number(r.created_at) * 1000),
    }));
  } catch {
    return [];
  }
}

// ---------- sending ----------

type SendResult = { ok: boolean; error?: string };

/** One email through one service. Resend without a key (local dev): logged instead. */
async function sendVia(
  provider: EmailProvider,
  e: EmailEnv,
  m: EmailMessage,
  to: string[],
): Promise<SendResult> {
  if (provider === 'ses') {
    const cfg = sesConfig(e);
    if (!cfg) {
      return { ok: false, error: 'Amazon SES has no access key (Admin > Email delivery > Setup).' };
    }
    const res = await sesSend(cfg, toMime(e, m, to));
    if (!res.ok) console.error('[email] SES error', res.error);
    return { ok: res.ok, error: res.error };
  }
  if (!e.RESEND_API_KEY) {
    logOnly(m, to);
    return { ok: true };
  }
  return resendSend(e, m, to);
}

/**
 * Sends one email (to one or a few people) through emailProvider() for its kind, or through
 * `provider` for an admin's test. Addresses on the suppression list (bounced, marked as spam) are
 * left out; when nobody is left, nothing is sent and the result says so.
 *
 * Automatic fallback (Admin > Email delivery, on by default; never for a test): when Resend is
 * over its cap the email goes straight through Amazon SES, and when the chosen service refuses it
 * for any reason but a bad address (isRecipientError), the other service is tried once. Each
 * fallback is kept in email_fallbacks. `provider` is the service that sent it.
 */
export async function sendEmail(
  m: EmailMessage,
  opts: { provider?: EmailProvider } = {},
): Promise<{ ok: boolean; error?: string; suppressed?: string[]; provider?: EmailProvider }> {
  const e = await emailEnv();
  const kind = emailKindOf(m);
  const chosen = opts.provider ?? (await emailProvider(e, kind));
  const all = recipients(m);
  if (!all.length) return { ok: true };
  const blocked = await suppressedAmong(all);
  const to = all.filter((e) => !blocked.has(e.trim().toLowerCase()));
  const suppressed = all.filter((e) => blocked.has(e.trim().toLowerCase()));
  if (!to.length) return { ok: true, suppressed };

  const other = opts.provider ? null : await fallbackFor(e, chosen);
  const note = (from: EmailProvider, reason: string, ok: boolean) =>
    recordFallback({
      kind,
      campaign: m.campaign,
      subject: m.subject,
      from,
      to: otherProvider(from),
      reason,
      emails: to.length,
      ok,
    });

  // Resend over its free plan's cap: straight to the other service.
  if (other === 'ses' && chosen === 'resend' && (await resendRoom(e)) < to.length) {
    const res = await sendVia('ses', e, m, to);
    await note('resend', await capReason(e), res.ok);
    return { ...res, suppressed, provider: 'ses' };
  }

  const res = await sendVia(chosen, e, m, to);
  if (res.ok || !other || isRecipientError(res.error)) {
    return { ...res, suppressed, provider: chosen };
  }
  if (other === 'resend' && (await resendRoom(e)) < to.length) {
    return { ...res, suppressed, provider: chosen };
  }
  const second = await sendVia(other, e, m, to);
  await note(chosen, res.error ?? 'unknown error', second.ok);
  return second.ok
    ? { ok: true, suppressed, provider: other }
    : {
        ok: false,
        error: `${PROVIDER_NAMES[chosen]}: ${res.error}; ${PROVIDER_NAMES[other]}: ${second.error}`,
        suppressed,
        provider: other,
      };
}

type BatchResult = { ok: boolean; sent: number; error?: string; alsoSent?: number[] };

/** Many emails through one service, in order (see sendEmailBatch). */
async function batchVia(
  provider: EmailProvider,
  e: EmailEnv,
  outgoing: EmailMessage[],
): Promise<BatchResult> {
  if (provider === 'ses') {
    const cfg = sesConfig(e);
    if (!cfg)
      return {
        ok: false,
        sent: 0,
        error: 'Amazon SES has no access key (Admin > Email delivery > Setup).',
      };
    const res = await sesSendMany(
      cfg,
      outgoing.map((m) => toMime(e, m, recipients(m))),
      sesRate(e),
    );
    if (!res.ok) console.error('[email] SES batch error', res.error);
    return res;
  }

  if (!e.RESEND_API_KEY) {
    for (const m of outgoing) logOnly({ ...m, attachments: undefined }, recipients(m));
    return { ok: true, sent: outgoing.length };
  }
  let n = 0;
  // Resend's batch API takes no attachments: calendar invitations go one email per call.
  if (outgoing.some((m) => m.calendarInvite)) {
    for (const m of outgoing) {
      const res = await resendSend(e, m, recipients(m));
      if (!res.ok) return { ok: false, sent: n, error: res.error };
      n += 1;
    }
    return { ok: true, sent: n };
  }
  for (let i = 0; i < outgoing.length; i += 100) {
    const chunk = outgoing.slice(i, i + 100).map((m) => {
      const { html, text } = renderEmail(m);
      return {
        from: e.EMAIL_FROM,
        to: recipients(m),
        subject: m.subject,
        html,
        text,
        reply_to: m.replyTo,
        headers: m.headers,
        tags: [{ name: 'campaign', value: campaignTag(m.campaign) }],
      };
    });
    let res: Response;
    try {
      res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${e.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });
    } catch (err) {
      return { ok: false, sent: n, error: String(err) };
    }
    if (!res.ok) {
      const error = `${res.status} ${await res.text()}`;
      console.error('[email] Resend batch error', error);
      return { ok: false, sent: n, error };
    }
    n += chunk.length;
  }
  return { ok: true, sent: n };
}

/**
 * Sends many emails (one per person) in order. Resend: its batch API, 100 per call, which keeps
 * a reminder for a full event under the Worker's subrequest limit; attachments are dropped
 * (calendar invitations are sent one by one instead).
 * Amazon SES: one call per email at SES_SEND_RATE per second (needs Workers Paid for big sends).
 *
 * Automatic fallback, as for sendEmail: a batch bigger than what Resend has left under its cap
 * goes all through Amazon SES; when the chosen service stops on an error, the emails not sent yet
 * go through the other service. `provider` is the last service used.
 *
 * `sent` counts the emails handled in order, including the `suppressed` ones skipped because the
 * address bounced or complained, so `messages.slice(sent)` are the people not reached when
 * `ok` is false.
 */
export async function sendEmailBatch(messages: EmailMessage[]): Promise<{
  ok: boolean;
  sent: number;
  suppressed: number;
  error?: string;
  provider?: EmailProvider;
}> {
  if (!messages.length) return { ok: true, sent: 0, suppressed: 0 };
  const blocked = await suppressedEmails();
  const isBlocked = (m: EmailMessage) => {
    const to = recipients(m);
    return to.length > 0 && to.every((e) => blocked.has(e.trim().toLowerCase()));
  };
  // Positions of the emails that really go out, to map the provider's count back to `sent`.
  const keep = messages.map((m, i) => (isBlocked(m) ? -1 : i)).filter((i) => i >= 0);
  const suppressedBefore = (n: number) => (n >= keep.length ? messages.length : keep[n]!);
  const skipped = messages.length - keep.length;
  const outgoing = keep.map((i) => messages[i]!);
  if (!outgoing.length) return { ok: true, sent: messages.length, suppressed: skipped };

  const e = await emailEnv();
  // One batch is one kind of email (a newsletter, a community email, reminders).
  const kind = emailKindOf(outgoing[0]!);
  const chosen = await emailProvider(e, kind);
  const other = await fallbackFor(e, chosen);
  let provider = chosen;
  const done = (ok: boolean, n: number, error?: string) => {
    const sent = suppressedBefore(n);
    const suppressed = messages.slice(0, sent).filter(isBlocked).length;
    return { ok, sent, suppressed, provider, ...(error ? { error } : {}) };
  };
  const note = (from: EmailProvider, reason: string, emails: number, ok: boolean) =>
    recordFallback({
      kind,
      campaign: outgoing[0]!.campaign,
      subject: outgoing[0]!.subject,
      from,
      to: otherProvider(from),
      reason,
      emails,
      ok,
    });

  // Resend over its free plan's cap for this batch: all of it through the other service.
  if (other === 'ses' && chosen === 'resend' && (await resendRoom(e)) < outgoing.length) {
    provider = 'ses';
    const res = await batchVia('ses', e, outgoing);
    await note('resend', await capReason(e), outgoing.length, res.ok);
    return done(res.ok, res.sent, res.error);
  }

  const res = await batchVia(chosen, e, outgoing);
  if (res.ok) return done(true, res.sent);
  // The emails not sent yet, by their position in `outgoing`.
  const also = new Set(res.alsoSent ?? []);
  const rest: number[] = [];
  for (let i = res.sent; i < outgoing.length; i++) if (!also.has(i)) rest.push(i);
  if (
    !other ||
    isRecipientError(res.error) ||
    !rest.length ||
    (other === 'resend' && (await resendRoom(e)) < rest.length)
  ) {
    return done(false, res.sent, res.error);
  }
  provider = other;
  const second = await batchVia(
    other,
    e,
    rest.map((i) => outgoing[i]!),
  );
  await note(chosen, res.error ?? 'unknown error', rest.length, second.ok);
  if (second.ok) return done(true, outgoing.length);
  return done(
    false,
    rest[second.sent] ?? outgoing.length,
    `${PROVIDER_NAMES[chosen]}: ${res.error}; ${PROVIDER_NAMES[other]}: ${second.error}`,
  );
}

import { sql } from 'drizzle-orm';
import type { NewsletterBlock } from '../lib/newsletter-blocks';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const id = () => integer('id').primaryKey({ autoIncrement: true });
const ts = (name: string) => integer(name, { mode: 'timestamp' });
const createdAt = () =>
  ts('created_at')
    .notNull()
    .default(sql`(unixepoch())`);
const updatedAt = () =>
  ts('updated_at')
    .notNull()
    .default(sql`(unixepoch())`);
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();

// ---------- events ----------

/** A recap photo: an R2 key, with optional alt text / caption. */
export interface RecapPhoto {
  key: string;
  alt?: string;
}
/** Slides after the talk: an uploaded PDF (key) or a link elsewhere (url). */
export interface RecapSlide {
  label: string;
  key?: string;
  url?: string;
}
/** What happened at a past event, shown on its page. */
export interface EventRecap {
  photos: RecapPhoto[];
  slides: RecapSlide[];
  videoUrl?: string | null;
  /** The blog write-up. */
  postId?: number | null;
}

export const events = sqliteTable(
  'events',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    series: text('series').notNull().default('Other'),
    summary: text('summary'),
    bodyMd: text('body_md').notNull().default(''),
    startsAt: ts('starts_at').notNull(),
    endsAt: ts('ends_at'),
    timezone: text('timezone').notNull().default('Asia/Bangkok'),
    venue: text('venue'),
    address: text('address'),
    mapUrl: text('map_url'),
    /** Online only (a webinar): no venue; onlineUrl is the link to join. */
    online: integer('online', { mode: 'boolean' }).notNull().default(false),
    /**
     * Online: the webinar link. At a venue: the optional link for online streaming. Given to
     * registrants (confirmation, reminder, ticket, calendar invite); public only when nobody
     * registers.
     */
    onlineUrl: text('online_url'),
    coverKey: text('cover_key'),
    /** null = unlimited */
    capacity: integer('capacity'),
    registrationOpen: integer('registration_open', { mode: 'boolean' }).notNull().default(true),
    /** Information only: nobody registers, people just come along (walk-in welcome). */
    noRegistration: integer('no_registration', { mode: 'boolean' }).notNull().default(false),
    /**
     * People register but nobody is checked in at the door: registrants count as having come,
     * never as no-shows, and the check-in screens are hidden.
     */
    noCheckIn: integer('no_check_in', { mode: 'boolean' }).notNull().default(false),
    /** null = open as soon as the event is published. Members may start memberEarlyDays before. */
    registrationOpensAt: ts('registration_opens_at'),
    registrationClosesAt: ts('registration_closes_at'),
    /** Member priority (stage 3): members may register this many days before everyone else. */
    memberEarlyDays: integer('member_early_days').notNull().default(0),
    /** Member priority (stage 3): seats held back for members until registration closes. */
    memberReservedSeats: integer('member_reserved_seats').notNull().default(0),
    status: text('status', { enum: ['draft', 'published', 'cancelled'] })
      .notNull()
      .default('draft'),
    /** Private: only people holding the invitation link (inviteToken) can register. */
    inviteOnly: integer('invite_only', { mode: 'boolean' }).notNull().default(false),
    /** The secret of the invitation link (/events/<slug>?invite=<token>); a new one revokes it. */
    inviteToken: text('invite_token'),
    /**
     * The secret of the preview link (/events/<slug>?preview=<token>): shows a draft event to anyone
     * holding it, admin or not (never indexed or cached). Made when an admin opens the draft.
     */
    previewToken: text('preview_token'),
    /** Shown on the events list, home page and sitemap; unlisted = page by direct link only. */
    listed: integer('listed', { mode: 'boolean' }).notNull().default(true),
    /** Photos, slides, video and blog write-up of a past event; null = no recap yet. */
    recap: json<EventRecap>('recap'),
    /** The 1200x630 social share image (R2 key, lib/share.ts); its name carries a fingerprint. */
    shareImageKey: text('share_image_key'),
    /** When the team got the day-before email for this event (src/lib/event-eve.ts); once per event. */
    teamReminderSentAt: ts('team_reminder_sent_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('events_starts_at').on(t.startsAt)],
);

export const registrations = sqliteTable(
  'registrations',
  {
    id: id(),
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // Null only for walk-ins added at the door without an email.
    email: text('email'),
    company: text('company'),
    phone: text('phone'),
    role: text('role'),
    howHeard: text('how_heard'),
    /** Optional free text: "Anything we should know, or something you're looking for?" */
    note: text('note'),
    photoConsent: integer('photo_consent', { mode: 'boolean' }).notNull().default(false),
    /** Ticked "Send me the newsletter" (opt-in, unticked by default). */
    newsletterConsent: integer('newsletter_consent', { mode: 'boolean' }).notNull().default(false),
    /** When they answered the newsletter question; null when it was never asked (Wix imports). */
    newsletterConsentAt: ts('newsletter_consent_at'),
    walkIn: integer('walk_in', { mode: 'boolean' }).notNull().default(false),
    /** Anonymous guests coming with them (0 to 5): no names, but each takes a seat. */
    guests: integer('guests').notNull().default(0),
    status: text('status', { enum: ['registered', 'waitlist', 'cancelled', 'attended'] })
      .notNull()
      .default('registered'),
    token: text('token').notNull().unique(),
    createdAt: createdAt(),
    checkedInAt: ts('checked_in_at'),
    reminderSentAt: ts('reminder_sent_at'),
    /** When the day-after feedback email went out (src/lib/cron-events.ts). */
    feedbackSentAt: ts('feedback_sent_at'),
  },
  (t) => [
    uniqueIndex('registrations_event_email').on(t.eventId, t.email),
    index('registrations_event_status').on(t.eventId, t.status),
  ],
);

/** Day-after feedback: one rating (1 to 5) and an optional comment per registration. */
export const eventFeedback = sqliteTable(
  'event_feedback',
  {
    id: id(),
    registrationId: integer('registration_id')
      .notNull()
      .unique()
      .references(() => registrations.id, { onDelete: 'cascade' }),
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('event_feedback_event').on(t.eventId)],
);

/** Messages an admin sent to an event's registrants from /admin/events/[id]/email. */
export const eventEmails = sqliteTable(
  'event_emails',
  {
    id: id(),
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    audience: text('audience', { enum: ['registered', 'attended', 'waitlist', 'all'] }).notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    actionLabel: text('action_label'),
    actionUrl: text('action_url'),
    /** How many emails went out (0 while scheduled). */
    recipients: integer('recipients').notNull(),
    /** Who wrote or scheduled it. */
    sentBy: text('sent_by').notNull(),
    createdAt: createdAt(),
    /**
     * message = the admin's own words; join-link = the "Link to join" email of an online event
     * (Admin > Automatic emails > event.join-link), with a "Join online" button to the event's
     * link as it is when the email goes out.
     */
    kind: text('kind', { enum: ['message', 'join-link'] })
      .notNull()
      .default('message'),
    /** scheduled = waits for sendAt (the cron sends it); sending; sent; failed; cancelled. */
    status: text('status', { enum: ['scheduled', 'sending', 'sent', 'failed', 'cancelled'] })
      .notNull()
      .default('sent'),
    /** When a scheduled email goes out (null = sent straight away, at createdAt). */
    sendAt: ts('send_at'),
    /** Adds a calendar invitation (Outlook, Gmail, Apple: "Add to calendar" / Yes, No, Maybe). */
    calendar: integer('calendar', { mode: 'boolean' }).notNull().default(false),
    /** Why a scheduled email failed. */
    error: text('error'),
  },
  (t) => [
    index('event_emails_event').on(t.eventId),
    index('event_emails_due').on(t.status, t.sendAt),
  ],
);

/**
 * A saved contact card. Contacts are built from registrations (see lib/contacts.ts); a row here
 * adds or overrides a person's details and notes, or records someone who never registered.
 */
export const contacts = sqliteTable('contacts', {
  id: id(),
  /** The main email, lowercased. Null for someone added without an email. */
  email: text('email').unique(),
  /** Their other emails (lowercased): registrations and sign-ups with these count as this person. */
  otherEmails: json<string[]>('other_emails').notNull().default([]),
  name: text('name').notNull(),
  phone: text('phone'),
  company: text('company'),
  role: text('role'),
  linkedin: text('linkedin'),
  /** Their photo (R2 key), shared with their People card when they speak at an event. */
  photoKey: text('photo_key'),
  notes: text('notes'),
  /** Keys of their tags (contact_tags). */
  tags: json<string[]>('tags').notNull().default([]),
  /** Ids of the groups they are in (contact_groups). */
  groups: json<number[]>('groups').notNull().default([]),
  /** Newsletter choice they told the team in person; null = go by their latest registration. */
  newsletter: text('newsletter', { enum: ['yes', 'no'] }),
  /** When they told us (see newsletter). */
  newsletterAt: ts('newsletter_at'),
  /** Last "claim your membership" invitation sent from Contacts. */
  memberInvitedAt: ts('member_invited_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
export type ContactRow = typeof contacts.$inferSelect;

/** Tags the team creates and puts on contacts (lib/contact-labels.ts); `key` is what contacts store. */
export const contactTags = sqliteTable('contact_tags', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

/** Named lists of contacts (lib/contact-labels.ts); contacts store the ids of their groups. */
export const contactGroups = sqliteTable('contact_groups', {
  id: id(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------- blog ----------

export interface Attachment {
  name: string;
  key: string;
  size?: number;
}

/** A post author; `url` is usually their LinkedIn profile. */
export interface PostAuthor {
  name: string;
  role?: string;
  url?: string;
}

export const posts = sqliteTable('posts', {
  id: id(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  excerpt: text('excerpt'),
  bodyMd: text('body_md').notNull().default(''),
  coverKey: text('cover_key'),
  authorName: text('author_name'),
  authorRole: text('author_role'),
  authors: json<PostAuthor[]>('authors').notNull().default([]),
  publishedAt: ts('published_at'),
  status: text('status', { enum: ['draft', 'published'] })
    .notNull()
    .default('draft'),
  attachments: json<Attachment[]>('attachments').notNull().default([]),
  /** The 1200x630 social share image (R2 key, lib/share.ts); its name carries a fingerprint. */
  shareImageKey: text('share_image_key'),
  /** SEO overrides (lib/seo.ts); null means the automatic value from the title, summary, categories. */
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  seoKeywords: text('seo_keywords'),
  /** Social preview image chosen by hand (R2 key); null uses the share image or the cover. */
  seoImageKey: text('seo_image_key'),
  /** Kept out of search engines and the sitemap. */
  noindex: integer('noindex', { mode: 'boolean' }).notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const categories = sqliteTable('categories', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const postCategories = sqliteTable(
  'post_categories',
  {
    postId: integer('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.categoryId] })],
);

// ---------- ecosystem directory ----------

export const organisations = sqliteTable(
  'organisations',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    logoKey: text('logo_key'),
    coverKey: text('cover_key'),
    pitch: text('pitch'),
    descriptionMd: text('description_md').notNull().default(''),
    category: text('category', {
      enum: [
        'french_startup',
        'french_company',
        'service_provider',
        'thai_startup',
        'thai_company',
        'thai_service_provider',
        'investor',
        'incubator_coworking',
        'school',
        'institution',
      ],
    }).notNull(),
    sectors: json<string[]>('sectors').notNull().default([]),
    stage: text('stage'),
    teamSize: text('team_size'),
    hiring: integer('hiring', { mode: 'boolean' }).notNull().default(false),
    raising: integer('raising', { mode: 'boolean' }).notNull().default(false),
    ticketSize: text('ticket_size'),
    frenchLink: text('french_link'),
    badges: json<string[]>('badges').notNull().default([]),
    website: text('website'),
    linkedin: text('linkedin'),
    foundedYear: integer('founded_year'),
    publicEmail: text('public_email'),
    ownerEmails: json<string[]>('owner_emails').notNull().default([]),
    /** First and family name of the person who owns the listing (who submitted or claimed it). */
    ownerName: text('owner_name'),
    status: text('status', {
      enum: ['unverified', 'pending', 'published', 'rejected', 'expired', 'hidden'],
    })
      .notNull()
      .default('unverified'),
    rejectionReason: text('rejection_reason'),
    confirmedAt: ts('confirmed_at'),
    renewalDueAt: ts('renewal_due_at'),
    expiredAt: ts('expired_at'),
    memberStatus: text('member_status', { enum: ['none', 'applied', 'member', 'lapsed'] })
      .notNull()
      .default('none'),
    memberSince: ts('member_since'),
    submittedAt: ts('submitted_at'),
    /** The team's private notes on the listing (admin only, never shown on the site). */
    adminNotes: text('admin_notes'),
    /** Partner of La French Tech Bangkok: the key of its group (settings.partnerGroups); null = not one. */
    partnerType: text('partner_type'),
    /** Position within its partner group and in the Home strip (smaller first). */
    partnerOrder: integer('partner_order').notNull().default(0),
    /** Shown in "They support La French Tech Bangkok" on Home. */
    partnerHome: integer('partner_home', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('organisations_status').on(t.status),
    index('organisations_renewal').on(t.renewalDueAt),
  ],
);

/** Owner edits to name, category, logo or website, waiting for a moderator. */
export const orgChanges = sqliteTable('org_changes', {
  id: id(),
  orgId: integer('org_id')
    .notNull()
    .references(() => organisations.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  changes: json<Record<string, unknown>>('changes').notNull(),
  status: text('status', { enum: ['pending', 'approved', 'rejected'] })
    .notNull()
    .default('pending'),
  reason: text('reason'),
  createdAt: createdAt(),
  decidedAt: ts('decided_at'),
});

export const claims = sqliteTable('claims', {
  id: id(),
  orgId: integer('org_id')
    .notNull()
    .references(() => organisations.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  name: text('name'),
  role: text('role'),
  domainMatches: integer('domain_matches', { mode: 'boolean' }).notNull().default(false),
  status: text('status', { enum: ['unverified', 'pending', 'approved', 'rejected'] })
    .notNull()
    .default('unverified'),
  reason: text('reason'),
  createdAt: createdAt(),
  decidedAt: ts('decided_at'),
});

export const membershipApplications = sqliteTable('membership_applications', {
  id: id(),
  orgId: integer('org_id')
    .notNull()
    .references(() => organisations.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  contactName: text('contact_name').notNull(),
  contactRole: text('contact_role'),
  motivation: text('motivation').notNull(),
  charterAccepted: integer('charter_accepted', { mode: 'boolean' }).notNull(),
  status: text('status', { enum: ['pending', 'approved', 'rejected'] })
    .notNull()
    .default('pending'),
  reason: text('reason'),
  createdAt: createdAt(),
  decidedAt: ts('decided_at'),
});

export const magicTokens = sqliteTable(
  'magic_tokens',
  {
    id: id(),
    tokenHash: text('token_hash').notNull().unique(),
    purpose: text('purpose', {
      enum: [
        'verify',
        'manage',
        'confirm',
        'claim',
        'data',
        'newsletter',
        'member_confirm',
        'member',
        'member_claim',
        'member_renew',
      ],
    }).notNull(),
    orgId: integer('org_id').references(() => organisations.id, { onDelete: 'cascade' }),
    /** For claims: the claim row this token verifies. */
    refId: integer('ref_id'),
    email: text('email').notNull(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    /** Confirm links stay valid for repeated use until expiry (reactivation). */
    reusable: integer('reusable', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('magic_tokens_email').on(t.email)],
);

export const remindersSent = sqliteTable(
  'reminders_sent',
  {
    id: id(),
    orgId: integer('org_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /** e.g. renewal-30:2027-10-03 (kind + the renewal date it refers to) */
    kind: text('kind').notNull(),
    sentAt: createdAt(),
  },
  (t) => [uniqueIndex('reminders_org_kind').on(t.orgId, t.kind)],
);

/** Simple fixed-window rate limiting for token requests and public forms. */
export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStart: integer('window_start').notNull(),
});

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: id(),
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: integer('entity_id'),
    before: json<unknown>('before'),
    after: json<unknown>('after'),
    at: createdAt(),
  },
  (t) => [index('audit_entity').on(t.entity, t.entityId)],
);

// ---------- people, settings, submissions ----------

export const people = sqliteTable('people', {
  id: id(),
  name: text('name').notNull(),
  title: text('title'),
  organisationId: integer('organisation_id').references(() => organisations.id, {
    onDelete: 'set null',
  }),
  organisationName: text('organisation_name'),
  /** Role at La French Tech Bangkok (president, commission lead...), shown on board cards. */
  ftRole: text('ft_role'),
  /** 'speaker' is someone who only spoke at events; board and institutional people can speak too. */
  group: text('group', { enum: ['board', 'institutional', 'speaker'] }).notNull(),
  linkedin: text('linkedin'),
  photoKey: text('photo_key'),
  sortOrder: integer('sort_order').notNull().default(0),
  /** The contact tagged Speaker this card was made from in the event's speaker picker. */
  contactId: integer('contact_id').references(() => contacts.id, { onDelete: 'set null' }),
});

/** Who spoke at an event, in the order shown on its page. */
export const eventSpeakers = sqliteTable(
  'event_speakers',
  {
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    personId: integer('person_id')
      .notNull()
      .references(() => people.id, { onDelete: 'cascade' }),
    talkTitle: text('talk_title'),
    /** SPEAKER_ROLES in lib/speakers.ts; null is a plain speaker. */
    role: text('role', { enum: ['speaker', 'keynote', 'moderator', 'panelist', 'host'] }),
    /** Short bio written for this event, shown on the speaker card. */
    bio: text('bio'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.personId] }),
    index('event_speakers_person').on(t.personId),
  ],
);

/**
 * Who hosts, sponsors or partners an event, in the order shown on its page. Linked to an
 * organisation of the ecosystem directory (its name, logo and website are used while it exists)
 * or entered by hand. `name` is kept as a fallback when the organisation is deleted.
 */
export const eventSponsors = sqliteTable(
  'event_sponsors',
  {
    id: id(),
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['host', 'sponsor', 'partner'] }).notNull(),
    organisationId: integer('organisation_id').references(() => organisations.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    logoKey: text('logo_key'),
    url: text('url'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    index('event_sponsors_event').on(t.eventId),
    index('event_sponsors_org').on(t.organisationId),
  ],
);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const submissions = sqliteTable('submissions', {
  id: id(),
  type: text('type').notNull(),
  payload: json<Record<string, unknown>>('payload').notNull(),
  createdAt: createdAt(),
  /** Kept in sync with status (true unless status is 'new') for older code and backups. */
  handled: integer('handled', { mode: 'boolean' }).notNull().default(false),
  /** Messages are never removed: deleting, flagging as spam etc. only moves them to that folder. */
  status: text('status', { enum: ['new', 'answered', 'handled', 'spam', 'deleted'] })
    .notNull()
    .default('new'),
  statusAt: ts('status_at'),
  statusBy: text('status_by'),
});

/** The team's notes on a message, and a log of its moves between folders. */
export const messageNotes = sqliteTable(
  'message_notes',
  {
    id: id(),
    submissionId: integer('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['note', 'status'] })
      .notNull()
      .default('note'),
    body: text('body').notNull(),
    author: text('author').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('message_notes_submission').on(t.submissionId)],
);

/** Senders whose messages go straight to Spam: a full address, or "@domain.com" for a domain. */
export const blockedSenders = sqliteTable('blocked_senders', {
  pattern: text('pattern').primaryKey(),
  createdAt: createdAt(),
  createdBy: text('created_by'),
});

/**
 * Addresses the site no longer emails: hard bounces and spam complaints reported by Amazon SES
 * (src/lib/email-suppressions.ts). Removed by hand in Admin > Email delivery.
 */
export const emailSuppressions = sqliteTable('email_suppressions', {
  /** Lowercased. */
  email: text('email').primaryKey(),
  reason: text('reason', { enum: ['bounce', 'complaint'] }).notNull(),
  /** What the receiving server or SES said, for the admin list. */
  detail: text('detail'),
  createdAt: createdAt(),
});

/**
 * Admin > Email delivery > Setup (src/lib/email-setup.ts): Resend and SES keys, secrets and
 * settings typed in the admin; a row wins over the Worker variable or secret of the same name.
 * Not in `settings`, which public pages read.
 */
export const emailSetup = sqliteTable('email_setup', {
  /** The Worker variable it replaces, such as RESEND_API_KEY. */
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch())`),
});

/**
 * Reports > Emails: one row per email the provider reported on (Resend webhook, Amazon SES event
 * publishing), with the first time each step happened. No recipient address is kept.
 */
export const emailMessages = sqliteTable(
  'email_messages',
  {
    provider: text('provider', { enum: ['resend', 'ses'] }).notNull(),
    messageId: text('message_id').notNull(),
    subject: text('subject'),
    recipients: integer('recipients').notNull().default(1),
    sentAt: ts('sent_at').notNull(),
    deliveredAt: ts('delivered_at'),
    delayedAt: ts('delayed_at'),
    bouncedAt: ts('bounced_at'),
    /** "permanent" or "temporary". */
    bounceType: text('bounce_type'),
    complainedAt: ts('complained_at'),
    openedAt: ts('opened_at'),
    clickedAt: ts('clicked_at'),
    /** The provider refused or dropped it (never sent). */
    failedAt: ts('failed_at'),
    /** Which email it was (utm_campaign, e.g. "newsletter-3"), from the tag sent with it. */
    campaign: text('campaign'),
    updatedAt: ts('updated_at')
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.messageId] }),
    index('email_messages_sent_at_idx').on(t.sentAt),
    index('email_messages_campaign_idx').on(t.campaign),
  ],
);

/**
 * Reports > Website traffic, "From the site's emails": visits that arrived through a link in one
 * of the site's emails (tagged utm_source=ftbkk, utm_medium=email; src/lib/email-links.ts),
 * counted by the Worker per UTC day, email (utm_campaign) and page. No visitor data is kept.
 */
export const emailVisits = sqliteTable(
  'email_visits',
  {
    /** UTC date, "2026-11-13". */
    day: text('day').notNull(),
    campaign: text('campaign').notNull(),
    path: text('path').notNull(),
    visits: integer('visits').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.campaign, t.path] })],
);

/**
 * Admin > Email delivery, "Automatic fallbacks": each time the chosen service failed (an error, a
 * rate limit, a quota) or was over its daily cap, and the other service was used instead
 * (lib/email.ts). No recipient address is kept.
 */
export const emailFallbacks = sqliteTable(
  'email_fallbacks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    /** The kind of email (transactional, bulk, community, newsletter). */
    kind: text('kind').notNull(),
    campaign: text('campaign'),
    subject: text('subject'),
    /** The service that failed or was over its limit, and the one used instead. */
    fromProvider: text('from_provider', { enum: ['resend', 'ses'] }).notNull(),
    toProvider: text('to_provider', { enum: ['resend', 'ses'] }).notNull(),
    /** What the first service said (shortened), or the limit reached. */
    reason: text('reason').notNull(),
    /** Emails sent through the other service (or tried, when it failed too). */
    emails: integer('emails').notNull().default(1),
    /** The other service sent them all. */
    ok: integer('ok', { mode: 'boolean' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('email_fallbacks_created').on(t.createdAt)],
);

/**
 * HTML of Markdown texts shown on public pages, keyed by a hash of the text and options
 * (lib/markdown-cache.ts): a fresh Worker reads it instead of loading the Markdown parser.
 */
export const markdownCache = sqliteTable(
  'markdown_cache',
  {
    key: text('key').primaryKey(),
    html: text('html').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('markdown_cache_created').on(t.createdAt)],
);

/**
 * Wording of the site's emails, edited in /admin/emails. One row per edited email, keyed by its id
 * in lib/email-templates.ts; no row = the built-in default text.
 */
export const emailTemplates = sqliteTable('email_templates', {
  key: text('key').primaryKey(),
  subject: text('subject').notNull(),
  /** Plain text; a blank line between paragraphs. */
  body: text('body').notNull(),
  /** Null when the email has no button. */
  buttonLabel: text('button_label'),
  updatedBy: text('updated_by'),
  updatedAt: updatedAt(),
});

// ---------- members ----------

/**
 * Free individual membership (lib/members.ts): one row per email, active once the email is
 * confirmed; the team can suspend them.
 */
export const members = sqliteTable(
  'members',
  {
    id: id(),
    /** Lowercased. */
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    phone: text('phone'),
    company: text('company'),
    jobTitle: text('job_title'),
    linkedin: text('linkedin'),
    /** PROFILE_TYPES key in lib/members.ts. */
    profileType: text('profile_type').notNull().default('other'),
    /** Sectors of interest (the directory's SECTORS). */
    interests: json<string[]>('interests').notNull().default([]),
    howHeard: text('how_heard'),
    status: text('status', { enum: ['pending', 'active', 'suspended', 'lapsed'] })
      .notNull()
      .default('pending'),
    /** Code of conduct and privacy notice accepted (required to join). */
    termsAcceptedAt: ts('terms_accepted_at').notNull(),
    /** Ticked the newsletter box when joining; recorded on the contact card once confirmed. */
    newsletterRequested: integer('newsletter_requested', { mode: 'boolean' })
      .notNull()
      .default(false),
    confirmedAt: ts('confirmed_at'),
    memberSince: ts('member_since'),
    renewalDueAt: ts('renewal_due_at'),
    /** When someone in the admin looked at this new member (Members > To review); never blocks them. */
    reviewedAt: ts('reviewed_at'),
    reviewedBy: text('reviewed_by'),
    /** Last yearly reminder sent, e.g. "30:2027-10-03" (days before + the due date it was for). */
    renewalReminder: text('renewal_reminder'),
    /** Joined while registering for this event: registered once the email is confirmed. */
    pendingEventId: integer('pending_event_id').references(() => events.id, {
      onDelete: 'set null',
    }),
    /** The note typed with that registration. */
    pendingNote: text('pending_note'),
    /** Guests they asked to bring to that event. */
    pendingGuests: integer('pending_guests').notNull().default(0),
    /** Why the team suspended them (team only). */
    suspendedReason: text('suspended_reason'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('members_status').on(t.status)],
);

/** "Email the community" (Community > Email the community): one row per email sent. */
export const communityEmails = sqliteTable('community_emails', {
  id: id(),
  /**
   * members = active members; newsletter = newsletter subscribers; all = every contact;
   * csv = a list imported from a CSV file; contacts = a Contacts selection; segment = the people
   * in some groups or with some tags.
   */
  audience: text('audience', {
    enum: ['members', 'newsletter', 'all', 'csv', 'contacts', 'segment'],
  }).notNull(),
  /** For segment: the groups and tags picked, by name ("Board, Investors"). */
  audienceDetail: text('audience_detail'),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  actionLabel: text('action_label'),
  actionUrl: text('action_url'),
  /** How many emails went out. */
  recipients: integer('recipients').notNull(),
  sentBy: text('sent_by').notNull(),
  createdAt: createdAt(),
});

/**
 * Emails and social media > Newsletters (lib/newsletters.ts): a newsletter built from blocks
 * (lib/newsletter-blocks.ts), sent now or at a set time by the cron, with its own figures.
 */
export const newsletters = sqliteTable(
  'newsletters',
  {
    id: id(),
    /** Address of its web version (/newsletters/<slug>), set when sending starts. */
    slug: text('slug').unique(),
    subject: text('subject').notNull(),
    /** The preview line mail apps show after the subject. */
    preheader: text('preheader'),
    blocks: json<NewsletterBlock[]>('blocks').notNull().default([]),
    /** members, newsletter, all or segment (COMMUNITY_AUDIENCES). */
    audience: text('audience', { enum: ['members', 'newsletter', 'all', 'segment'] })
      .notNull()
      .default('newsletter'),
    /** For segment: the groups (ids) and tags (keys) picked. */
    segment: json<{ groups: number[]; tags: string[] }>('segment'),
    /** Shown on /newsletters once sent, with a "View in your browser" link in the email. */
    webPage: integer('web_page', { mode: 'boolean' }).notNull().default(true),
    status: text('status', { enum: ['draft', 'scheduled', 'sending', 'sent', 'failed'] })
      .notNull()
      .default('draft'),
    scheduledAt: ts('scheduled_at'),
    startedAt: ts('started_at'),
    sentAt: ts('sent_at'),
    /** People on the list when sending started. */
    recipients: integer('recipients').notNull().default(0),
    /** Emails handled so far (sent, or skipped because the address is blocked). */
    sentCount: integer('sent_count').notNull().default(0),
    /** Skipped: the address bounced or complained before (Email delivery > blocked list). */
    suppressed: integer('suppressed').notNull().default(0),
    /** Failed sending runs in a row; the newsletter stops (failed) after a few. */
    failures: integer('failures').notNull().default(0),
    error: text('error'),
    /** A cron run is sending it until then (two runs never send the same newsletter). */
    lockedUntil: ts('locked_until'),
    createdBy: text('created_by').notNull(),
    updatedBy: text('updated_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('newsletters_status').on(t.status, t.scheduledAt)],
);

/**
 * Who a newsletter goes to, frozen when sending starts, so sending resumes where it stopped and
 * the one-click unsubscribe link (token) says which newsletter made someone leave.
 */
export const newsletterSends = sqliteTable(
  'newsletter_sends',
  {
    newsletterId: integer('newsletter_id')
      .notNull()
      .references(() => newsletters.id, { onDelete: 'cascade' }),
    /** Lowercased. */
    email: text('email').notNull(),
    name: text('name').notNull().default(''),
    token: text('token').notNull().unique(),
    sentAt: ts('sent_at'),
    unsubscribedAt: ts('unsubscribed_at'),
  },
  (t) => [
    primaryKey({ columns: [t.newsletterId, t.email] }),
    index('newsletter_sends_email').on(t.email),
  ],
);

/** Result of one network for a social post: posted (with its link) or the error. */
export interface SocialResult {
  ok: boolean;
  /** Posted by hand: the reminder email went out instead of an automatic post. */
  manual?: boolean;
  url?: string;
  error?: string;
}

/**
 * Social media posts about an event or a blog post, published by the cron
 * (lib/social.ts): automatically on LinkedIn, Facebook and Instagram once connected, otherwise (and always
 * for WhatsApp) by an email to whoever scheduled it with the text ready to paste.
 */
export const socialPosts = sqliteTable(
  'social_posts',
  {
    id: id(),
    entity: text('entity', { enum: ['event', 'post'] }).notNull(),
    entityId: integer('entity_id').notNull(),
    /** launch = the announcement; reminder = the day before an event. */
    kind: text('kind', { enum: ['launch', 'reminder'] }).notNull(),
    networks: json<('linkedin' | 'facebook' | 'instagram' | 'whatsapp')[]>('networks')
      .notNull()
      .default([]),
    text: text('text').notNull(),
    scheduledAt: ts('scheduled_at').notNull(),
    status: text('status', { enum: ['scheduled', 'sent', 'failed', 'cancelled'] })
      .notNull()
      .default('scheduled'),
    results: json<Record<string, SocialResult>>('results').notNull().default({}),
    /** Why it was cancelled by the site (event cancelled, date changed…). */
    note: text('note'),
    createdBy: text('created_by').notNull(),
    sentAt: ts('sent_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('social_posts_due').on(t.status, t.scheduledAt),
    index('social_posts_entity').on(t.entity, t.entityId),
  ],
);

export type Event = typeof events.$inferSelect;
export type Registration = typeof registrations.$inferSelect;
export type EventEmail = typeof eventEmails.$inferSelect;
export type EventFeedback = typeof eventFeedback.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Organisation = typeof organisations.$inferSelect;
export type Person = typeof people.$inferSelect;
export type EventSpeaker = typeof eventSpeakers.$inferSelect;
export type EventSponsor = typeof eventSponsors.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
export type MessageNote = typeof messageNotes.$inferSelect;
export type Member = typeof members.$inferSelect;
export type CommunityEmail = typeof communityEmails.$inferSelect;
export type EmailTemplateRow = typeof emailTemplates.$inferSelect;
export type SocialPost = typeof socialPosts.$inferSelect;
export type EmailSuppression = typeof emailSuppressions.$inferSelect;

/**
 * The board's phone app (mobile/, Settings > Mobile app): one row per signed-in phone. The app
 * keeps a random token; only its SHA-256 is stored. Deleting the row signs the phone out.
 */
export const appDevices = sqliteTable(
  'app_devices',
  {
    id: id(),
    /** Who signed in (lowercase); must still be in Settings > Mobile app to use the app. */
    email: text('email').notNull(),
    /** What the phone calls itself ("Eric's iPhone"), to tell devices apart. */
    name: text('name').notNull(),
    tokenHash: text('token_hash').notNull(),
    /** Expo push token ("ExponentPushToken[…]"), once the person allowed notifications. */
    pushToken: text('push_token'),
    /** Notifications this phone wants: new things waiting, and the morning of an event. */
    notifyWaiting: integer('notify_waiting', { mode: 'boolean' }).notNull().default(true),
    notifyEvents: integer('notify_events', { mode: 'boolean' }).notNull().default(true),
    /** Up to when "new things waiting" were already notified. */
    notifiedUntil: ts('notified_until'),
    lastSeenAt: ts('last_seen_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('app_devices_token').on(t.tokenHash)],
);

/** The 6-digit sign-in code emailed to a board member (only its SHA-256), one per email. */
export const appLoginCodes = sqliteTable('app_login_codes', {
  email: text('email').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: ts('expires_at').notNull(),
  /** Wrong codes typed; the code stops working after 5. */
  attempts: integer('attempts').notNull().default(0),
});

export type AppDevice = typeof appDevices.$inferSelect;

/**
 * Each admin's alert choices (Settings > My alerts, and the phone app's Settings): for each alert
 * of lib/alerts.ts, by push on their phones and/or by email. One row per person (lowercase
 * email), only once they changed something; without a row the defaults apply.
 */
export const alertPrefs = sqliteTable('alert_prefs', {
  email: text('email').primaryKey(),
  /** { newMember: { push: true, email: false }, … }; a missing alert or channel = its default. */
  prefs: json<Record<string, { push?: boolean; email?: boolean }>>('prefs').notNull().default({}),
  /** Up to when the gathered "New on the website" email already covered (lib/alerts-send.ts). */
  emailedUntil: ts('emailed_until'),
  updatedAt: updatedAt(),
});

export type AlertPrefsRow = typeof alertPrefs.$inferSelect;

// ---------- tech agenda (lib/agenda.ts, lib/agenda-run.ts) ----------

/**
 * A page read every morning for tech events run by others (Admin > Tech agenda > Sources): a
 * listing site (dev.events, Eventbrite, Luma, Meetup), an organiser's events page or a calendar feed.
 */
export const agendaSources = sqliteTable(
  'agenda_sources',
  {
    id: id(),
    name: text('name').notNull(),
    url: text('url').notNull(),
    /** lib/agenda.ts REGIONS: the region its events are in when a page doesn't say. */
    region: text('region').notNull().default('bangkok'),
    frequency: text('frequency', { enum: ['daily', 'weekly'] })
      .notNull()
      .default('daily'),
    /** 'auto' = its tech events go live without a review. */
    publish: text('publish', { enum: ['review', 'auto'] })
      .notNull()
      .default('review'),
    status: text('status', { enum: ['active', 'paused'] })
      .notNull()
      .default('active'),
    nextCheckAt: ts('next_check_at')
      .notNull()
      .default(sql`(unixepoch())`),
    lastCheckedAt: ts('last_checked_at'),
    lastOkAt: ts('last_ok_at'),
    /** Failed checks in a row (0 after a good one). */
    failCount: integer('fail_count').notNull().default(0),
    lastError: text('last_error'),
    /** Events seen on the page at the last good check. */
    lastFound: integer('last_found').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('agenda_sources_url').on(t.url)],
);

export interface AgendaProgramItem {
  time: string;
  title: string;
}

/**
 * One event on the Tech agenda. 'pending' = found, its own page not read yet; 'review' = waits in
 * To review; 'published'; 'hidden' (taken off by the team); 'rejected' (not relevant: kept so the
 * same link never comes back).
 */
export const agendaEvents = sqliteTable(
  'agenda_events',
  {
    id: id(),
    slug: text('slug').notNull(),
    status: text('status', { enum: ['pending', 'review', 'published', 'hidden', 'rejected'] })
      .notNull()
      .default('pending'),
    sourceId: integer('source_id'),
    /** In words, for the team: "Eventbrite: tech in Bangkok", "Suggested by a visitor"… */
    foundVia: text('found_via').notNull().default(''),
    /** The organiser's page for the event (where people register). */
    url: text('url').notNull(),
    /** url without tracking parameters, "www." or a trailing slash: the same event found twice. */
    urlKey: text('url_key').notNull(),
    title: text('title').notNull(),
    organiser: text('organiser'),
    organiserUrl: text('organiser_url'),
    startsAt: ts('starts_at'),
    endsAt: ts('ends_at'),
    /** The event's own time zone (times show as on the organiser's page). */
    tz: text('tz').notNull().default('Asia/Bangkok'),
    region: text('region').notNull().default('bangkok'),
    city: text('city'),
    venue: text('venue'),
    address: text('address'),
    /** As people read it: "Free", "฿450", "From S$290". */
    price: text('price'),
    isFree: integer('is_free', { mode: 'boolean' }),
    language: text('language'),
    topics: json<string[]>('topics').notNull().default([]),
    summary: text('summary'),
    description: text('description'),
    program: json<AgendaProgramItem[]>('program').notNull().default([]),
    lineup: json<string[]>('lineup').notNull().default([]),
    /** The picture on the organiser's page, copied to R2 (imageKey) when the event is read. */
    imageUrl: text('image_url'),
    imageKey: text('image_key'),
    /** A big conference: shown in "Big conferences coming up". */
    big: integer('big', { mode: 'boolean' }).notNull().default(false),
    /** Warnings for the team ("Price not found on the page"). */
    notes: json<string[]>('notes').notNull().default([]),
    /** Maybe the same event as this one (another link): Merge or Publish both. */
    dupOf: integer('dup_of'),
    /** Times its page could not be read. */
    attempts: integer('attempts').notNull().default(0),
    /** Saved by the team: the next checks no longer change its details. */
    adminEdited: integer('admin_edited', { mode: 'boolean' }).notNull().default(false),
    /** The visitor's email when someone suggested it (optional). */
    suggestedBy: text('suggested_by'),
    /** The listing site's page the event was found on, when the link moved to the organiser's. */
    listingUrl: text('listing_url'),
    listingUrlKey: text('listing_url_key'),
    /** When the event's page is read again (null: never, e.g. saved by the team or over). */
    nextCheckAt: ts('next_check_at'),
    checkedAt: ts('checked_at'),
    /** Fingerprint of the page's text at the last read: unchanged, nothing to ask the AI. */
    pageHash: text('page_hash'),
    /** The double check of the last read: date, venue, price, link (ok, unconfirmed, conflict). */
    checks: json<Record<string, string>>('checks').notNull().default({}),
    /** 'photo' (the event's picture) or 'logo' (shown whole on a light tile). */
    imageKind: text('image_kind'),
    imageAttempts: integer('image_attempts').notNull().default(0),
    /** When the editorial rules (lib/agenda-quality.ts) last judged the event; null = to judge. */
    judgedAt: ts('judged_at'),
    publishedAt: ts('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('agenda_events_slug').on(t.slug),
    uniqueIndex('agenda_events_url_key').on(t.urlKey),
    index('agenda_events_listing_url_key').on(t.listingUrlKey),
    index('agenda_events_next_check').on(t.nextCheckAt),
    index('agenda_events_status_start').on(t.status, t.startsAt),
  ],
);

export type AgendaSource = typeof agendaSources.$inferSelect;
export type AgendaEvent = typeof agendaEvents.$inferSelect;

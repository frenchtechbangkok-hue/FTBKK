// Contact-form messages: folders (status), actions from the admin, and blocked senders.
import { z } from 'zod';
import { asc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../db';
import { blockedSenders, messageNotes, submissions, type Submission } from '../db/schema';
import { BlockPattern, canBlockDomain, domainOf, matchesPattern } from './blocked-senders';
import { sendEmail } from './email';

// Kept here too for older imports.
export { blockedBy, canBlockDomain, domainOf } from './blocked-senders';

export type MessageStatus = Submission['status'];

/** Topics of the public contact form (lib/contact.ts). */
export const CONTACT_TOPICS = {
  general: 'General question',
  whatsapp: 'Join the WhatsApp group',
  volunteer: 'Volunteer with the team',
  host: 'Host an event at my office',
  partnership: 'Partnership or sponsoring',
  speaking: 'Speak at an event',
  press: 'Press',
  other: 'Other',
} as const;
export type ContactTopic = keyof typeof CONTACT_TOPICS;

/** The topic's label, or the stored key for older messages. */
export const topicLabel = (topic: unknown) =>
  typeof topic === 'string' && topic in CONTACT_TOPICS
    ? CONTACT_TOPICS[topic as ContactTopic]
    : String(topic ?? '');

export const FOLDERS: { status: MessageStatus; label: string }[] = [
  { status: 'new', label: 'Inbox' },
  { status: 'answered', label: 'Answered' },
  { status: 'handled', label: 'Handled' },
  { status: 'spam', label: 'Spam' },
  { status: 'deleted', label: 'Deleted' },
];

export const MessageAction = z.discriminatedUnion('action', [
  z.object({
    action: z.enum(['new', 'answered', 'handled', 'deleted']),
    ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
  }),
  z.object({
    action: z.literal('spam'),
    ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
    /** Also block the sender: 'address', 'domain' or nothing. */
    block: z.enum(['none', 'address', 'domain']).default('address'),
  }),
  z.object({
    action: z.literal('note'),
    ids: z.array(z.coerce.number().int().positive()).length(1),
    body: z.string().trim().min(1, 'Write a note first.').max(4000),
    /** Optionally file the message at the same time. */
    move: z.enum(['answered', 'handled']).optional(),
  }),
  z.object({ action: z.literal('block'), pattern: BlockPattern }),
  z.object({ action: z.literal('unblock'), pattern: z.string().trim().toLowerCase().max(254) }),
]);
export type MessageAction = z.infer<typeof MessageAction>;

const emailOf = (s: Pick<Submission, 'payload'>) =>
  typeof s.payload.email === 'string' ? s.payload.email.trim().toLowerCase() : '';

/** Applies an admin action. Returns a short confirmation for the page. */
export async function applyMessageAction(input: MessageAction, actor: string) {
  const db = getDb();
  if (input.action === 'block') {
    await db
      .insert(blockedSenders)
      .values({ pattern: input.pattern, createdBy: actor })
      .onConflictDoNothing();
    const moved = await moveBlockedToSpam(input.pattern, actor);
    return `Blocked ${input.pattern}${moved ? `; ${moved} message${moved === 1 ? '' : 's'} moved to Spam` : ''}.`;
  }
  if (input.action === 'unblock') {
    await db.delete(blockedSenders).where(eq(blockedSenders.pattern, input.pattern));
    return `Unblocked ${input.pattern}. Messages already in Spam stay there.`;
  }
  if (input.action === 'note') {
    await db
      .insert(messageNotes)
      .values({ submissionId: input.ids[0]!, body: input.body, author: actor });
    if (!input.move) return 'Note added.';
    await setStatus(input.ids, input.move, actor);
    return `Note added; message moved to ${folderLabel(input.move)}.`;
  }
  const status = input.action;
  const n = input.ids.length;
  const what = `${n} message${n === 1 ? '' : 's'}`;
  if (input.action !== 'spam' || input.block === 'none') {
    await setStatus(input.ids, status, actor);
    return `${what} moved to ${folderLabel(status)}.`;
  }
  const rows = await db
    .select({ payload: submissions.payload })
    .from(submissions)
    .where(inArray(submissions.id, input.ids));
  const patterns = new Set<string>();
  for (const r of rows) {
    const e = emailOf(r);
    if (!e.includes('@')) continue;
    patterns.add(input.block === 'domain' && canBlockDomain(e) ? `@${domainOf(e)}` : e);
  }
  await setStatus(
    input.ids,
    'spam',
    actor,
    patterns.size ? `blocked ${[...patterns].join(', ')}` : undefined,
  );
  for (const pattern of patterns) {
    await db.insert(blockedSenders).values({ pattern, createdBy: actor }).onConflictDoNothing();
    await moveBlockedToSpam(pattern, actor);
  }
  return `${what} moved to Spam${patterns.size ? `; blocked ${[...patterns].join(', ')}` : ''}.`;
}

/** Moves open messages from a newly blocked sender to Spam. Returns how many moved. */
async function moveBlockedToSpam(pattern: string, actor: string) {
  const db = getDb();
  const open = await db
    .select({ id: submissions.id, payload: submissions.payload })
    .from(submissions)
    .where(eq(submissions.status, 'new'));
  const ids = open
    .filter((s) => {
      const e = emailOf(s);
      return matchesPattern(e, pattern);
    })
    .map((s) => s.id);
  if (ids.length) await setStatus(ids, 'spam', actor, `sender ${pattern} blocked`);
  return ids.length;
}

export const folderLabel = (s: MessageStatus) => FOLDERS.find((f) => f.status === s)!.label;

/** Files messages in a folder and logs the move in each message's history. */
async function setStatus(ids: number[], status: MessageStatus, actor: string, why?: string) {
  const db = getDb();
  await db
    .update(submissions)
    .set({ status, handled: status !== 'new', statusAt: new Date(), statusBy: actor })
    .where(inArray(submissions.id, ids));
  const body = `Moved to ${folderLabel(status)}${why ? ` (${why})` : ''}`;
  await db
    .insert(messageNotes)
    .values(
      ids.map((submissionId) => ({ submissionId, kind: 'status' as const, body, author: actor })),
    );
}

/** Notes and moves for these messages, oldest first, grouped by message. */
export async function notesFor(ids: number[]) {
  const out = new Map<number, (typeof messageNotes.$inferSelect)[]>();
  if (!ids.length) return out;
  const rows = await getDb()
    .select()
    .from(messageNotes)
    .where(inArray(messageNotes.submissionId, ids))
    .orderBy(asc(messageNotes.createdAt), asc(messageNotes.id));
  for (const r of rows) out.set(r.submissionId, [...(out.get(r.submissionId) ?? []), r]);
  return out;
}

/** A mailto: link that opens a reply with the original message quoted. */
export function replyLink(s: Pick<Submission, 'payload' | 'createdAt'>) {
  const { name, subject, quoted, date } = replyParts(s);
  const body = `Hello ${name.split(' ')[0] ?? ''},\n\n\n\nOn ${date}, ${name} wrote:\n${quoted}`;
  return `mailto:${encodeURIComponent(emailOf(s))}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** The subject and the quoted message of an answer (the mailto link and the app's reply). */
function replyParts(s: Pick<Submission, 'payload' | 'createdAt'>) {
  const p = s.payload;
  const name = typeof p.name === 'string' ? p.name : '';
  const topic =
    typeof p.topic === 'string' && p.topic !== 'general' ? ` (${topicLabel(p.topic)})` : '';
  const quoted = String(p.message ?? '')
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');
  const date = s.createdAt.toISOString().slice(0, 10);
  return { name, subject: `Re: your message to La French Tech Bangkok${topic}`, quoted, date };
}

export const MessageReply = z.object({
  body: z.string().trim().min(1, 'Write your answer first.').max(8000),
});

/**
 * Answers a message by email from the site (the phone app's Reply): the sender's answer comes
 * back to the admin who wrote it (Reply-To), the text is kept as a note on the message and the
 * message moves to Answered. `signature` is the admin's first name, when known.
 */
export async function replyToMessage(
  id: number,
  text: string,
  actor: string,
  signature: string | null,
): Promise<{ ok: true } | { error: string }> {
  const db = getDb();
  const [s] = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
  if (!s) return { error: 'This message no longer exists.' };
  const to = emailOf(s);
  if (!to.includes('@')) return { error: 'This message has no email address to answer.' };
  const { name, subject, quoted, date } = replyParts(s);
  const res = await sendEmail({
    to,
    subject,
    paragraphs: [
      ...text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean),
      `${signature ? `${signature}\n` : ''}La French Tech Bangkok`,
      `On ${date}, ${name || 'you'} wrote:\n${quoted}`,
    ],
    replyTo: actor.includes('@') ? actor : undefined,
    campaign: 'message.reply',
  });
  if (res.suppressed?.length)
    return { error: 'This address is on the do-not-email list (it bounced or complained before).' };
  if (!res.ok) return { error: `The email was not sent: ${res.error ?? 'unknown error'}.` };
  await db
    .insert(messageNotes)
    .values({ submissionId: id, body: `Replied by email:\n\n${text}`, author: actor });
  if (s.status !== 'answered') await setStatus([id], 'answered', actor, 'replied by email');
  return { ok: true };
}

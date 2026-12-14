import { z } from 'zod';

/** FormData -> plain object (checkboxes "on" -> true, repeated keys -> arrays for listed names). */
export function formToObject(form: FormData, arrays: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) {
    if (v instanceof File) continue;
    if (arrays.includes(k)) {
      ((out[k] ??= []) as string[]).push(v);
    } else {
      out[k] = v === 'on' ? true : v.trim();
    }
  }
  for (const k of arrays) out[k] ??= [];
  return out;
}

export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    out[key] ??= issue.message;
  }
  return out;
}

export const email = z
  .email('Enter a valid email address.')
  .max(200)
  .transform((s) => s.toLowerCase());

/**
 * Shared mailboxes (info@, contact@, sales@…): they belong to a team, not a person, so they are
 * refused where we need one named person, such as the owner of an ecosystem listing.
 */
export const SHARED_MAILBOXES = [
  'accounts',
  'admin',
  'bonjour',
  'booking',
  'business',
  'careers',
  'contact',
  'contactus',
  'enquiries',
  'enquiry',
  'hello',
  'help',
  'hr',
  'info',
  'inquiries',
  'inquiry',
  'jobs',
  'mail',
  'marketing',
  'no-reply',
  'noreply',
  'office',
  'partnership',
  'partnerships',
  'press',
  'sales',
  'service',
  'support',
  'team',
];

/** True for a shared address like info@acme.com or contact.th@acme.com. */
export function isSharedMailbox(address: string) {
  const local = address.split('@')[0]?.toLowerCase() ?? '';
  const head = local.split(/[.+_-]/)[0] ?? '';
  return SHARED_MAILBOXES.includes(local) || SHARED_MAILBOXES.includes(head);
}

/** The email of one person: shared mailboxes (info@, contact@…) are refused. */
export const personalEmail = email.refine(
  (s) => !isSharedMailbox(s),
  'Use your own email address, not a shared one like info@ or contact@.',
);

/** A first or family name. */
export const personName = (message: string) => z.string().trim().min(1, message).max(60);

export const optionalText = (max = 200) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((s) => (s ? s : null));
export const optionalUrl = (max = 300) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((s) => (s ? (/^https?:\/\//.test(s) ? s : `https://${s}`) : null))
    .pipe(z.url('Enter a valid URL.').nullable());

export function clientIp(request: Request) {
  return request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for') ?? null;
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:workers';
import { isRecipientError, sendEmail, sendEmailBatch } from '../src/lib/email';

vi.mock('../src/lib/email-suppressions', () => ({
  suppressedEmails: async () => new Set<string>(),
  suppressedAmong: async () => new Set<string>(),
}));

const vars = env as unknown as Record<string, unknown>;

/** A fake D1: settings rows, Resend's count today, and the fallbacks recorded. */
function fakeDb(opts: { settings?: Record<string, unknown>; resendToday?: number } = {}) {
  const fallbacks: unknown[][] = [];
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    all: async () => ({
      results: sql.includes('FROM settings')
        ? Object.entries(opts.settings ?? {}).map(([key, v]) => ({ key, value: JSON.stringify(v) }))
        : [],
    }),
    first: async () => ({ today: opts.resendToday ?? 0, month: opts.resendToday ?? 0 }),
    run: async () => {
      if (sql.includes('INSERT INTO email_fallbacks')) fallbacks.push(args);
      return {};
    },
  });
  vars.DB = { prepare: (sql: string) => stmt(sql) };
  return fallbacks;
}

const bothKeys = (provider: 'ses' | 'resend') =>
  Object.assign(vars, {
    EMAIL_PROVIDER: provider,
    RESEND_API_KEY: 're_test',
    AWS_SES_ACCESS_KEY_ID: 'AKIDEXAMPLE',
    AWS_SES_SECRET_ACCESS_KEY: 'secret',
    EMAIL_FROM: 'FT <noreply@mail.example.com>',
  });

/** fetch: SES and Resend answer as told; every call is listed by service. */
function stubServices(answer: { ses?: () => Response; resend?: () => Response }) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (req: Request | string) => {
      const url = typeof req === 'string' ? req : req.url;
      const who = url.includes('amazonaws.com') ? 'ses' : 'resend';
      calls.push(who);
      const make = answer[who];
      if (make) return make();
      return who === 'ses'
        ? Response.json({ MessageId: 'x' })
        : url.endsWith('/batch')
          ? Response.json({ data: [] })
          : Response.json({ id: 'r' });
    }),
  );
  return calls;
}

const m = (to: string) => ({ to, subject: 'Hello', paragraphs: ['P'], campaign: 'event.reminder' });

afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of Object.keys(vars)) delete vars[k];
});

describe('isRecipientError', () => {
  it('spots a bad address, not a limit or a broken service', () => {
    expect(
      isRecipientError('422 {"name":"validation_error","message":"Invalid `to` field."}'),
    ).toBe(true);
    expect(isRecipientError('400 {"message":"Missing final \'@domain\'"}')).toBe(true);
    expect(isRecipientError('400 {"message":"Illegal address"}')).toBe(true);
    expect(isRecipientError('429 {"name":"daily_quota_exceeded"}')).toBe(false);
    expect(isRecipientError('403 {"message":"The domain is not verified"}')).toBe(false);
    expect(isRecipientError('500 Internal error')).toBe(false);
    expect(isRecipientError('TypeError: fetch failed')).toBe(false);
    expect(isRecipientError(undefined)).toBe(false);
  });
});

describe('sendEmail fallback', () => {
  it('sends through Resend when SES fails, and records it', async () => {
    bothKeys('ses');
    const fallbacks = fakeDb();
    const calls = stubServices({ ses: () => new Response('throttled', { status: 503 }) });
    const res = await sendEmail(m('a@example.com'));
    expect(res).toMatchObject({ ok: true, provider: 'resend' });
    expect(calls.filter((c) => c === 'resend')).toHaveLength(1);
    expect(fallbacks).toHaveLength(1);
    expect(fallbacks[0]!.slice(0, 5)).toEqual(['bulk', 'event.reminder', 'Hello', 'ses', 'resend']);
  });

  it('does not fall back on a bad address', async () => {
    bothKeys('resend');
    const fallbacks = fakeDb();
    const calls = stubServices({
      resend: () => new Response('{"message":"Invalid `to` field."}', { status: 422 }),
    });
    const res = await sendEmail(m('bad@example.com'));
    expect(res.ok).toBe(false);
    expect(calls).toEqual(['resend']);
    expect(fallbacks).toHaveLength(0);
  });

  it('does not fall back when switched off, or for a test', async () => {
    bothKeys('resend');
    fakeDb({ settings: { emailFallback: false } });
    let calls = stubServices({ resend: () => new Response('down', { status: 500 }) });
    expect((await sendEmail(m('a@example.com'))).ok).toBe(false);
    expect(calls).toEqual(['resend']);

    fakeDb();
    calls = stubServices({ resend: () => new Response('down', { status: 500 }) });
    expect((await sendEmail(m('a@example.com'), { provider: 'resend' })).ok).toBe(false);
    expect(calls).toEqual(['resend']);
  });

  it('goes straight to SES when Resend is over its daily cap', async () => {
    bothKeys('resend');
    vars.EMAIL_DAILY_LIMIT = '100';
    const fallbacks = fakeDb({ resendToday: 100 });
    const calls = stubServices({});
    const res = await sendEmail(m('a@example.com'));
    expect(res).toMatchObject({ ok: true, provider: 'ses' });
    expect(calls).toEqual(['ses']);
    expect(String(fallbacks[0]![5])).toContain('100 a day');
  });

  it('a 429 quota error from Resend falls back to SES', async () => {
    bothKeys('resend');
    fakeDb();
    const calls = stubServices({
      resend: () => new Response('{"name":"daily_quota_exceeded"}', { status: 429 }),
    });
    expect(await sendEmail(m('a@example.com'))).toMatchObject({ ok: true, provider: 'ses' });
    expect(calls).toEqual(['resend', 'ses']);
  });
});

describe('sendEmailBatch fallback', () => {
  it('sends the rest through SES after Resend refuses a chunk', async () => {
    bothKeys('resend');
    const fallbacks = fakeDb();
    const calls = stubServices({
      resend: () => new Response('{"name":"rate_limit_exceeded"}', { status: 429 }),
    });
    const res = await sendEmailBatch([m('a@example.com'), m('b@example.com')]);
    expect(res).toMatchObject({ ok: true, sent: 2, provider: 'ses' });
    expect(calls.filter((c) => c === 'ses')).toHaveLength(2);
    expect(fallbacks[0]!.slice(0, 5)).toEqual(['bulk', 'event.reminder', 'Hello', 'resend', 'ses']);
    expect(fallbacks[0]![6]).toBe(2);
  });

  it('continues through Resend from the first email SES refused', async () => {
    bothKeys('ses');
    fakeDb();
    let n = 0;
    const calls = stubServices({
      ses: () =>
        n++ === 0 ? Response.json({ MessageId: 'x' }) : new Response('x', { status: 403 }),
    });
    vars.SES_SEND_RATE = '1';
    const res = await sendEmailBatch([m('a@example.com'), m('b@example.com'), m('c@example.com')]);
    expect(res).toMatchObject({ ok: true, sent: 3, provider: 'resend' });
    expect(calls).toEqual(['ses', 'ses', 'resend']);
  });

  it('reports both errors when the other service fails too', async () => {
    bothKeys('ses');
    const fallbacks = fakeDb();
    stubServices({
      ses: () => new Response('paused', { status: 400 }),
      resend: () => new Response('down', { status: 500 }),
    });
    const res = await sendEmailBatch([m('a@example.com')]);
    expect(res).toMatchObject({ ok: false, sent: 0 });
    expect(res.error).toContain('Amazon SES: 400 paused; Resend: 500 down');
    expect(fallbacks[0]![7]).toBe(0);
  });
});

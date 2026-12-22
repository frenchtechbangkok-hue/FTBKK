import { describe, expect, it } from 'vitest';
import { cleanAppUsers, isAppUser, newCode, newToken, sha256 } from '../src/lib/app-auth';
import { eventTodayMessage, isExpoToken, waitingMessage } from '../src/lib/app-push';
import { changesContent } from '../src/lib/edge-cache';
import { describeAction, emptyNames, type Part } from '../src/lib/actions-log';
import { cronJobs } from '../src/lib/cron-jobs';
import { postPreviewHtml } from '../src/lib/app-data';
import { MessageReply } from '../src/lib/messages';
import { EventAction } from '../src/lib/agenda-admin';

describe('mobile app sign-in', () => {
  it('keeps the allowed emails clean', () => {
    expect(cleanAppUsers([' Eric@Example.com', 'eric@example.com', '', 'not-an-email'])).toEqual([
      'eric@example.com',
    ]);
    expect(isAppUser(['Eric@Example.com'], ' eric@example.COM ')).toBe(true);
    expect(isAppUser(['eric@example.com'], 'someone@example.com')).toBe(false);
    expect(isAppUser([], 'eric@example.com')).toBe(false);
  });

  it('makes 6-digit codes and long random tokens', () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^\d{6}$/);
    const t = newToken();
    expect(t).toMatch(/^[\w-]{43}$/);
    expect(newToken()).not.toBe(t);
  });

  it('hashes with SHA-256', async () => {
    expect(await sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('mobile app notifications', () => {
  const at = (iso: string) => new Date(iso);
  const items = {
    members: [at('2026-12-15T02:00:00Z'), at('2026-12-15T04:00:00Z')],
    listings: [at('2026-12-10T00:00:00Z')],
    messages: [],
  };

  it('gathers only what arrived since the last notification', () => {
    const m = waitingMessage(items, at('2026-12-15T03:00:00Z'));
    expect(m?.body).toBe('1 new member. Tap to see them.');
    expect(m?.data.screen).toBe('members');
    const all = waitingMessage(items, at('2026-12-01T00:00:00Z'));
    expect(all?.body).toBe('2 new members, 1 listing request. Tap to see them.');
    expect(all?.data.screen).toBe('home');
    expect(waitingMessage(items, at('2026-12-16T00:00:00Z'))).toBeNull();
    const messages = { members: [], listings: [], messages: [at('2026-12-20T00:00:00Z')] };
    expect(waitingMessage(messages, null)?.data.screen).toBe('messages');
  });

  it('announces the day’s event with its registrations', () => {
    const e = {
      id: 4,
      title: 'Connect #60',
      startsAt: at('2026-12-15T11:30:00Z'),
      registered: 45,
      capacity: 80,
      noRegistration: false,
      noCheckIn: false,
    };
    const m = eventTodayMessage(e);
    expect(m.title).toBe('Today: Connect #60');
    expect(m.body).toBe('Starts at 18:30. 45 of 80 registered. Tap for check-in.');
    expect(m.data).toEqual({ screen: 'event', id: 4 });
    expect(eventTodayMessage({ ...e, noRegistration: true }).body).toBe(
      'Starts at 18:30. No registration needed.',
    );
  });

  it('accepts only Expo push tokens', () => {
    expect(isExpoToken('ExponentPushToken[abcDEF123-_]')).toBe(true);
    expect(isExpoToken('ExpoPushToken[abc]')).toBe(true);
    expect(isExpoToken('https://evil.example')).toBe(false);
  });

  it('runs the push job only when needed', () => {
    const now = new Date('2026-12-15T05:00:00Z');
    const names = (due: { scheduled: boolean; push: boolean }) =>
      cronJobs(now, false, due).map(([n]) => n);
    expect(names({ scheduled: false, push: true })).toEqual(['alerts']);
    expect(names({ scheduled: true, push: false })).not.toContain('alerts');
    expect(cronJobs(now, true).map(([n]) => n)).toContain('event-today');
  });
});

describe('mobile app and the edge cache', () => {
  const r = (path: string) =>
    new Request(`https://french-tech-bangkok.com${path}`, { method: 'POST', body: '{}' });
  it('sign-in, phone settings and check-in leave the edge cache alone', () => {
    for (const p of ['sign-in', 'verify', 'sign-out', 'device', 'checkin', 'messages/4'])
      expect(changesContent(r(`/api/app/${p}`), new Response('ok')), p).toBe(false);
  });
  it('publishing a post or deciding on a listing clears it', () => {
    for (const p of ['posts/3', 'listings', 'members', 'agenda/12'])
      expect(changesContent(r(`/api/app/${p}`), new Response('ok')), p).toBe(true);
  });
});

describe('mobile app in the Actions log', () => {
  const text = (parts: Part[]) => parts.map((p) => (typeof p === 'string' ? p : p.text)).join('');
  const row = (action: string, before: unknown, after: unknown) => ({
    actor: 'eric@example.com',
    action,
    entity: 'settings',
    entityId: 3,
    before,
    after,
  });
  it('says who signed in and out', () => {
    const names = emptyNames();
    expect(text(describeAction(row('app-users', null, { users: [] }), names).parts)).toBe(
      'Changed who can sign in to the mobile app',
    );
    expect(
      text(describeAction(row('app-sign-in', null, { device: 'Eric’s iPhone' }), names).parts),
    ).toBe('Signed in to the mobile app on Eric’s iPhone');
    expect(
      text(
        describeAction(row('app-sign-out', { device: 'Pixel', email: 'a@b.co' }, null), names)
          .parts,
      ),
    ).toBe('Signed out Pixel (a@b.co) from the mobile app');
  });
});

describe('mobile app post preview, replies and Tech agenda', () => {
  it('shows the post as the blog does, with absolute pictures and links', async () => {
    const html = await postPreviewHtml(
      [
        '## Hello',
        '![The team](/media/posts/team.jpg)',
        'See [our events](/events) or {{download: deck.pdf | the deck}}.',
        '{{event: connect-60}}',
        '<script>alert(1)</script>',
      ].join('\n\n'),
      [{ name: 'deck.pdf', key: 'files/deck.pdf', size: 2048 }],
    );
    expect(html).toContain('<h2>Hello</h2>');
    expect(html).toMatch(/<img src="https:\/\/[^"]+\/media\/posts\/team\.jpg" alt="The team"/);
    expect(html).toMatch(/href="https:\/\/[^"]+\/events"/);
    expect(html).toMatch(/href="https:\/\/[^"]+\/media\/files\/deck\.pdf"/);
    expect(html).not.toContain('{{event');
    expect(html).not.toContain('<script');
  });

  it('needs a reply text', () => {
    expect(MessageReply.safeParse({ body: '   ' }).success).toBe(false);
    expect(MessageReply.safeParse({ body: 'Hello Anna, thanks!' }).success).toBe(true);
  });

  it('accepts only the agenda buttons', () => {
    expect(EventAction.pick({ action: true }).safeParse({ action: 'publish' }).success).toBe(true);
    expect(EventAction.pick({ action: true }).safeParse({ action: 'delete' }).success).toBe(false);
  });
});

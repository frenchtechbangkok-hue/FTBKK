import { describe, expect, it } from 'vitest';
import { ALERTS, ALERT_KEYS, channelsLabel, cleanPrefs, resolvePrefs } from '../src/lib/alerts';
import { forPerson, newStuffEmail, type NewStuff } from '../src/lib/alerts-send';
import { postsMessage } from '../src/lib/app-push';
import { changesContent } from '../src/lib/edge-cache';
import { describeAction, emptyNames, type Part } from '../src/lib/actions-log';

const at = (s: string) => new Date(s);

describe('alert choices', () => {
  it('lists every alert once', () => {
    expect(ALERTS.map((a) => a.key)).toEqual([...ALERT_KEYS]);
  });

  it('keeps what the site did before by default', () => {
    const team = resolvePrefs(null, true);
    expect(team.message).toEqual({ push: true, email: true });
    expect(team.weeklySummary).toEqual({ push: false, email: true });
    expect(team.eventTomorrow).toEqual({ push: false, email: true });
    expect(team.newMember).toEqual({ push: true, email: false });
    expect(team.listing).toEqual({ push: true, email: false });
    expect(team.eventToday).toEqual({ push: true, email: false });
    expect(team.blogPost).toEqual({ push: false, email: false });
    // Not on Admin notifications: no email unless they turn it on.
    const appOnly = resolvePrefs(null, false);
    expect(Object.values(appOnly).some((c) => c.email)).toBe(false);
    expect(appOnly.newMember.push).toBe(true);
  });

  it('lets saved choices win, channel by channel', () => {
    const p = resolvePrefs({ weeklySummary: { email: false }, newMember: { email: true } }, true);
    expect(p.weeklySummary).toEqual({ push: false, email: false });
    expect(p.newMember).toEqual({ push: true, email: true });
  });

  it('keeps only known alerts and booleans', () => {
    expect(
      cleanPrefs({ newMember: { push: false, email: 'yes' }, hack: { push: true }, listing: 3 }),
    ).toEqual({ newMember: { push: false } });
    expect(cleanPrefs(null)).toEqual({});
  });

  it('labels the channels', () => {
    expect(channelsLabel({ push: true, email: true })).toBe('Push and email');
    expect(channelsLabel({ push: false, email: false })).toBe('Off');
  });
});

describe('gathered alerts', () => {
  const stuff: NewStuff = {
    members: [{ at: at('2026-12-15T03:00:00Z'), name: 'Ana Lee', company: 'Acme' }],
    listings: [{ at: at('2026-12-15T03:01:00Z'), name: 'Kopi Labs', what: 'claim' }],
    messages: [{ at: at('2026-12-15T03:02:00Z') }],
    posts: [{ at: at('2026-12-15T03:03:00Z'), id: 7, title: 'AI in Bangkok', slug: 'ai-bkk' }],
  };

  it('gives each person only what they chose', () => {
    const prefs = resolvePrefs({ listing: { push: false }, blogPost: { email: true } }, true);
    const push = forPerson(stuff, prefs, 'push');
    expect(push.listings).toEqual([]);
    expect(push.members).toHaveLength(1);
    expect(push.messages).toHaveLength(1);
    expect(push.posts).toEqual([]);
    const email = forPerson(stuff, prefs, 'email');
    // Messages have their own email at once; members are off by email by default.
    expect(email.messages).toEqual([]);
    expect(email.members).toEqual([]);
    expect(email.posts).toHaveLength(1);
  });

  it('writes one email with what is new since the last one', () => {
    const m = newStuffEmail(stuff, at('2026-12-15T02:00:00Z'), 'eric@example.com')!;
    expect(m.subject).toBe(
      'New on the website: 1 new member, 1 listing to validate, 1 new blog post',
    );
    expect(m.paragraphs.join('\n')).toContain('- Ana Lee, Acme');
    expect(m.paragraphs.join('\n')).toContain('- Kopi Labs (claim)');
    expect(m.action?.url).toContain('/admin/members');
    expect(newStuffEmail(stuff, at('2026-12-16T00:00:00Z'), 'eric@example.com')).toBeNull();
  });

  it('pushes new blog posts', () => {
    expect(postsMessage(stuff.posts, null)).toMatchObject({
      title: 'New blog post',
      body: 'AI in Bangkok',
      data: { screen: 'post', id: 7 },
    });
    expect(postsMessage(stuff.posts, at('2026-12-16T00:00:00Z'))).toBeNull();
  });
});

describe('alert choices elsewhere', () => {
  it('saving them in the app leaves the edge cache alone', () => {
    const r = new Request('https://french-tech-bangkok.com/api/app/alerts', {
      method: 'POST',
      body: '{}',
    });
    expect(changesContent(r, new Response('ok'))).toBe(false);
  });

  it('reads well in the Actions log', () => {
    const text = (parts: Part[]) => parts.map((p) => (typeof p === 'string' ? p : p.text)).join('');
    const row = (after: unknown) => ({
      actor: 'eric@example.com',
      action: 'alert-prefs',
      entity: 'settings',
      entityId: null,
      before: {},
      after,
    });
    expect(text(describeAction(row({ email: 'eric@example.com' }), emptyNames()).parts)).toBe(
      'Changed the alerts of eric@example.com',
    );
    expect(text(describeAction(row({ email: 'a@b.co', from: 'app' }), emptyNames()).parts)).toBe(
      'Changed the alerts of a@b.co in the mobile app',
    );
  });
});

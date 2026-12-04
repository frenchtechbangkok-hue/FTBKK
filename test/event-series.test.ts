import { describe, expect, it } from 'vitest';
import {
  combinable,
  registrationsQuery,
  seriesCanCombine,
  seriesPath,
} from '../src/lib/event-series';
import { plainText, postBlocks } from '../src/lib/markdown';
import type { Event } from '../src/db/schema';

const now = new Date('2026-12-04T06:00:00Z');
const ev = (over: Partial<Event>) =>
  ({
    id: 1,
    slug: 'a',
    title: 'A',
    series: 'FT Exchange',
    status: 'published',
    listed: true,
    inviteOnly: false,
    noRegistration: false,
    startsAt: new Date('2026-12-10T09:00:00Z'),
    ...over,
  }) as Event;

describe('series registration', () => {
  it('only combines series the team named itself', () => {
    expect(seriesCanCombine('FT Exchange')).toBe(true);
    expect(seriesCanCombine('French Tech Connect')).toBe(false);
    expect(seriesCanCombine('French Tech Talk')).toBe(false);
    expect(seriesCanCombine('Other')).toBe(false);
    expect(seriesPath('FT Exchange')).toBe('/events/series/ft-exchange');
  });

  it('keeps the coming events anyone can register for', () => {
    const list = [
      ev({ id: 1 }),
      ev({ id: 2, inviteOnly: true }),
      ev({ id: 3, noRegistration: true }),
      ev({ id: 4, listed: false }),
      ev({ id: 5, status: 'draft' }),
      ev({ id: 6, startsAt: new Date('2026-12-01T09:00:00Z') }),
      ev({ id: 7 }),
    ];
    expect(combinable(list, now).map((e) => e.id)).toEqual([1, 7]);
  });

  it('tells the member page how each registration went', () => {
    expect(
      registrationsQuery([
        { event: { slug: 'a' }, outcome: { status: 'registered' } },
        { event: { slug: 'b' }, outcome: { status: 'waitlist' } },
      ]),
    ).toBe('&event=a,b&reg=registered,waitlist');
    expect(registrationsQuery([])).toBe('');
  });
});

describe('post card tags', () => {
  it('turns event and button lines into blocks', () => {
    const blocks = postBlocks(
      'Hello\n\n{{button: /events/series/ft-exchange | Register now}}\n\n{{event: a}}\n\n{{event: b}}\n\nBye',
    );
    expect(blocks).toEqual([
      { kind: 'md', md: 'Hello\n' },
      { kind: 'button', href: '/events/series/ft-exchange', label: 'Register now' },
      { kind: 'events', slugs: ['a', 'b'] },
      { kind: 'md', md: 'Bye' },
    ]);
  });

  it('leaves unsafe button links as text and strips tags from excerpts', () => {
    expect(postBlocks('{{button: javascript:alert(1) | x}}')[0]!.kind).toBe('md');
    expect(plainText('{{event: a}}\nHello')).toBe('Hello');
  });
});

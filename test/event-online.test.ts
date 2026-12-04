import { describe, expect, it } from 'vitest';
import { EventSchema } from '../src/lib/admin';
import { eventIcs } from '../src/lib/ics';
import { LINK_TO_FOLLOW, onlineLink } from '../src/lib/event-online';
import { JoinLinkSendSchema } from '../src/lib/event-emails';
import { eventInvite, joinLinkEmail, reminderEmail } from '../src/lib/registrations';
import type { Event } from '../src/db/schema';

const form = {
  title: 'Founders talk',
  startsAt: '2026-12-10T18:30',
  status: 'draft',
  registration: 'open',
  venue: 'Hub',
  address: '1 Sukhumvit',
  mapUrl: 'https://maps.example',
};

describe('event location', () => {
  it('keeps the venue and an optional streaming link', () => {
    const d = EventSchema.parse({ ...form, location: 'venue', streamUrl: 'youtube.com/live/x' });
    expect(d).toMatchObject({
      online: false,
      venue: 'Hub',
      address: '1 Sukhumvit',
      onlineUrl: 'https://youtube.com/live/x',
    });
    expect(EventSchema.parse(form)).toMatchObject({ online: false, onlineUrl: null });
  });

  it('online: the link can come later, and "Online" stands for the venue', () => {
    expect(EventSchema.parse({ ...form, location: 'online' })).toMatchObject({
      online: true,
      venue: 'Online',
      onlineUrl: null,
    });
    const d = EventSchema.parse({
      ...form,
      location: 'online',
      webinarUrl: 'https://zoom.us/j/1',
      streamUrl: 'https://ignored.example',
    });
    expect(d).toMatchObject({
      online: true,
      venue: 'Online',
      address: null,
      mapUrl: null,
      onlineUrl: 'https://zoom.us/j/1',
    });
  });
});

const base = {
  id: 1,
  title: 'Founders talk',
  slug: 'talk',
  summary: null,
  startsAt: new Date('2026-12-10T11:30:00Z'),
  endsAt: null,
  venue: 'Hub',
  address: '1 Sukhumvit',
  mapUrl: 'https://maps.example',
  online: false,
  onlineUrl: null,
} as unknown as Event;
const r = { name: 'Ann', email: 'ann@x.com', token: 'tok' };

describe('online link in emails and calendar', () => {
  it('online event: "Join online" button and the link as the calendar location', () => {
    const e = {
      ...base,
      online: true,
      venue: 'Online',
      address: null,
      mapUrl: null,
      onlineUrl: 'https://zoom.us/j/1',
    };
    expect(onlineLink(e)).toEqual({ label: 'Join online', url: 'https://zoom.us/j/1' });
    expect(reminderEmail(e, r).action).toEqual({
      label: 'Join online',
      url: 'https://zoom.us/j/1',
    });
    expect(eventIcs({ ...e, url: 'https://x/events/talk' })).toContain(
      'LOCATION:https://zoom.us/j/1',
    );
  });

  it('venue with a stream: map button stays, the stream is a link', () => {
    const e = { ...base, onlineUrl: 'https://youtube.com/live/x' };
    const m = reminderEmail(e, r);
    expect(m.action?.url).toBe('https://maps.example');
    expect(m.links?.[0]).toEqual({
      label: 'Watch the live stream',
      url: 'https://youtube.com/live/x',
    });
    const ics = eventIcs({ ...e, url: 'https://x/events/talk' });
    expect(ics).toContain('LOCATION:Hub\\, 1 Sukhumvit');
    expect(ics.replace(/\r\n /g, '')).toContain(
      'Watch the live stream: https://youtube.com/live/x',
    );
  });

  it('no link: nothing changes', () => {
    expect(onlineLink(base)).toBeNull();
    expect(reminderEmail(base, r).links?.[0]?.label).toBe('Show my ticket');
  });
});

describe('online event whose link comes later', () => {
  const e = { ...base, online: true, venue: 'Online', address: null, mapUrl: null };

  it('emails say the link will follow, until it is added', () => {
    const m = reminderEmail(e, r);
    expect(m.details).toContainEqual(['Link to join', LINK_TO_FOLLOW]);
    expect(m.action).toBeUndefined();
    const withLink = reminderEmail({ ...e, onlineUrl: 'https://zoom.us/j/1' }, r);
    expect(withLink.details?.some(([k]) => k === 'Link to join')).toBe(false);
  });

  it('the join-link email needs the link, and carries a Join online button', () => {
    expect(joinLinkEmail(e, r)).toBeNull();
    const m = joinLinkEmail({ ...e, onlineUrl: 'https://zoom.us/j/1' }, r)!;
    expect(m.subject).toBe('Your link to join Founders talk');
    expect(m.action).toEqual({ label: 'Join online', url: 'https://zoom.us/j/1' });
    expect(m.calendarInvite).toBeUndefined();
    expect(m.links?.some((l) => l.url.includes('/cancel?token=tok'))).toBe(true);
  });

  it('with a calendar invitation: a meeting request with the link as its place', () => {
    const from = {
      organizer: { name: 'La French Tech Bangkok', email: 'hello@x.com' },
      sequence: 3,
    };
    const m = joinLinkEmail({ ...e, onlineUrl: 'https://zoom.us/j/1' }, r, undefined, null, from)!;
    const ics = m.calendarInvite!.replace(/\r\n /g, '');
    expect(ics).toContain('METHOD:REQUEST');
    expect(ics).toContain('SEQUENCE:3');
    expect(ics).toContain('ORGANIZER;CN="La French Tech Bangkok":mailto:hello@x.com');
    expect(ics).toContain('ATTENDEE;CN="Ann";');
    expect(ics).toContain('mailto:ann@x.com');
    expect(ics).toContain('LOCATION:https://zoom.us/j/1');
    expect(ics).toContain('UID:talk@french-tech-bangkok.com');
  });

  it('the invite text is the email message', () => {
    const ics = eventInvite(
      { ...e, onlineUrl: 'https://zoom.us/j/1' },
      r,
      { organizer: { name: 'FT', email: 'a@b.c' }, sequence: 1 },
      'Hi Ann, see you; online',
    ).replace(/\r\n /g, '');
    expect(ics).toContain(
      'DESCRIPTION:Hi Ann\\, see you\\; online\\nJoin online: https://zoom.us/j/1',
    );
  });
});

describe('when to send the join link', () => {
  it('later needs a time in the future', () => {
    expect(JoinLinkSendSchema.safeParse({ when: 'later', sendAt: '' }).success).toBe(false);
    expect(
      JoinLinkSendSchema.safeParse({ when: 'later', sendAt: '2020-01-01T09:00' }).success,
    ).toBe(false);
    const ok = JoinLinkSendSchema.parse({
      when: 'later',
      sendAt: '2099-01-01T09:00',
      calendar: true,
    });
    expect(ok.sendAt?.toISOString()).toBe('2099-01-01T02:00:00.000Z');
    expect(ok.calendar).toBe(true);
    expect(JoinLinkSendSchema.parse({}).when).toBe('no');
  });
});

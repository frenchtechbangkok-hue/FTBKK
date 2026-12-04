import { describe, expect, it } from 'vitest';
import {
  GUEST_OPTIONS,
  MemberRegisterSchema,
  NOTE_MAX,
  RegisterSchema,
  attendeeNotes,
  cleanNote,
  eventDetails,
  guestsLabel,
  hasTicket,
  registrationState,
} from '../src/lib/registrations';
import { renderEmail } from '../src/lib/email';

const DAY = 86400_000;
const now = new Date('2026-11-01T03:00:00Z');
const event = (over: Partial<Parameters<typeof registrationState>[0]> = {}) => ({
  status: 'published' as const,
  startsAt: new Date(now.getTime() + 10 * DAY),
  capacity: 50 as number | null,
  registrationOpen: true,
  noRegistration: false,
  registrationOpensAt: null as Date | null,
  registrationClosesAt: null as Date | null,
  memberEarlyDays: 0,
  memberReservedSeats: 0,
  ...over,
});

describe('registrationState', () => {
  it('counts spots left and switches to the waitlist when full', () => {
    expect(registrationState(event(), 48, now)).toMatchObject({
      open: true,
      spotsLeft: 2,
      full: false,
    });
    expect(registrationState(event(), 50, now)).toMatchObject({
      open: true,
      spotsLeft: 0,
      full: true,
    });
    expect(registrationState(event(), 60, now).spotsLeft).toBe(0);
  });

  it('has no limit without a capacity', () => {
    expect(registrationState(event({ capacity: null }), 500, now)).toMatchObject({
      open: true,
      spotsLeft: null,
      full: false,
      capacity: null,
    });
  });

  it('is closed for drafts, when switched off, and after closing time or start', () => {
    expect(registrationState(event({ status: 'draft' }), 0, now).reason).toBe('closed');
    expect(registrationState(event({ status: 'cancelled' }), 0, now).reason).toBe('closed');
    expect(registrationState(event({ registrationOpen: false }), 0, now).reason).toBe('closed');
    // No registration needed wins over an open registration: nobody can register.
    expect(registrationState(event({ noRegistration: true }), 0, now)).toMatchObject({
      open: false,
      reason: 'none',
    });
    expect(
      registrationState(event({ registrationClosesAt: new Date(now.getTime() - 1) }), 0, now)
        .reason,
    ).toBe('ended');
    expect(registrationState(event({ startsAt: now }), 0, now).reason).toBe('ended');
  });

  it('waits for the opening time', () => {
    const opensAt = new Date(now.getTime() + DAY);
    const s = registrationState(event({ registrationOpensAt: opensAt }), 0, now);
    expect(s).toMatchObject({ open: false, reason: 'not_yet', opensAt });
    expect(registrationState(event({ registrationOpensAt: now }), 0, now).open).toBe(true);
  });

  describe('member priority', () => {
    const opensAt = new Date(now.getTime() + 2 * DAY);
    const e = event({ registrationOpensAt: opensAt, memberEarlyDays: 3, memberReservedSeats: 10 });

    it('lets members in early and keeps reserved seats for them', () => {
      const member = registrationState(e, 0, now, { memberPriority: true, isMember: true });
      expect(member).toMatchObject({ open: true, capacity: 50, spotsLeft: 50 });
      const pub = registrationState(e, 0, now, { memberPriority: true, isMember: false });
      expect(pub).toMatchObject({ open: false, reason: 'not_yet', capacity: 40 });
    });

    it('fills the public seats before the reserved ones', () => {
      const later = new Date(opensAt.getTime() + 1);
      expect(registrationState(e, 40, later, { memberPriority: true })).toMatchObject({
        full: true,
      });
      expect(
        registrationState(e, 40, later, { memberPriority: true, isMember: true }),
      ).toMatchObject({ full: false, spotsLeft: 10 });
    });

    it('does nothing while the setting is off', () => {
      const s = registrationState(e, 0, now, { memberPriority: false, isMember: true });
      expect(s).toMatchObject({ open: false, capacity: 50 });
    });
  });
});

describe('RegisterSchema required details', () => {
  const form = {
    name: 'Alice',
    email: 'a@b.co',
    company: 'Acme',
    role: 'CTO',
    howHeard: 'A friend',
    photoConsent: true,
  };
  it('requires company, job title and how they heard of us', () => {
    expect(RegisterSchema.safeParse(form).success).toBe(true);
    for (const key of ['company', 'role', 'howHeard'] as const) {
      const r = RegisterSchema.safeParse({ ...form, [key]: '' });
      expect(r.success, key).toBe(false);
      expect(r.error?.issues[0]?.path).toEqual([key]);
    }
    expect(RegisterSchema.safeParse({ ...form, howHeard: 'Carrier pigeon' }).success).toBe(false);
  });
});

describe('RegisterSchema newsletter consent', () => {
  const form = {
    name: 'Alice',
    email: 'Alice@Example.com',
    company: 'Acme',
    role: 'CTO',
    howHeard: 'LinkedIn',
    photoConsent: true,
  };
  it('is opt-in: an unticked box (absent) is a no, a ticked one a yes', () => {
    expect(RegisterSchema.parse(form).newsletter).toBe(false);
    expect(RegisterSchema.parse({ ...form, newsletter: true }).newsletter).toBe(true);
    expect(RegisterSchema.safeParse({ ...form, newsletter: 'yes' }).success).toBe(false);
  });
});

describe('registration note', () => {
  const form = {
    name: 'Alice',
    email: 'alice@example.com',
    company: 'Acme',
    role: 'CTO',
    howHeard: 'LinkedIn',
    photoConsent: true,
  };
  it('is optional and empty by default', () => {
    expect(RegisterSchema.parse(form).note).toBe('');
    expect(RegisterSchema.parse({ ...form, note: '   ' }).note).toBe('');
  });
  it('keeps plain text, line breaks included, and tidies the edges', () => {
    expect(
      RegisterSchema.parse({ ...form, note: '  Vegetarian\r\nLooking for a CTO  ' }).note,
    ).toBe('Vegetarian\nLooking for a CTO');
    expect(RegisterSchema.parse({ ...form, note: '<b>hi</b>' }).note).toBe('<b>hi</b>');
  });
  it('keeps a note that says exactly "on" (formToObject turns it into true)', () => {
    expect(RegisterSchema.parse({ ...form, note: true }).note).toBe('on');
  });
  it(`refuses more than ${NOTE_MAX} characters, counted after cleaning`, () => {
    expect(RegisterSchema.safeParse({ ...form, note: 'a'.repeat(NOTE_MAX) }).success).toBe(true);
    expect(
      RegisterSchema.safeParse({ ...form, note: ` ${'a'.repeat(NOTE_MAX)}\n\n` }).success,
    ).toBe(true);
    const r = RegisterSchema.safeParse({ ...form, note: 'a'.repeat(NOTE_MAX + 1) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(['note']);
  });
});

describe('cleanNote', () => {
  it('drops control characters but keeps tabs and newlines', () => {
    expect(cleanNote('a\u0000b\u0007c\td\ne\u007f')).toBe('abc\td\ne');
  });
  it('keeps at most one blank line in a row and trims trailing spaces per line', () => {
    expect(cleanNote('one   \n\n\n\ntwo\t\nthree')).toBe('one\n\ntwo\nthree');
  });
});

describe('attendeeNotes', () => {
  const reg = (id: number, status: string, note: string | null, day = id) => ({
    id,
    status,
    note,
    createdAt: new Date(now.getTime() + day * DAY),
  });
  it('keeps only notes from people coming or waiting, coming first', () => {
    const rows = [
      reg(1, 'waitlist', 'Vegetarian'),
      reg(2, 'registered', null),
      reg(3, 'cancelled', 'Looking for a CTO'),
      reg(4, 'attended', 'Hiring developers'),
      reg(5, 'registered', '   '),
      reg(6, 'registered', 'Wheelchair access?', 0),
    ];
    expect(attendeeNotes(rows).map((r) => r.id)).toEqual([6, 4, 1]);
  });
});

describe('guests', () => {
  const form = {
    name: 'Alice',
    email: 'alice@example.com',
    company: 'Acme',
    role: 'CTO',
    howHeard: 'LinkedIn',
    photoConsent: true,
  };
  it('defaults to none when the field is missing or left on "no guests"', () => {
    expect(RegisterSchema.parse(form).guests).toBe(0);
    expect(RegisterSchema.parse({ ...form, guests: '' }).guests).toBe(0);
  });
  it('takes 1 to 5 guests from the select, and nothing more', () => {
    expect(RegisterSchema.parse({ ...form, guests: '3' }).guests).toBe(3);
    expect(RegisterSchema.safeParse({ ...form, guests: '6' }).success).toBe(false);
    expect(RegisterSchema.safeParse({ ...form, guests: '-1' }).success).toBe(false);
    expect(RegisterSchema.safeParse({ ...form, guests: '1.5' }).success).toBe(false);
    expect(GUEST_OPTIONS.map((o) => o.value)).toEqual(['1', '2', '3', '4', '5']);
  });
  it('is asked in the members-only first step too', () => {
    const m = { email: 'alice@example.com', photoConsent: true, guests: '2' };
    expect(MemberRegisterSchema.parse(m).guests).toBe(2);
  });
  it('reads as "+N guests" and shows in the email details', () => {
    expect(guestsLabel(0)).toBe('');
    expect(guestsLabel(1)).toBe('+1 guest');
    expect(guestsLabel(4)).toBe('+4 guests');
    const e = { startsAt: now, endsAt: null, venue: null, address: null };
    expect(eventDetails(e).map(([k]) => k)).toEqual(['When']);
    expect(eventDetails(e, 2)).toContainEqual(['Guests', 'You + 2 guests']);
  });
});

describe('tickets', () => {
  it('only events at a venue with check-in have a ticket', () => {
    expect(hasTicket({ online: false, noCheckIn: false })).toBe(true);
    expect(hasTicket({ online: true, noCheckIn: false })).toBe(false);
    expect(hasTicket({ online: false, noCheckIn: true })).toBe(false);
  });

  it('an email shows a cover, linked to the event, where the ticket would be', () => {
    const { html } = renderEmail({
      to: 'a@example.com',
      subject: 'You are registered',
      paragraphs: ['Hello'],
      cover: {
        src: 'https://example.com/media/cover.jpg',
        alt: 'AI webinar',
        url: 'https://example.com/events/ai',
      },
    });
    expect(html).toContain(
      '<a href="https://example.com/events/ai"><img src="https://example.com/media/cover.jpg"',
    );
    expect(html).toContain('alt="AI webinar"');
    expect(html).not.toContain('Your ticket');
  });
});

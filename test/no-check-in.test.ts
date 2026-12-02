import { describe, expect, it } from 'vitest';
import { eventRows, totals, type StatRegistration } from '../src/lib/event-stats';
import { buildContacts, type ContactRegistration } from '../src/lib/contacts';
import { recapFigures } from '../src/lib/recap-stats';
import { heldLine } from '../src/lib/weekly-summary';
import { EVE_KEY, withoutCheckIn } from '../src/lib/event-eve';
import { EMAIL_TEMPLATES, defaultText } from '../src/lib/email-templates';

// "No check-in" events: people register, nobody is checked in, so nobody is a no-show.
const now = new Date('2026-12-02T08:00:00Z');
const d = (s: string) => new Date(s);
const ev = (id: number, noCheckIn: boolean) => ({
  id,
  title: `Event ${id}`,
  series: 'Connect',
  startsAt: d(`2026-11-0${id}T11:00:00Z`),
  capacity: null,
  status: 'published',
  noCheckIn,
});
const reg = (
  eventId: number,
  email: string,
  status: StatRegistration['status'],
  walkIn = false,
): StatRegistration => ({
  eventId,
  email,
  status,
  createdAt: d('2026-10-20T00:00:00Z'),
  checkedInAt: status === 'attended' ? d(`2026-11-0${eventId}T11:05:00Z`) : null,
  howHeard: null,
  walkIn,
});

describe('event figures', () => {
  // Event 1 used check-in (1 of 2 came). Event 2 has no check-in, with one walk-in added.
  const regs = [
    reg(1, 'a@x.co', 'attended'),
    reg(1, 'b@x.co', 'registered'),
    reg(2, 'a@x.co', 'registered'),
    reg(2, 'c@x.co', 'registered'),
    reg(2, 'w@x.co', 'attended', true),
  ];
  const rows = eventRows([ev(1, false), ev(2, true)], regs, [], [], now);
  const row = (id: number) => rows.find((r) => r.event.id === id)!;

  it('has no show-up rate and no no-shows for a no check-in event', () => {
    expect(row(2)).toMatchObject({
      registered: 3,
      attended: 0,
      showUp: null,
      noShows: null,
      came: 3,
      counted: 'registered',
    });
  });

  it('keeps it out of the show-up rate of a period', () => {
    const t = totals(rows);
    expect(t.showUp).toBe(0.5);
    expect(t.noShows).toBe(1);
    expect(t.attended).toBe(1);
    expect(t.registered).toBe(5);
  });
});

describe('contacts', () => {
  const event = (id: number, noCheckIn: boolean) => ({
    id,
    title: `Event ${id}`,
    slug: `e${id}`,
    startsAt: d(`2026-11-0${id}T11:00:00Z`),
    endsAt: null,
    noCheckIn,
  });
  const r = (p: Partial<ContactRegistration>): ContactRegistration => ({
    name: 'Alice',
    email: 'alice@example.com',
    phone: null,
    company: null,
    role: null,
    status: 'registered',
    walkIn: false,
    createdAt: d('2026-10-01T00:00:00Z'),
    event: event(1, true),
    ...p,
  });

  it('never counts a no-show at a no check-in event, even with a walk-in there', () => {
    const list = buildContacts(
      [
        r({}),
        r({ name: 'Walk', email: null, status: 'attended', walkIn: true }),
        r({ event: event(2, false) }),
        r({ name: 'Bob', email: 'bob@example.com', event: event(2, false), status: 'attended' }),
      ],
      [],
      now,
    );
    const alice = list.find((c) => c.name === 'Alice')!;
    expect(alice.noShows).toBe(1); // event 2 only
  });
});

describe('recap figures', () => {
  it('counts everyone registered at a no check-in event', () => {
    const f = recapFigures({
      registrations: [
        { status: 'registered', guests: 1, company: null },
        { status: 'attended', guests: 0, company: null },
      ],
      ratings: [],
      speakers: 0,
      noCheckIn: true,
    });
    expect(f).toEqual([{ value: '3', label: 'registered' }]);
  });
});

describe('weekly summary', () => {
  it('says there was no check-in', () => {
    const line = heldLine({
      title: 'Connect',
      startsAt: d('2026-11-27T11:30:00Z'),
      endsAt: null,
      newThisWeek: 0,
      registered: 40,
      waitlist: 0,
      attended: 2,
      noCheckIn: true,
    });
    expect(line).toMatch(/: 42 registered \(no check-in\)\.$/);
  });
});

describe('day-before email', () => {
  it('drops the check-in paragraph', () => {
    const text = withoutCheckIn(defaultText(EMAIL_TEMPLATES[EVE_KEY]));
    expect(text.body).not.toContain('{checkin}');
    expect(text.body).toContain('{figures}');
  });
});

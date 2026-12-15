import { describe, expect, it } from 'vitest';
import {
  count,
  directoryItems,
  draftLine,
  heldLine,
  isMonday,
  listingLine,
  newMembersCount,
  partsOn,
  summaryCounts,
  summaryLines,
  upcomingLine,
  withSummary,
  type SummaryData,
} from '../src/lib/weekly-summary';
import { newMemberLine } from '../src/lib/members';
import type { Member } from '../src/db/schema';

const member = (over: Partial<Member>): Member =>
  ({
    name: 'Camille Martin',
    email: 'camille@example.com',
    profileType: 'founder',
    company: 'Siam Robotics',
    jobTitle: 'CEO',
    howHeard: 'LinkedIn',
    memberSince: new Date('2026-11-18T05:00:00Z'),
    ...over,
  }) as Member;

describe('weekly summary: new members', () => {
  it('describes each new member on one line', () => {
    expect(newMemberLine(member({}))).toBe(
      'New member: Camille Martin (camille@example.com), CEO, Siam Robotics. Founder or co-founder, heard of us via LinkedIn, joined 18 November 2026.',
    );
    expect(
      newMemberLine(
        member({ company: null, jobTitle: null, howHeard: null, profileType: 'student' }),
      ),
    ).toBe('New member: Camille Martin (camille@example.com). Student, joined 18 November 2026.');
  });

  it('counts them in words', () => {
    expect(newMembersCount(0)).toBe('no new member');
    expect(newMembersCount(1)).toBe('1 new member');
    expect(newMembersCount(3)).toBe('3 new members');
  });

  it('adds the summary to a text saved before it existed', () => {
    const old = { subject: 'S', body: 'Hi', buttonLabel: 'Go' };
    expect(withSummary(old)!.body).toBe('Hi\n\n{summary}');
    const recent = { ...old, body: 'Hi {summary}' };
    expect(withSummary(recent)).toBe(recent);
    expect(withSummary(null)).toBeNull();
  });
});

const now = new Date('2026-11-24T02:00:00Z');
const ev = {
  title: 'Connect',
  startsAt: new Date('2026-11-27T11:30:00Z'),
  endsAt: null,
  newThisWeek: 12,
  registered: 64,
  waitlist: 3,
  attended: 0,
  past: false,
};
const data = {
  since: new Date('2026-11-17T02:00:00Z'),
  until: new Date('2026-12-01T02:00:00Z'),
  joined: [member({})],
  toReview: 5,
  queue: { pendingOrgs: [], changes: [], pendingClaims: [], applications: [] },
  ages: [],
  held: [],
  upcoming: [ev],
  drafts: [{ title: 'Data centres', updatedAt: new Date('2026-11-21T05:00:00Z') }],
  published: [],
  listings: [],
  messages: 3,
  unread: 1,
  sent: [],
  scheduledNewsletters: [],
  scheduledSocial: [],
  renewing: [],
  socialFailed: 0,
  expiring: [],
} as unknown as SummaryData;

describe('weekly summary: the parts', () => {
  it('counts in words', () => {
    expect(count(0, 'post')).toBe('no post');
    expect(count(4, 'post')).toBe('4 posts');
    expect(summaryCounts(data)).toEqual({
      members: '1 new member',
      registrations: '12 new registrations',
      todo: '7 things to do',
    });
  });

  it('describes events, drafts and listings', () => {
    expect(upcomingLine(ev)).toMatch(/^Connect, .+: 64 registered, 3 on the waiting list\.$/);
    expect(heldLine({ ...ev, registered: 2, attended: 40 })).toMatch(
      /: 40 came of 42 registered\.$/,
    );
    expect(draftLine(data.drafts[0]!)).toBe('Data centres (last edited 21 November 2026).');
    const since = new Date('2026-11-17T02:00:00Z');
    const created = new Date('2026-11-20T02:00:00Z');
    const old = new Date('2026-10-01T02:00:00Z');
    expect(listingLine({ name: 'Acme', status: 'published', createdAt: created }, since)).toBe(
      'Acme: added and published.',
    );
    expect(listingLine({ name: 'Acme', status: 'published', createdAt: old }, since)).toBe(
      'Acme: published.',
    );
    expect(listingLine({ name: 'Acme', status: 'pending', createdAt: created }, since)).toBe(
      'Acme: added, waiting for review.',
    );
  });

  it('puts To do first, then This week with its key figures, then Coming up', () => {
    const lines = summaryLines(data, partsOn([]), now);
    expect(lines.filter((l) => l.startsWith('# '))).toEqual([
      '# To do | 7 things',
      '# This week | Tue 17 Nov to Tue 24 Nov',
      '# Coming up | to Tue 1 Dec',
    ]);
    expect(lines[0]).toBe('# To do | 7 things');
    const week = lines.indexOf('# This week | Tue 17 Nov to Tue 24 Nov');
    expect(lines.slice(week + 1, week + 4)).toEqual([
      '= 1 | new member',
      '= 12 | new registrations',
      '= 3 | messages received',
    ]);
    expect(lines).toContain('## New members: 1');
    expect(lines).toContain(
      '- Camille Martin\t(camille@example.com), CEO, Siam Robotics. Founder or co-founder, heard of us via LinkedIn, joined 18 November 2026.',
    );
    expect(lines).toContain('## Event registrations: 12 new registrations');
    expect(lines).toContain('## Messages received: 3');
    expect(lines).toContain('- Data centres\t(last edited 21 November 2026).');
  });

  it('links each to-do part to where the team acts on it', () => {
    const lines = summaryLines(data, partsOn([]), now);
    const i = lines.indexOf('##! Members to review: 5');
    expect(i).toBeGreaterThan(0);
    expect(lines[i + 1]).toMatch(/^> Open Members > To review \| https?:\/\/.+\/admin\/members$/);
    expect(lines.some((l) => l.startsWith('> Open Blog posts | '))).toBe(true);
  });

  it('lists every listing, claim, change and application waiting, oldest first', () => {
    const day = (n: number) => new Date(now.getTime() - n * 24 * 3600 * 1000);
    const queue = {
      pendingOrgs: [
        {
          name: 'Lotus Labs',
          ownerName: 'Ploy Suwan',
          ownerEmails: ['ploy@lotus.example'],
          submittedAt: day(6),
          updatedAt: day(6),
        },
      ],
      pendingClaims: [
        {
          claim: {
            name: 'Ann',
            email: 'ann@acme.example',
            role: 'CEO',
            domainMatches: false,
            createdAt: day(2),
          },
          org: { name: 'Acme' },
        },
      ],
      changes: [
        {
          change: {
            email: 'bo@siam.example',
            changes: { name: 'X', pitch: 'Y' },
            createdAt: day(1),
          },
          org: { name: 'Siam Robotics' },
        },
      ],
      applications: [
        {
          app: { contactName: 'Lin', email: 'lin@kin.example', createdAt: day(0) },
          org: { name: 'Kin' },
        },
      ],
    } as unknown as SummaryData['queue'];
    expect(directoryItems(queue, now)).toEqual([
      [
        'Lotus Labs',
        ': new listing from Ploy Suwan (ploy@lotus.example), waiting 6 days, over the 5-day target.',
      ],
      [
        'Acme',
        ': claimed by Ann (ann@acme.example), CEO. The email domain does NOT match the website, check before approving; waiting 2 days.',
      ],
      ['Siam Robotics', ': bo@siam.example asks to change name, pitch, waiting 1 day.'],
      ['Kin', ': company membership application from Lin (lin@kin.example), waiting since today.'],
    ]);
    const lines = summaryLines({ ...data, queue, ages: [6, 2, 1, 0] }, partsOn([]), now);
    expect(lines[1]).toBe(
      '##! Ecosystem listings to validate: 1 new listing, 1 claim, 1 owner change, 1 membership application',
    );
    expect(lines[0]).toBe('# To do | 11 things');
  });

  it('gathers the parts with nothing in one note per group', () => {
    const lines = summaryLines(data, partsOn([]), now);
    expect(lines).toContain(
      '~ Nothing this week: events held, blog posts published, newsletters sent, ecosystem listings added or published.',
    );
    expect(lines).toContain(
      '~ All clear: ecosystem listings to validate, failed social media posts, listing renewals due this month.',
    );
    expect(lines.some((l) => l.includes('Events held:'))).toBe(false);
  });

  it('says all clear when nothing waits, and counts only the parts switched on', () => {
    const quiet = { ...data, toReview: 0, unread: 0, drafts: [] } as SummaryData;
    expect(summaryLines(quiet, partsOn([]), now)[0]).toBe('# To do | all clear');
    expect(summaryLines(data, partsOn(['drafts']), now)[0]).toBe('# To do | 6 things');
    expect(summaryCounts(data, partsOn(['members-to-review'])).todo).toBe('2 things to do');
  });

  it('leaves out the parts switched off, and a group with none left', () => {
    const on = partsOn(['upcoming-events', 'scheduled', 'member-renewals', 'messages']);
    const lines = summaryLines(data, on, now);
    expect(lines.some((l) => l.startsWith('# Coming up'))).toBe(false);
    expect(lines).not.toContain('## Messages received: 3');
    expect(lines).toContain('## New members: 1');
  });

  it('runs on Mondays, Bangkok time', () => {
    expect(isMonday(new Date('2026-11-23T02:00:00Z'))).toBe(true);
    expect(isMonday(new Date('2026-11-23T18:00:00Z'))).toBe(false);
  });
});

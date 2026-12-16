import { describe, expect, it } from 'vitest';
import {
  dateOnPage,
  imageCandidates,
  isAggregator,
  nextEventCheck,
  officialLinks,
  normalisePrice,
  priceOnPage,
  pricesInText,
  ticketLines,
  quoteOnPage,
  sniffImage,
  ticketLink,
  trimForAi,
  verifyFacts,
} from '../src/lib/agenda-check';
import { zonedToUtc } from '../src/lib/agenda';

describe('Tech agenda checks', () => {
  it('tells listing sites from organisers', () => {
    expect(isAggregator('https://dev.events/conferences/fossasia-summit-2027-lfbfmwje')).toBe(true);
    expect(isAggregator('https://fintechnews.sg/fintech-events-singapore/event/x/')).toBe(true);
    expect(isAggregator('https://www.eventbrite.com/d/thailand/tech/')).toBe(true);
    expect(isAggregator('https://eventyay.com/fossasia/summit2027/')).toBe(false);
    expect(isAggregator('https://luma.com/k3sj2reb')).toBe(false);
    expect(isAggregator('https://www.eventbrite.com/e/summit-tickets-123')).toBe(false);
  });

  it("finds the organiser's page on a listing page", () => {
    const html = `<html><head><script type="application/ld+json">{"@type":"Event","name":"FOSSASIA Summit 2027","url":"https:\\/\\/dev.events\\/conferences\\/fossasia"}</script></head><body>
      <a href="https://twitter.com/intent/tweet?url=x">Share</a>
      <a href="/conferences/other">Other conference</a>
      <a href="https://www.facebook.com/sharer.php?u=x">Facebook</a>
      <a href="https://dev.events/go?url=https%3A%2F%2Feventyay.com%2Ffossasia%2Fsummit2027%2F">Visit website</a>
      <a href="https://cdn.example.com/x.pdf">Brochure</a></body></html>`;
    expect(
      officialLinks(html, 'https://dev.events/conferences/fossasia-summit-2027', {
        title: 'FOSSASIA Summit 2027',
      })[0],
    ).toBe('https://eventyay.com/fossasia/summit2027/');
  });

  it('finds the ticket page', () => {
    const html = `<a href="/about">About</a><a href="/summit2027/tickets">Get tickets</a>`;
    expect(ticketLink(html, 'https://eventyay.com/fossasia/summit2027/')).toBe(
      'https://eventyay.com/summit2027/tickets',
    );
  });

  it('reads prices written on a page', () => {
    expect(pricesInText('Student THB400 early bird, Individual 1,500 THB, Business ฿8,000')).toBe(
      '฿400 – ฿8,000',
    );
    expect(pricesInText('Tickets: S$290')).toBe('S$290');
    expect(pricesInText('Get notified US$0 · VIP US$929.58')).toBe('Up to US$929.58');
    expect(pricesInText('Free admission, register now')).toBe('Free');
    expect(pricesInText('A talk about AI')).toBeNull();
    expect(pricesInText('Startups €125, Summit €225, Premium €495 excl. VAT')).toBe('€125 – €495');
  });

  it('only keeps an AI price that is on the page', () => {
    expect(priceOnPage('฿400 – ฿8,000', 'from THB 400 for students … up to 8,000 baht')).toBe(true);
    expect(priceOnPage('฿450', 'tickets from 400 THB')).toBe(false);
    expect(priceOnPage('Free', 'Entry is free for members')).toBe(true);
  });

  it('keeps the ticket passage of a long page for the AI', () => {
    const page = `${'intro '.repeat(12_000)}\nTickets: Student ฿400, Regular ฿1,500\n${'footer '.repeat(3000)}`;
    const out = trimForAi(page, 24_000);
    expect(out.length).toBeLessThanOrEqual(24_000);
    expect(out).toContain('Student ฿400');
  });

  it('lists pictures, photo first, then logos', () => {
    const html = `<meta content="/img/cover.jpg?a=1&amp;b=2" property="og:image">
      <meta name="twitter:image" content="https://x.example/tw.png">
      <img class="site-logo" src="/logo.png" alt="Logo">
      <link rel="apple-touch-icon" href="/apple.png"><link rel="icon" href="/fav.ico" sizes="16x16">
      <meta property="og:image" content="http://[bad">`;
    const list = imageCandidates(html, 'https://ev.example/e/1');
    expect(list.map((i) => i.url)).toEqual([
      'https://ev.example/img/cover.jpg?a=1&b=2',
      'https://x.example/tw.png',
      'https://ev.example/logo.png',
      'https://ev.example/apple.png',
    ]);
    expect(list[2]!.kind).toBe('logo');
  });

  it('knows a picture from its bytes', () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff]))?.ext).toBe('jpg');
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))?.ext).toBe('png');
    expect(sniffImage(new TextEncoder().encode('<html>'))).toBeNull();
  });

  it('finds the date in the page text', () => {
    const d = zonedToUtc('2027-03-08T09:00', 'Asia/Bangkok')!;
    expect(dateOnPage(d, 'Asia/Bangkok', 'Join us on 8 March 2027 in Bangkok')).toBe(true);
    expect(dateOnPage(d, 'Asia/Bangkok', 'March 8, 2027')).toBe(true);
    expect(dateOnPage(d, 'Asia/Bangkok', '7-9 March 2027')).toBe(true);
    expect(dateOnPage(d, 'Asia/Bangkok', 'le 8 mars 2027')).toBe(true);
    expect(dateOnPage(d, 'Asia/Bangkok', '2027-03-08')).toBe(true);
    expect(dateOnPage(d, 'Asia/Bangkok', '18 March 2027')).toBe(false);
  });

  it('double checks what was read against the page', () => {
    const tz = 'Asia/Bangkok';
    const page = 'FOSSASIA Summit, 8 March 2027, True Digital Park West, Bangkok. Tickets ฿900';
    const base = {
      startsAt: zonedToUtc('2027-03-08T09:00', tz),
      tz,
      venue: 'True Digital Park West',
      city: 'Bangkok',
      price: '฿900',
      url: 'https://eventyay.com/fossasia/summit2027/',
      titleMatches: true,
    };
    expect(verifyFacts(base, page)).toEqual({
      date: 'ok',
      venue: 'ok',
      price: 'ok',
      link: 'ok',
    });
    const other = verifyFacts(
      {
        ...base,
        otherStart: zonedToUtc('2027-03-09T09:00', tz),
        price: '฿1,200',
        url: 'https://dev.events/conferences/x',
      },
      page,
    );
    expect(other).toMatchObject({ date: 'conflict', price: 'conflict', link: 'conflict' });
    expect(quoteOnPage('8 March 2027', page)).toBe(true);
    expect(quoteOnPage('9 March 2027', page)).toBe(false);
  });

  it('reads events again more often as they get close', () => {
    const now = new Date('2027-01-01T00:00:00Z');
    const at = (days: number) => new Date(now.getTime() + days * 86_400_000);
    const days = (d: Date | null) =>
      d ? Math.round((d.getTime() - now.getTime()) / 86_400_000) : null;
    expect(days(nextEventCheck(at(90), null, now, false))).toBe(14);
    expect(days(nextEventCheck(at(90), null, now, true))).toBe(7);
    expect(days(nextEventCheck(at(30), null, now, false))).toBe(7);
    expect(days(nextEventCheck(at(10), null, now, false))).toBe(2);
    expect(days(nextEventCheck(at(2), null, now, false))).toBe(1);
    expect(nextEventCheck(at(-2), at(-1), now, false)).toBeNull();
  });
});

describe('prices the team can trust', () => {
  it('ignores amounts that are not tickets', () => {
    expect(
      pricesInText(ticketLines('Join 3,150 members\nPrize pool $150\nRaised €150,000 seed')),
    ).toBeNull();
    expect(pricesInText('$150 2027')).toBe('$150');
    expect(pricesInText('VIP pass €2,195, code 3 for €3')).toBe('Up to €2,195');
    expect(priceOnPage('$150', 'about 150 attendees\nTickets $20')).toBe(false);
  });

  it('writes every price one way', () => {
    expect(normalisePrice('THB3,000.00')).toBe('฿3,000');
    expect(normalisePrice('€499,00 – €1.999,00')).toBe('€499 – €1,999');
    expect(normalisePrice('140 € HT')).toBe('€140 HT');
    expect(normalisePrice('$0 – $615.41')).toBe('Up to $615.41');
    expect(normalisePrice('Not shown')).toBeNull();
    expect(normalisePrice('By invitation (request access)')).toBe('By invitation (request access)');
    expect(normalisePrice('฿5,200 members, ฿7,500 non-members (excl. 7% VAT)')).toBe(
      '฿5,200 members, ฿7,500 non-members (excl. 7% VAT)',
    );
  });
});

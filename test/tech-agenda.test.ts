import { describe, expect, it } from 'vitest';
import {
  AiDetailAnswer,
  agendaDate,
  icsEvents,
  jsonLdEvents,
  nextCheckAt,
  notesFor,
  parseAiJson,
  parseWhen,
  priceFromOffers,
  regionOf,
  sameEvent,
  titleSimilarity,
  tzFor,
  urlKey,
  zonedToUtc,
} from '../src/lib/agenda';
import { localInput, programFromText, programText } from '../src/lib/agenda-admin';
import { describeAction, emptyNames, type Part } from '../src/lib/actions-log';

const text = (parts: Part[]) => parts.map((p) => (typeof p === 'string' ? p : p.text)).join('');

describe('Tech agenda: the same event found twice', () => {
  it('ignores tracking, www, lu.ma and trailing slashes in links', () => {
    expect(
      urlKey('https://www.eventbrite.com/e/ai-night-123/?aff=ebdssbdestsearch&utm_source=x'),
    ).toBe('eventbrite.com/e/ai-night-123');
    expect(urlKey('https://lu.ma/abc123')).toBe(urlKey('https://luma.com/abc123/'));
    expect(urlKey('https://example.com/e?id=2&ref=home')).toBe('example.com/e?id=2');
  });

  it('matches similar titles on the same day only', () => {
    expect(titleSimilarity('Techsauce Global Summit 2027', 'TECHSAUCE Global Summit')).toBe(1);
    const a = { title: 'Money20/20 Asia 2027', startsAt: new Date('2027-04-27T02:00:00Z') };
    expect(
      sameEvent(a, { title: 'Money20/20 Asia', startsAt: new Date('2027-04-27T09:00:00Z') }),
    ).toBe(true);
    expect(
      sameEvent(a, { title: 'Money20/20 Asia', startsAt: new Date('2027-05-27T09:00:00Z') }),
    ).toBe(false);
    expect(sameEvent(a, { title: 'Bangkok AI Night', startsAt: a.startsAt })).toBe(false);
  });
});

describe('Tech agenda: dates and places', () => {
  it('reads wall-clock times in the event’s zone', () => {
    expect(zonedToUtc('2027-01-08T18:30', 'Asia/Bangkok')!.toISOString()).toBe(
      '2027-01-08T11:30:00.000Z',
    );
    expect(zonedToUtc('2027-06-16T09:00', 'Europe/Paris')!.toISOString()).toBe(
      '2027-06-16T07:00:00.000Z',
    );
    expect(zonedToUtc('2027-01-16T09:00', 'Europe/Paris')!.toISOString()).toBe(
      '2027-01-16T08:00:00.000Z',
    );
    expect(parseWhen('2027-02-09T09:00:00+08:00', 'Asia/Bangkok')!.toISOString()).toBe(
      '2027-02-09T01:00:00.000Z',
    );
    expect(parseWhen('2027-02-09', 'Asia/Singapore')!.toISOString()).toBe(
      '2027-02-08T16:00:00.000Z',
    );
    expect(parseWhen('soon', 'Asia/Bangkok')).toBeNull();
  });

  it('checks daily sources at the next 09:00 Bangkok and weekly ones on Mondays', () => {
    expect(nextCheckAt('daily', new Date('2026-12-15T02:00:00Z')).toISOString()).toBe(
      '2026-12-16T02:00:00.000Z',
    );
    expect(nextCheckAt('daily', new Date('2026-12-15T01:00:00Z')).toISOString()).toBe(
      '2026-12-15T02:00:00.000Z',
    );
    // Tuesday Dec 15 2026 -> Monday Dec 21.
    expect(nextCheckAt('weekly', new Date('2026-12-15T05:00:00Z')).toISOString()).toBe(
      '2026-12-21T02:00:00.000Z',
    );
  });

  it('files places in the regions, France included', () => {
    expect(regionOf({ city: 'Bangkok', country: 'Thailand' }, 'asean')).toBe('bangkok');
    expect(regionOf({ city: 'Chiang Mai', country: 'TH' }, 'bangkok')).toBe('thailand');
    expect(regionOf({ city: 'Turin, Italy' }, 'bangkok')).toBeNull();
    expect(regionOf({ city: 'Khlong Toei' }, 'bangkok')).toBe('bangkok');
    expect(regionOf({ city: 'Singapore', country: null }, 'bangkok')).toBe('singapore');
    expect(regionOf({ city: 'Jakarta', country: 'Indonesia' }, 'bangkok')).toBe('asean');
    expect(regionOf({ city: 'Paris', country: 'France' }, 'bangkok')).toBe('france');
    expect(regionOf({ city: 'Paris', country: null }, 'bangkok')).toBe('france');
    expect(regionOf({ online: true }, 'bangkok')).toBe('online');
    expect(regionOf({ city: 'Tokyo', country: 'Japan' }, 'bangkok')).toBeNull();
    expect(regionOf({}, 'singapore')).toBe('singapore');
    expect(tzFor('asean', 'Jakarta')).toBe('Asia/Jakarta');
    expect(tzFor('online', 'Paris')).toBe('Asia/Bangkok');
  });

  it('shows dates as on the organiser’s page', () => {
    const tz = 'Asia/Bangkok';
    expect(agendaDate({ startsAt: new Date('2027-01-08T11:30:00Z'), endsAt: null, tz })).toBe(
      'Fri 8 Jan, 18:30',
    );
    expect(
      agendaDate({
        startsAt: new Date('2027-02-09T01:00:00Z'),
        endsAt: new Date('2027-02-12T10:00:00Z'),
        tz: 'Asia/Singapore',
      }),
    ).toBe('Tue 9 Feb to Fri 12 Feb');
    expect(
      agendaDate({ startsAt: new Date('2027-06-16T16:30:00Z'), endsAt: null, tz: 'Europe/Paris' }),
    ).toBe('Wed 16 Jun, 18:30 Paris time');
    expect(agendaDate({ startsAt: null, endsAt: null, tz })).toBe('Date to be confirmed');
  });
});

describe('Tech agenda: reading pages', () => {
  it('finds schema.org events in JSON-LD, lists included', () => {
    const html = `<html><script type="application/ld+json">{"@context":"https://schema.org","@type":"ItemList","itemListElement":[
      {"@type":"ListItem","position":1,"item":{"@type":"Event","name":"Bangkok AI Builders Night","url":"/e/ai-night","startDate":"2027-01-08T18:30:00+07:00",
        "location":{"@type":"Place","name":"True Digital Park","address":{"@type":"PostalAddress","addressLocality":"Bangkok","addressCountry":"TH"}},
        "offers":{"@type":"Offer","price":"0","priceCurrency":"THB"},"organizer":{"@type":"Organization","name":"BKK AI","url":"https://bkkai.example"},
        "image":"https://img.example/a.jpg","performer":[{"@type":"Person","name":"Ann Lee"}]}},
      {"@type":"ListItem","position":2,"item":{"@type":"BusinessEvent","name":"Fintech &amp; Coffee","url":"https://ex.com/f","startDate":"2027-01-20",
        "eventAttendanceMode":"https://schema.org/OnlineEventAttendanceMode","location":{"@type":"VirtualLocation","url":"https://zoom.us"},
        "offers":[{"price":"450","priceCurrency":"THB"},{"price":"900","priceCurrency":"THB"}]}}]}</script>
      <script type="application/ld+json">{ broken</script></html>`;
    const list = jsonLdEvents(html, 'https://www.meetup.com/find/');
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      title: 'Bangkok AI Builders Night',
      url: 'https://www.meetup.com/e/ai-night',
      city: 'Bangkok',
      country: 'TH',
      venue: 'True Digital Park',
      price: 'Free',
      isFree: true,
      organiser: 'BKK AI',
      organiserUrl: 'https://bkkai.example',
      lineup: ['Ann Lee'],
    });
    expect(list[1]).toMatchObject({
      title: 'Fintech & Coffee',
      online: true,
      price: '฿450 – ฿900',
      isFree: false,
    });
  });

  it('reads prices from offers', () => {
    expect(priceFromOffers({ price: 290, priceCurrency: 'SGD' })).toEqual({
      price: 'S$290',
      isFree: false,
    });
    expect(priceFromOffers(null)).toEqual({ price: null, isFree: null });
    // Eventbrite: the 0 of an AggregateOffer is its "Get notified" option, not a ticket.
    expect(
      priceFromOffers({
        '@type': 'AggregateOffer',
        lowPrice: '0',
        highPrice: '929.58',
        priceCurrency: 'USD',
      }),
    ).toEqual({ price: 'Up to US$929.58', isFree: false });
    expect(priceFromOffers([{ price: 0 }, { price: 1500, priceCurrency: 'THB' }])).toEqual({
      price: 'Up to ฿1,500',
      isFree: false,
    });
  });

  it('reads calendar feeds', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'SUMMARY:Python Bangkok\\, January',
      'DTSTART;TZID=Asia/Bangkok:20270121T190000',
      'DTEND;TZID=Asia/Bangkok:20270121T210000',
      'LOCATION:The Hive Thonglor\\, Bangkok',
      'DESCRIPTION:Talks and pizza.\\nhttps://www.meetup.com/only_devs_bangkok/events/1',
      ' 23/',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:No link',
      'DTSTART:20270122T120000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const list = icsEvents(ics);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      title: 'Python Bangkok, January',
      start: '2027-01-21T19:00',
      tz: 'Asia/Bangkok',
      url: 'https://www.meetup.com/only_devs_bangkok/events/123/',
      venue: 'The Hive Thonglor',
    });
  });

  it('reads the AI’s JSON even when wrapped, and keeps known topics only', () => {
    expect(parseAiJson('Here you go:\n```json\n{"events": []}\n```')).toEqual({ events: [] });
    expect(parseAiJson('no json')).toBeNull();
    const d = AiDetailAnswer.parse({
      title: 'X',
      topics: ['ai', 'Gardening', 'Fintech'],
      program: [
        { time: '09:00', title: 'Opening' },
        { time: null, title: null },
      ],
      lineup: ['  Ann Lee (KBTG) ', ''],
    });
    expect(d.topics).toEqual(['AI', 'Fintech']);
    expect(d.program).toEqual([{ time: '09:00', title: 'Opening' }]);
    expect(d.lineup).toEqual(['Ann Lee (KBTG)']);
  });

  it('warns the team about missing details', () => {
    expect(
      notesFor({
        startsAt: null,
        price: null,
        venue: null,
        region: 'online',
        imageKey: 'k',
        summary: 's',
      }),
    ).toEqual([
      'Date not found on the page: add it before publishing.',
      'Price not found on the page.',
    ]);
  });
});

describe('Tech agenda: admin', () => {
  it('turns program lines into items and back', () => {
    const p = programFromText('09:00 Opening keynote\n10.30 - Panel\nNetworking drinks\n');
    expect(p).toEqual([
      { time: '09:00', title: 'Opening keynote' },
      { time: '10:30', title: 'Panel' },
      { time: '', title: 'Networking drinks' },
    ]);
    expect(programText(p)).toBe('09:00 Opening keynote\n10:30 Panel\nNetworking drinks');
  });

  it('fills the time inputs in the event’s zone', () => {
    expect(localInput(new Date('2027-01-08T11:30:00Z'), 'Asia/Bangkok')).toBe('2027-01-08T18:30');
    expect(localInput(null, 'Asia/Bangkok')).toBe('');
  });

  it('writes the actions log in plain words', () => {
    const row = (action: string, entity: string, after: unknown) => ({
      actor: 'eric@example.com',
      action,
      entity,
      entityId: 4,
      before: null,
      after,
      createdAt: new Date(),
    });
    expect(
      text(
        describeAction(row('publish', 'agenda_event', { title: 'VivaTech' }), emptyNames()).parts,
      ),
    ).toBe('Published VivaTech on the Tech agenda');
    expect(
      text(
        describeAction(row('add-source', 'agenda_source', { name: 'Luma: Bangkok' }), emptyNames())
          .parts,
      ),
    ).toBe('Added Luma: Bangkok as a Tech agenda source');
  });
});

import { describe, expect, it } from 'vitest';
import { judge } from '../src/lib/agenda-quality';

const day = (s: string) => new Date(`${s}T09:00:00+07:00`);
const ev = (title: string, region: string, more: Partial<Parameters<typeof judge>[0]> = {}) =>
  judge({ title, region, url: 'https://example.com/e', startsAt: day('2027-03-01'), ...more });

describe('agenda editorial rules', () => {
  it('keeps every tech event in Bangkok, small ones included', () => {
    expect(ev('Only Devs: 2 talks for devs by devs (January)', 'bangkok').keep).toBe(true);
    expect(ev('BKK/hack: hands-on monthly for coders', 'bangkok').keep).toBe(true);
  });

  it('keeps only large events outside Thailand', () => {
    expect(ev("MedTech Actuator X'Mas Meet & Mingle", 'singapore').keep).toBe(false);
    expect(ev('Div0 AISQ Workshop: the builders’ Christmas special', 'singapore').keep).toBe(false);
    expect(ev('Mobile Makers 2027', 'france').keep).toBe(false);
    expect(ev('VivaTech 2027', 'france', { url: 'https://vivatech.com/' }).keep).toBe(true);
    expect(
      ev('Black Hat Asia 2027', 'singapore', {
        endsAt: day('2027-03-03'),
        url: 'https://blackhat.com/asia-27/',
      }).big,
    ).toBe(true);
    expect(
      ev('Fintech Revolution Summit Vietnam 2027', 'asean', { endsAt: day('2027-03-02') }).keep,
    ).toBe(true);
  });

  it('drops paper-selling academic conferences', () => {
    expect(
      ev(
        '51st World Conference on Applied Science, Engineering & Technology (WCASET) 2026',
        'bangkok',
        {
          organiser: 'Institute For Educational Research and Publication (IFERP)',
        },
      ).keep,
    ).toBe(false);
    expect(
      ev('International Conference on Generative AI, Big Data Analytics', 'bangkok', {
        price: 'US$240.3 – US$364.74',
      }).keep,
    ).toBe(false);
  });

  it('drops events abroad filed under Bangkok, and listing-only events abroad', () => {
    expect(ev('.NET Conf 2026 Torino', 'bangkok', { city: 'Turin, Italy, Turin' }).keep).toBe(
      false,
    );
    expect(ev('Only Devs: talks', 'bangkok', { city: 'Khlong Tan Nuea, Watthana' }).keep).toBe(
      true,
    );
    expect(
      ev('AI for Developers', 'online', {
        endsAt: day('2027-03-02'),
        aiBig: true,
        listingOnly: true,
      }).keep,
    ).toBe(false);
    expect(ev('Bangkok Dev Day', 'bangkok', { listingOnly: true }).keep).toBe(false);
    expect(
      ev('Bangkok Dev Day', 'bangkok', { listingOnly: true, organiser: 'GDG Bangkok' }).keep,
    ).toBe(true);
  });

  it('drops events that are not tech', () => {
    expect(ev('IMDEX Asia 2027', 'singapore').keep).toBe(false);
    expect(ev('Climate Futures APAC Summit 2027: carbon markets', 'bangkok').keep).toBe(false);
  });
});

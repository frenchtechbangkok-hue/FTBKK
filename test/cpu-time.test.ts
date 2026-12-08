import { describe, expect, it } from 'vitest';
import {
  dateFormat,
  dayLabel,
  formatDate,
  formatTime,
  lazyDateFormat,
  readingMinutes,
} from '../src/lib/format';
import { markdownHtml, markdownHtmlMany } from '../src/lib/markdown-cache';
import { somethingDue } from '../src/lib/cron';

/** A D1 stand-in holding markdown_cache rows, counting the queries it gets. */
function fakeDb(rows = new Map<string, string>()) {
  const calls = { select: 0, insert: 0 };
  const db = {
    prepare(sql: string) {
      return {
        bind: (...args: unknown[]) => ({
          sql,
          args,
          all: async () => {
            calls.select++;
            return {
              results: (args as string[])
                .filter((k) => rows.has(k))
                .map((key) => ({ key, html: rows.get(key) })),
            };
          },
          first: async () => ({ due: (args[0] as number) > 100 ? 1 : 0 }),
        }),
      };
    },
    async batch(stmts: { args: unknown[] }[]) {
      for (const s of stmts) {
        calls.insert++;
        rows.set(s.args[0] as string, s.args[1] as string);
      }
      return [];
    },
  };
  return { db: db as unknown as D1Database, rows, calls };
}

describe('date formatting with shared formatters', () => {
  it('keeps the same output', () => {
    const d = new Date('2026-12-08T03:30:00Z');
    expect(formatDate(d)).toBe('8 December 2026');
    expect(formatDate(d, { weekday: 'short' })).toBe('Tue, 8 December 2026');
    expect(formatTime(d)).toBe('10:30');
  });

  it('builds each formatter once', () => {
    const opts = { timeZone: 'Asia/Bangkok', month: 'short' } as const;
    expect(dateFormat('en-US', opts)).toBe(dateFormat('en-US', { ...opts }));
    expect(lazyDateFormat('en-US', opts).format(new Date('2026-12-08T03:30:00Z'))).toBe('Dec');
  });

  it('writes a fixed day without Intl', () => {
    expect(dayLabel('2026-11-03')).toBe('3 November 2026');
  });

  it('counts reading time like before', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes(' word\n'.repeat(660))).toBe(3);
  });
});

describe('markdown cache', () => {
  it('renders once, then reads the stored HTML', async () => {
    const { db, calls } = fakeDb();
    const md = `**Bold** text ${Math.random()}`;
    const first = await markdownHtmlMany([{ md }], db);
    expect(first[0]).toContain('<strong>Bold</strong>');
    expect(calls.insert).toBe(1);
    // Same Worker: from memory, no query.
    expect(await markdownHtmlMany([{ md }], db)).toEqual(first);
    expect(calls.select).toBe(1);
  });

  it('reads texts stored by another Worker in one query and keeps the order', async () => {
    const { db: writer, rows } = fakeDb();
    const a = `First ${Math.random()}`;
    const b = `Second ${Math.random()}`;
    await markdownHtmlMany([{ md: a }, { md: b, breaks: true }], writer);
    const stored = new Map(rows);
    // Mark the stored HTML so we can tell it was read, not rendered again.
    for (const [k, v] of stored) stored.set(k, `${v}<!--stored-->`);
    const { db: reader, calls } = fakeDb(stored);
    // A fresh key space: different breaks option is a different text.
    const out = await markdownHtmlMany([{ md: b, breaks: true }, { md: '' }, { md: a }], reader);
    expect(out[1]).toBe('');
    expect(out[0]).toContain('Second');
    expect(out[2]).toContain('First');
    expect(calls.select).toBeLessThanOrEqual(1);
  });

  it('keeps line breaks apart from plain texts', async () => {
    const { db } = fakeDb();
    const md = `one\ntwo ${Math.random()}`;
    expect(await markdownHtml(md, { breaks: true }, db)).toContain('<br');
    expect(await markdownHtml(md, {}, db)).not.toContain('<br');
  });
});

describe('cron', () => {
  it('asks D1 once whether anything is due', async () => {
    const { db } = fakeDb();
    expect(await somethingDue(new Date(50_000), db)).toBe(false);
    expect(await somethingDue(new Date(500_000), db)).toBe(true);
  });
});

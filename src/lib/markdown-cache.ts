import { env } from 'cloudflare:workers';

/**
 * Markdown as HTML for public pages, without loading the parser on every fresh Worker.
 *
 * marked + sanitize-html (markdown-render.ts) cost a fresh Worker ~40 ms of CPU to load and warm
 * up, and with the site's traffic most page builds run on a fresh Worker. So the HTML of each text
 * is kept in D1 (table markdown_cache), keyed by a hash of the text and the options: a page asks
 * for all its texts in one query and the parser is only loaded for a text never shown before (a
 * new or edited post, event or setting). Editing a text changes its key, so nothing goes stale;
 * old rows are cleared by the daily cron (pruneMarkdownCache).
 *
 * RENDER_VERSION is part of every key: bump it when renderMarkdown() or the old-link table it uses
 * (lib/redirects.ts) changes what comes out, and every text is rendered again.
 */
const RENDER_VERSION = 1;

export interface MarkdownText {
  md: string | null | undefined;
  /** Keep single line breaks (short texts typed in a Settings box). */
  breaks?: boolean;
}

/** Texts already seen by this Worker (a few hundred at most: posts, events, settings texts). */
const memory = new Map<string, string>();
const MEMORY_MAX = 300;

async function keyOf({ md, breaks }: MarkdownText) {
  const data = new TextEncoder().encode(`${RENDER_VERSION}|${breaks ? 1 : 0}|${md ?? ''}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  let hex = '';
  for (const b of digest.subarray(0, 16)) hex += b.toString(16).padStart(2, '0');
  return hex;
}

function remember(key: string, html: string) {
  if (memory.size >= MEMORY_MAX) memory.delete(memory.keys().next().value!);
  memory.set(key, html);
}

/** The HTML of several texts, in order, with one D1 query for those this Worker hasn't seen. */
export async function markdownHtmlMany(
  texts: MarkdownText[],
  db: D1Database = env.DB,
): Promise<string[]> {
  const out: (string | null)[] = texts.map((t) => (t.md?.trim() ? null : ''));
  const keys = await Promise.all(texts.map((t, i) => (out[i] === '' ? '' : keyOf(t))));
  const wanted = [...new Set(keys.filter((k, i) => k && !memory.has(k) && out[i] === null))];
  if (wanted.length) {
    try {
      const { results } = await db
        .prepare(
          `SELECT key, html FROM markdown_cache WHERE key IN (${wanted.map(() => '?').join(',')})`,
        )
        .bind(...wanted)
        .all<{ key: string; html: string }>();
      for (const r of results) remember(r.key, r.html);
    } catch (e) {
      console.warn('[markdown-cache] read failed', e);
    }
  }
  const missing: number[] = [];
  keys.forEach((k, i) => {
    if (out[i] !== null) return;
    const html = memory.get(k);
    if (html !== undefined) out[i] = html;
    else missing.push(i);
  });
  if (missing.length) {
    const { renderMarkdown } = await import('./markdown-render');
    const rows: D1PreparedStatement[] = [];
    for (const i of missing) {
      const html = renderMarkdown(texts[i]!.md ?? '', { breaks: !!texts[i]!.breaks });
      out[i] = html;
      if (!memory.has(keys[i]!)) {
        remember(keys[i]!, html);
        rows.push(
          db
            .prepare('INSERT OR IGNORE INTO markdown_cache (key, html) VALUES (?1, ?2)')
            .bind(keys[i], html),
        );
      }
    }
    if (rows.length)
      await db.batch(rows).catch((e: unknown) => console.warn('[markdown-cache] write failed', e));
  }
  return out as string[];
}

/** The HTML of one admin- or owner-written text (renderMarkdown, through the cache). */
export async function markdownHtml(
  md: string | null | undefined,
  { breaks = false } = {},
  db: D1Database = env.DB,
) {
  return (await markdownHtmlMany([{ md, breaks }], db))[0]!;
}

/** Daily: forget HTML not stored for 180 days (texts edited since are never asked again). */
export async function pruneMarkdownCache(db: D1Database = env.DB) {
  const r = await db
    .prepare(`DELETE FROM markdown_cache WHERE created_at < unixepoch() - 180 * 86400`)
    .run();
  return { deleted: r.meta.changes ?? 0 };
}

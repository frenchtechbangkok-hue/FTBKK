import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { localLink } from './markdown';

// The Markdown parser and HTML sanitizer: ~250 KB of code that costs a fresh Worker ~40 ms of CPU
// to load and warm up. Emails and admin previews import it directly; public pages go through
// markdownHtml() (markdown-cache.ts), which only loads it when a text was never rendered before.

/**
 * Render admin- or owner-written Markdown to safe HTML. `breaks` keeps single line breaks, for
 * short texts typed in a settings box where Enter should start a new line.
 */
export function renderMarkdown(md: string, { breaks = false } = {}): string {
  // Wix buttons came over as links whose text sits on its own lines ("[\n\nLet's talk\n\n](…)"),
  // which Markdown does not read as a link: pull the text back inside the brackets.
  const fixed = (md ?? '').replace(
    /\[\s*\n\s*([^\]]*?\S)\s*\](?=\()/g,
    (_all, text: string) => `[${text.replace(/\s*\n\s*/g, ' ')}]`,
  );
  const html = marked.parse(fixed, { async: false, gfm: true, breaks });
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'del']),
    allowedAttributes: {
      a: ['href', 'title', 'rel', 'target'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      th: ['align'],
      td: ['align'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    // No style="" anywhere: postcss is replaced by a stand-in in the Worker (astro.config.mjs).
    parseStyleAttributes: false,
    // Headings left empty in the editor (an Enter after "## ") would show as blank gaps.
    exclusiveFilter: (frame) => /^h[1-6]$/.test(frame.tag) && !frame.text.trim(),
    transformTags: {
      img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
      a: (tagName, attribs) => {
        if (!attribs.href) return { tagName, attribs };
        const href = localLink(attribs.href);
        return {
          tagName,
          attribs: /^https?:/.test(href)
            ? { ...attribs, href, rel: 'noopener' }
            : { ...attribs, href },
        };
      },
    },
  });
}

// A report laid out for email (the weekly summary): section headings, key figure tiles, bold
// labels and bullet lists, built by the site from lines in a small fixed format. Every value is
// HTML-escaped; only the layout comes from the line marks:
//
//   # Title | subtitle      a section heading, with an optional muted subtitle
//   = 14 | new members      a key figure tile (lines next to each other make one row)
//   ## Label: value         a part: bold label, then its figure ("##!" = needs the team's attention)
//   - Lead<TAB>rest         a bullet, its lead in bold (the tab is optional)
//   ~ text                  a muted note
//   > Label | https://…     a link to where the team acts on it (only http and https)
//   anything else           a plain paragraph

const NAVY = '#160b47';
const INK = '#1a1530';
const MUTED = '#5c5a73';
const BRAND = '#d6223d';
const LINE = '#e0dfe8';
const SURFACE = '#f5f5f5';

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** A bullet line with its lead in bold; tabs in the values are dropped so they can't split it. */
export const bullet = (lead: string, rest = '') =>
  `- ${lead.replace(/\t/g, ' ')}${rest.trim() ? `\t${rest.replace(/\t/g, ' ').trimStart()}` : ''}`;

type Block =
  | { kind: 'heading'; title: string; sub: string }
  | { kind: 'stats'; tiles: { value: string; label: string }[] }
  | { kind: 'part'; label: string; value: string; attention: boolean }
  | { kind: 'bullets'; items: { lead: string; rest: string }[] }
  | { kind: 'note'; text: string }
  | { kind: 'link'; label: string; url: string }
  | { kind: 'text'; text: string };

const pair = (s: string, sep: string): [string, string] => {
  const i = s.indexOf(sep);
  return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + sep.length).trim()];
};

function blocks(lines: readonly string[]): Block[] {
  const out: Block[] = [];
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const last = out[out.length - 1];
    let m: RegExpExecArray | null;
    if ((m = /^#\s+(.*)$/.exec(line))) {
      const [title, sub] = pair(m[1]!, ' | ');
      out.push({ kind: 'heading', title, sub });
    } else if ((m = /^=\s+(.*)$/.exec(line))) {
      const [value, label] = pair(m[1]!, ' | ');
      if (last?.kind === 'stats') last.tiles.push({ value, label });
      else out.push({ kind: 'stats', tiles: [{ value, label }] });
    } else if ((m = /^##(!?)\s+(.*)$/.exec(line))) {
      const [label, value] = pair(m[2]!, ': ');
      out.push({ kind: 'part', label, value, attention: m[1] === '!' });
    } else if ((m = /^-\s+(.*)$/.exec(line))) {
      const [lead, rest] = m[1]!.includes('\t') ? pair(m[1]!, '\t') : [m[1]!, ''];
      const item = { lead, rest };
      if (last?.kind === 'bullets') last.items.push(item);
      else out.push({ kind: 'bullets', items: [item] });
    } else if ((m = /^~\s+(.*)$/.exec(line))) out.push({ kind: 'note', text: m[1]! });
    else if ((m = /^>\s+(.*)\s\|\s+(https?:\/\/\S+)$/.exec(line)))
      out.push({ kind: 'link', label: m[1]!.trim(), url: m[2]! });
    else out.push({ kind: 'text', text: line });
  }
  return out;
}

/** "Camille Martin" + "(camille@…), CEO" reads "Camille Martin (camille@…), CEO". */
const joined = (lead: string, rest: string) =>
  rest ? `${lead}${/^[,.:;)]/.test(rest) ? '' : ' '}${rest}` : lead;

/** A figure that says nothing happened ("none", "nothing waiting", "0") shows muted. */
const isNone = (v: string) => /^(none|nothing|no |0\b)/i.test(v);

function blockHtml(b: Block): string {
  switch (b.kind) {
    case 'heading':
      return `<h2 style="margin:28px 0 12px;padding:0 0 6px;border-bottom:2px solid ${NAVY};font-size:19px;line-height:1.3;color:${NAVY}">${esc(b.title)}${
        b.sub
          ? ` <span style="font-size:14px;font-weight:400;color:${MUTED};white-space:nowrap">${esc(b.sub)}</span>`
          : ''
      }</h2>`;
    case 'stats':
      // The background sits on the cells, so every tile in the row has the same height.
      return `<table role="presentation" width="100%" style="width:100%;border-collapse:collapse;margin:4px 0 8px"><tr>${b.tiles
        .map(
          (t, i) =>
            `${i ? '<td width="8" style="width:8px;padding:0"></td>' : ''}<td width="${Math.floor(100 / b.tiles.length)}%" style="background:${SURFACE};border-radius:12px;padding:12px 8px;text-align:center;vertical-align:top"><div style="font-size:28px;line-height:1.1;font-weight:700;color:${NAVY}">${esc(t.value)}</div><div style="margin-top:4px;font-size:13px;line-height:1.3;color:${MUTED}">${esc(t.label)}</div></td>`,
        )
        .join('')}</tr></table>`;
    case 'part': {
      const dot = b.attention
        ? `<span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${BRAND};margin-right:8px;vertical-align:middle"></span>`
        : '';
      const value = !b.value
        ? ''
        : isNone(b.value)
          ? ` <span style="color:${MUTED}">${esc(b.value)}</span>`
          : ` <span style="font-weight:700;color:${b.attention ? BRAND : INK}">${esc(b.value)}</span>`;
      return `<p style="margin:16px 0 6px;font-size:16px">${dot}<strong style="color:${NAVY}">${esc(b.label)}</strong>${value ? `<span style="color:${MUTED}"> ·</span>${value}` : ''}</p>`;
    }
    case 'bullets':
      return `<ul style="margin:0 0 8px;padding-left:22px;font-size:15px;line-height:1.5;color:${INK}">${b.items
        .map(
          (it) =>
            `<li style="margin:0 0 6px">${it.rest ? `<strong>${esc(it.lead)}</strong>${/^[,.:;)]/.test(it.rest) ? '' : ' '}<span style="color:${MUTED}">${esc(it.rest)}</span>` : esc(it.lead)}</li>`,
        )
        .join('')}</ul>`;
    case 'note':
      return `<p style="margin:14px 0 4px;padding:8px 12px;background:${SURFACE};border-left:3px solid ${LINE};border-radius:4px;font-size:14px;color:${MUTED}">${esc(b.text)}</p>`;
    case 'link':
      return `<p style="margin:0 0 10px;font-size:14px"><a href="${esc(b.url)}" style="color:${BRAND};font-weight:700;text-decoration:underline">${esc(b.label)} &rarr;</a></p>`;
    case 'text':
      return `<p style="margin:0 0 12px">${esc(b.text)}</p>`;
  }
}

function blockText(b: Block): string {
  switch (b.kind) {
    case 'heading':
      return (b.sub ? `${b.title} (${b.sub})` : b.title).toUpperCase();
    case 'stats':
      return b.tiles.map((t) => `${t.value} ${t.label}`).join(' · ');
    case 'part':
      return b.value ? `${b.label}: ${b.value}` : b.label;
    case 'bullets':
      return b.items.map((it) => `- ${joined(it.lead, it.rest)}`).join('\n');
    case 'link':
      return `${b.label}: ${b.url}`;
    case 'note':
    case 'text':
      return b.text;
  }
}

/** The report as email HTML and as plain-text paragraphs. */
export function outline(lines: readonly string[]) {
  const bs = blocks(lines);
  return { html: bs.map(blockHtml).join('\n'), paragraphs: bs.map(blockText) };
}

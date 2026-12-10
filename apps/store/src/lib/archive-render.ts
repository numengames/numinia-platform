/**
 * An archive text → the HTML the page shows (lib/archive-reader.ts hands the
 * text over already clean).
 *
 * A small renderer of its own, on purpose. The site is published with the
 * Cloudflare adapter, which prerenders inside a Worker runtime, where the
 * native engine of the site's markdown cannot load; the Codex made the same
 * choice. Owning the renderer also lets every link go through the reader
 * (`resolve`), every heading carry the id a link to it expects, and keeps one
 * guarantee: nothing the text says becomes markup.
 *
 *  - every character is escaped; the only tags are the ones drawn here;
 *  - a comment goes; any other raw HTML is shown as the text it is
 *    (only `<br>` is read as a line break);
 *  - a link that would run a script (`javascript:`, `data:`, `vbscript:`) is
 *    shown as its text;
 *  - a link that leaves the platform opens in a new tab, as everywhere on
 *    the site;
 *  - a table sits in a box that scrolls on its own, so a wide one never
 *    widens the page.
 *
 * It reads what the archive writes: headings, paragraphs, nested and task
 * lists, tables, quotes, fenced code, links, bare addresses and the usual
 * inline marks. Indented code, setext headings, reference links, footnotes,
 * images and strikethrough are not used there and are shown as plain text.
 */
import type { Link } from './archive-reader';

/** The id a heading takes: lower case, letters, digits, `-` and `_`, spaces as `-`. */
export function slugOfHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');
}

/** Ids for a page's headings, in order: a repeat takes `-1`, `-2`… */
export function headingIds(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = slugOfHeading(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

interface Env {
  readonly resolve: (href: string) => Link;
  readonly idOf: (text: string) => string;
}

/** Replace until nothing is left to match: removals cannot knit a new match together. */
const dropAll = (text: string, re: RegExp, by = ''): string => {
  let out = text;
  for (let prev = ''; prev !== out;) {
    prev = out;
    out = out.replace(re, by);
  }
  return out;
};

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => ESCAPES[c] as string);

/** What a heading says, without its marks: for its id. */
const plain = (html: string): string =>
  dropAll(html, /<[^>]*>/g)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

// ---- inline ---------------------------------------------------------------

const PUNCT = /[!-/:-@[-`{-~]/;
const SCRIPT = /^[\s\p{Cc}]*(?:javascript|data|vbscript):/iu;
const BARE = /https?:\/\/[^\s<>]+/y;
const COMMENT = /<!--[\s\S]*?-->/y;
const AUTOLINK = /<(https?:\/\/[^\s<>]+)>/y;
const BREAK = /<br\s*\/?>/iy;
const HARD = / {2,}\n/y;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

/** The match of a sticky pattern at `at`, or null. */
function matchAt(pattern: RegExp, src: string, at: number): RegExpExecArray | null {
  pattern.lastIndex = at;
  return pattern.exec(src);
}

function runAt(src: string, at: number, char: string): number {
  let end = at;
  while (src[end] === char) end++;
  return end - at;
}

/** Index just past the code span that opens at `at`, or -1 when it never closes. */
function codeEnd(src: string, at: number): number {
  const length = runAt(src, at, '`');
  let j = at + length;
  while (j < src.length) {
    if (src[j] !== '`') {
      j++;
      continue;
    }
    const run = runAt(src, j, '`');
    if (run === length) return j + run;
    j += run;
  }
  return -1;
}

/** Where scanning goes on after the escape or code span at `j` (which it skips whole). */
function skipOpaque(src: string, j: number): number {
  if (src[j] === '\\') return j + 2;
  const end = codeEnd(src, j);
  return end === -1 ? j + runAt(src, j, '`') : end;
}

/** Index of the `]` that closes the `[` at `at`, or -1. */
function bracketEnd(src: string, at: number): number {
  let depth = 0;
  let j = at;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\' || c === '`') {
      j = skipOpaque(src, j);
      continue;
    }
    if (c === '[') depth++;
    if (c === ']' && --depth === 0) return j;
    j++;
  }
  return -1;
}

/** `(dest "title")` at `at` → the destination and the index past `)`; null when it is not one. */
function destination(src: string, at: number): { href: string; end: number } | null {
  let j = at + 1;
  while (src[j] === ' ') j++;
  let href = '';
  if (src[j] === '<') {
    const close = src.indexOf('>', j);
    if (close === -1) return null;
    href = src.slice(j + 1, close);
    j = close + 1;
  } else {
    let depth = 0;
    while (j < src.length && !SPACE.test(src[j] as string)) {
      const c = src[j] as string;
      if (c === '(') depth++;
      if (c === ')' && depth-- === 0) break;
      href += c;
      j++;
    }
  }
  while (src[j] === ' ') j++;
  const quote = src[j];
  if (quote === '"' || quote === "'") {
    const close = src.indexOf(quote, j + 1);
    if (close === -1) return null;
    j = close + 1;
    while (src[j] === ' ') j++;
  }
  return src[j] === ')' ? { href, end: j + 1 } : null;
}

/** Whether the run of `char` at `at` can open an emphasis. */
function canOpen(src: string, at: number, run: number, char: string): boolean {
  const after = src[at + run];
  const before = src[at - 1];
  if (after === undefined || SPACE.test(after)) return false;
  return char === '*' || before === undefined || !WORD.test(before);
}

/** Whether the run of `char` at `at` can close an emphasis. */
function canClose(src: string, at: number, run: number, char: string): boolean {
  const before = src[at - 1];
  const after = src[at + run];
  if (before === undefined || SPACE.test(before)) return false;
  return char === '*' || after === undefined || !WORD.test(after);
}

/** Index of the run that closes an emphasis of `n` marks whose text starts at `from`, or -1. */
function closerOf(src: string, from: number, char: string, n: number): number {
  let j = from;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\' || c === '`') {
      j = skipOpaque(src, j);
      continue;
    }
    if (c !== char) {
      j++;
      continue;
    }
    const run = runAt(src, j, char);
    if (canClose(src, j, run, char) && run >= n) return j;
    // A shorter emphasis that opens in here is skipped whole.
    const inner = canOpen(src, j, run, char) ? closerOf(src, j + run, char, run) : -1;
    j = inner === -1 ? j + run : inner + run;
  }
  return -1;
}

function link(href: string, text: string, env: Env): string {
  if (SCRIPT.test(href)) return text;
  const to = env.resolve(href.replace(/\\([!-/:-@[-`{-~])/g, '$1'));
  const mark = to.external
    ? ' data-metric="archive-text-external" target="_blank" rel="noopener noreferrer"'
    : ' data-metric="archive-text-link"';
  return `<a href="${esc(to.href)}"${mark}>${text}</a>`;
}

/** Whether a text closes more parentheses than it opens. */
const unclosed = (text: string): boolean => text.split(')').length > text.split('(').length;

const EMPHASIS = ['', '<em>$</em>', '<strong>$</strong>', '<strong><em>$</em></strong>'];

/** One run of text → safe inline HTML. */
function inline(src: string, env: Env, inLink = false): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    const rest = src[i + 1] as string | undefined;
    if (c === '\\') {
      const kept = rest !== undefined && PUNCT.test(rest);
      out += kept ? esc(rest) : rest === '\n' ? '<br>' : '\\';
      i += kept || rest === '\n' ? 2 : 1;
    } else if (c === ' ') {
      const hard = matchAt(HARD, src, i);
      out += hard === null ? ' ' : '<br>';
      i += hard === null ? 1 : hard[0].length;
    } else if (c === '`') {
      const run = runAt(src, i, '`');
      const end = codeEnd(src, i);
      if (end === -1) {
        out += '`'.repeat(run);
        i += run;
      } else {
        let code = src.slice(i + run, end - run).replace(/\n/g, ' ');
        if (code.length > 2 && code.startsWith(' ') && code.endsWith(' ')) code = code.slice(1, -1);
        out += `<code>${esc(code)}</code>`;
        i = end;
      }
    } else if (c === '<') {
      const comment = matchAt(COMMENT, src, i);
      const auto = matchAt(AUTOLINK, src, i);
      const brk = matchAt(BREAK, src, i);
      if (comment !== null) {
        i += comment[0].length;
      } else if (auto !== null) {
        out += link(auto[1] as string, esc(auto[1] as string), env);
        i += auto[0].length;
      } else if (brk !== null) {
        out += '<br>';
        i += brk[0].length;
      } else {
        out += '&lt;';
        i++;
      }
    } else if (c === '[' && !inLink && linkAt(src, i) !== null) {
      const { close, dest } = linkAt(src, i) as {
        close: number;
        dest: { href: string; end: number };
      };
      out += link(dest.href, inline(src.slice(i + 1, close), env, true), env);
      i = dest.end;
    } else if ((c === '*' || c === '_') && emphasisAt(src, i) !== null) {
      const { n, close } = emphasisAt(src, i) as { n: number; close: number };
      // Split, not String#replace: a replacement string reads `$&` and `$'`
      // in the text as patterns.
      const [open, shut] = (EMPHASIS[n] as string).split('$') as [string, string];
      out += open + inline(src.slice(i + n, close), env, inLink) + shut;
      i = close + n;
    } else if (c === '*' || c === '_') {
      const run = runAt(src, i, c);
      out += c.repeat(run);
      i += run;
    } else if (c === 'h' && !inLink && !WORD.test(src[i - 1] ?? ' ') && matchAt(BARE, src, i)) {
      let text = (matchAt(BARE, src, i) as RegExpExecArray)[0];
      // Trailing punctuation belongs to the sentence, and so does a `)` the address never opened.
      while (/[.,;:!?'"*_]$/.test(text) || (text.endsWith(')') && unclosed(text))) {
        text = text.slice(0, -1);
      }
      out += link(text, esc(text), env);
      i += text.length;
    } else {
      out += esc(c);
      i++;
    }
  }
  return out;
}

/** The link that opens at `at`: where its text closes and where it points; null when it is no link. */
function linkAt(
  src: string,
  at: number,
): { close: number; dest: { href: string; end: number } } | null {
  const close = bracketEnd(src, at);
  const dest = close !== -1 && src[close + 1] === '(' ? destination(src, close + 1) : null;
  return dest === null ? null : { close, dest };
}

/** The emphasis that opens at `at` (1 to 3 marks) and where it closes; null when it is only characters. */
function emphasisAt(src: string, at: number): { n: number; close: number } | null {
  const char = src[at] as string;
  const run = runAt(src, at, char);
  if (!canOpen(src, at, run, char)) return null;
  const n = Math.min(run, 3);
  const close = closerOf(src, at + n, char, n);
  if (close !== -1) return { n, close };
  // `***a*:**` is bold around an emphasis that closes early.
  const strong = n === 3 ? closerOf(src, at + 2, char, 2) : -1;
  return strong === -1 ? null : { n: 2, close: strong };
}

// ---- blocks ---------------------------------------------------------------

const FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*([\w+-]*)[^\n]*$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const QUOTE = /^ {0,3}>[ \t]?(.*)$/;
const SEPARATOR = /^ *\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|? *$/;
const TASK = /^\[([ xX])\][ \t]+/;

const indentOf = (line: string): number => line.length - line.trimStart().length;

function isTableAt(lines: readonly string[], at: number): boolean {
  const sep = lines[at + 1];
  return (
    (lines[at] as string).includes('|') &&
    sep !== undefined &&
    sep.includes('|') &&
    SEPARATOR.test(sep)
  );
}

/** Whether a line opens a block of its own, and so ends a paragraph. */
function opensBlock(lines: readonly string[], at: number): boolean {
  const line = lines[at] as string;
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    RULE.test(line) ||
    ITEM.test(line) ||
    QUOTE.test(line) ||
    line.trimStart().startsWith('<!--') ||
    isTableAt(lines, at)
  );
}

function cellsOf(line: string): string[] {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

function table(lines: readonly string[], at: number, env: Env): [string, number] {
  const head = cellsOf(lines[at] as string)
    .map((cell) => `<th>${inline(cell, env)}</th>`)
    .join('');
  let end = at + 2;
  const rows: string[] = [];
  while (end < lines.length && (lines[end] as string).includes('|')) {
    const cells = cellsOf(lines[end] as string).map((cell) => `<td>${inline(cell, env)}</td>`);
    rows.push(`<tr>${cells.join('')}</tr>`);
    end++;
  }
  const body = rows.length === 0 ? '' : `<tbody>${rows.join('')}</tbody>`;
  return [
    `<div class="tablewrap"><table><thead><tr>${head}</tr></thead>${body}</table></div>`,
    end,
  ];
}

interface Item {
  readonly lines: string[];
  readonly width: number;
}

function list(lines: readonly string[], at: number, env: Env): [string, number] {
  const first = ITEM.exec(lines[at] as string) as RegExpExecArray;
  const base = (first[1] as string).length;
  const ordered = /\d/.test(first[2] as string);
  const items: Item[] = [];
  let i = at;
  while (i < lines.length) {
    const line = lines[i] as string;
    const current = items[items.length - 1] as Item;
    if (line.trim() === '') {
      // A blank line stays inside the item only when what follows is indented under it.
      let next = i;
      while (next < lines.length && (lines[next] as string).trim() === '') next++;
      const after = lines[next];
      if (after === undefined || indentOf(after) <= base) {
        // A sibling item after a blank line continues the same list.
        const sibling = after !== undefined && indentOf(after) === base && ITEM.test(after);
        if (!sibling) break;
        i = next;
        continue;
      }
      for (; i < next; i++) current.lines.push('');
      continue;
    }
    const marker = ITEM.exec(line);
    const indent = indentOf(line);
    if (marker !== null && indent === base && /\d/.test(marker[2] as string) !== ordered) {
      // Numbers after bullets (or the other way round) start another list.
      break;
    } else if (marker !== null && indent === base) {
      items.push({
        lines: [marker[3] as string],
        width: indent + (marker[2] as string).length + 1,
      });
    } else if (indent > base) {
      current.lines.push(line.slice(Math.min(indent, current.width)));
    } else if (indent === base && marker === null && !opensBlock(lines, i)) {
      // A line of the item's text that was not indented: it belongs to it.
      current.lines.push(line.trim());
    } else {
      break;
    }
    i++;
  }
  let tasks = false;
  const html = items.map((item) => {
    const task = TASK.exec(item.lines[0] as string);
    let box = '';
    if (task !== null) {
      tasks = true;
      item.lines[0] = (item.lines[0] as string).slice(task[0].length);
      const done = task[1] !== ' ';
      box = `<span class="casilla${done ? ' hecha' : ''}">[${done ? 'x' : ' '}]</span> `;
    }
    const body = blocks(item.lines, env).replace(/^<p>([\s\S]*?)<\/p>/, '$1');
    return `<li>${box}${body}</li>`;
  });
  const start = Number.parseInt(first[2] as string, 10);
  const open = ordered
    ? start === 1
      ? '<ol>'
      : `<ol start="${start}">`
    : tasks
      ? '<ul class="casillas">'
      : '<ul>';
  return [`${open}${html.join('')}${ordered ? '</ol>' : '</ul>'}`, i];
}

function code(lines: readonly string[], at: number, fence: RegExpExecArray): [string, number] {
  const mark = fence[1] as string;
  const closing = new RegExp(`^ {0,3}${mark[0] as string}{${mark.length},}[ \\t]*$`);
  const body: string[] = [];
  let i = at + 1;
  while (i < lines.length && !closing.test(lines[i] as string)) {
    body.push(lines[i] as string);
    i++;
  }
  const lang = fence[2] === '' ? '' : ` class="language-${esc(fence[2] as string)}"`;
  return [`<pre><code${lang}>${esc(body.join('\n'))}\n</code></pre>`, i + 1];
}

function blocks(lines: readonly string[], env: Env): string {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] as string;
    const fence = FENCE.exec(line);
    const heading = HEADING.exec(line);
    if (line.trim() === '') {
      i++;
    } else if (fence !== null) {
      const [html, next] = code(lines, i, fence);
      out.push(html);
      i = next;
    } else if (line.trimStart().startsWith('<!--')) {
      while (i < lines.length && !(lines[i] as string).includes('-->')) i++;
      i++;
    } else if (heading !== null) {
      const level = (heading[1] as string).length;
      const html = inline(heading[2] as string, env);
      out.push(`<h${level} id="${esc(env.idOf(plain(html)))}">${html}</h${level}>`);
      i++;
    } else if (RULE.test(line)) {
      out.push('<hr>');
      i++;
    } else if (QUOTE.test(line)) {
      const inner: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i] as string); i++) {
        inner.push((QUOTE.exec(lines[i] as string) as RegExpExecArray)[1] as string);
      }
      out.push(`<blockquote>${blocks(inner, env)}</blockquote>`);
    } else if (ITEM.test(line)) {
      const [html, next] = list(lines, i, env);
      out.push(html);
      i = next;
    } else if (isTableAt(lines, i)) {
      const [html, next] = table(lines, i, env);
      out.push(html);
      i = next;
    } else {
      // Trailing spaces stay on the inside lines: two of them are a line break.
      const paragraph = [line.trimStart()];
      i++;
      while (i < lines.length && (lines[i] as string).trim() !== '' && !opensBlock(lines, i)) {
        paragraph.push((lines[i] as string).trimStart());
        i++;
      }
      out.push(`<p>${inline(paragraph.join('\n').trimEnd(), env)}</p>`);
    }
  }
  return out.join('\n');
}

/** Markdown → HTML, with the archive's links, ids, tables and raw HTML as above. */
export function renderArchive(markdown: string, resolve: (href: string) => Link): string {
  const lines = markdown.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  return blocks(lines, { resolve, idOf: headingIds() });
}

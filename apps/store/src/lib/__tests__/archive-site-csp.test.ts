/**
 * The transplanted pages against the content security policy. The archive keeps
 * whole documents inside an attribute (`data-text`): their markup is text, so
 * it must neither pass for a style attribute of the page nor put its scripts
 * and styles on the policy's list; and a real style attribute must still be
 * seen by the build when nobody has converted it.
 */

import { parseFragment } from 'parse5';
import { describe, expect, it } from 'vitest';
import { rewritePage, siteFrom, type ArchiveSite } from '../archive-site';
import { inlineScriptBodies, inlineStyleAttributes, inlineStyleBodies } from '../csp-inline';

const SITE = siteFrom(
  'numen-games',
  {
    about: { repo: 'numengames/numinia-archive', ref: 'main', site: 'https://numinia.org' },
    pages: [
      { path: '/', file: 'pages/index.html' },
      { path: '/core', file: 'pages/core.html' },
    ],
  },
  'http://127.0.0.1:3300',
) as ArchiveSite;

/** A sheet as the archive builds it: a document of its own, with its styles and its script. */
const SHEET = [
  '<!DOCTYPE html>',
  '<html lang="es"><head><style>.a{font-family:"Inter"}</style></head><body>',
  '<main><p><span class="u" style="margin:0 0 2px">demo</span> a &lt; b</p></main>',
  "<a href='/core' style='color:inherit'>core</a>",
  '<script>print("/core")</script></body></html>',
].join('\n');

/** As the archive's build writes it: only `&` and `"` escaped. */
const attribute = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const PAGE = `<main id="main"><div class="mt-3" data-wand-render data-ext="html" data-text="${attribute(SHEET)}" data-after="1"><a href="/core">c</a></div></main>`;

/** An attribute's value as a browser reads it, from the first element that has it. */
function valueOf(html: string, name: string): string | undefined {
  const queue: unknown[] = [parseFragment(html)];
  while (queue.length > 0) {
    const node = queue.shift() as {
      attrs?: { name: string; value: string }[];
      childNodes?: unknown[];
    };
    const found = node.attrs?.find((entry) => entry.name === name);
    if (found !== undefined) return found.value;
    queue.push(...(node.childNodes ?? []));
  }
  return undefined;
}

describe('a document kept in an attribute', () => {
  it('trips the policy step as the archive writes it', () => {
    expect(inlineStyleAttributes(PAGE)).toHaveLength(1);
    expect(inlineScriptBodies(PAGE)).toHaveLength(1);
    expect(inlineStyleBodies(PAGE)).toHaveLength(1);
  });

  it('is only text once the page is rewritten: no style attribute, no script, no style block', () => {
    const out = rewritePage(SITE, PAGE);
    expect(inlineStyleAttributes(out)).toEqual([]);
    expect(inlineScriptBodies(out)).toEqual([]);
    expect(inlineStyleBodies(out)).toEqual([]);
  });

  it('reaches the browser character by character, and the page around it is still rewritten', () => {
    const out = rewritePage(SITE, PAGE);
    expect(valueOf(out, 'data-text')).toBe(SHEET);
    expect(valueOf(out, 'data-after')).toBe('1');
    expect(valueOf(out, 'href')).toBe('/es/communities/numen-games/archivo/core/');
  });

  it('reads a single-quoted value the same way', () => {
    const out = rewritePage(SITE, `<i data-text = '<b style="x:y">b</b>'>t</i>`);
    expect(inlineStyleAttributes(out)).toEqual([]);
    expect(valueOf(out, 'data-text')).toBe('<b style="x:y">b</b>');
  });
});

describe('what really belongs to the page', () => {
  it('keeps a value without markup as it was, save the words `style=`', () => {
    const html = `<i title="it's fine" data-tip="use style=x here">t</i>`;
    const out = rewritePage(SITE, html);
    expect(out).toContain(`title="it's fine"`);
    expect(inlineStyleAttributes(html)).toHaveLength(1);
    expect(inlineStyleAttributes(out)).toEqual([]);
    expect(valueOf(out, 'data-tip')).toBe('use style=x here');
  });

  it('keeps the declarations of a style attribute, next to a document in another one', () => {
    const out = rewritePage(SITE, `<i style="color:red" data-text="${attribute(SHEET)}">t</i>`);
    expect(inlineStyleAttributes(out)).toEqual([]);
    expect(valueOf(out, 'data-style')).toBe('{"color":"red"}');
    expect(valueOf(out, 'data-text')).toBe(SHEET);
  });

  it('leaves scripts, style blocks and comments byte by byte, so their hashes hold', () => {
    const script = '<script>const a = \'<b title="<i style=x>">\';</script>';
    const style = '<style>.a::after{content:"<b style=x>"}</style>';
    const comment = '<!-- data-text="<b>" -->';
    expect(rewritePage(SITE, `${script}${style}${comment}`)).toBe(`${script}${style}${comment}`);
  });

  it('is still refused by the build when it carries a style attribute nobody converted', () => {
    const out = rewritePage(SITE, PAGE);
    expect(inlineStyleAttributes(`${out}<b style="left:4px">x</b>`)).toEqual([
      '<b style="left:4px">',
    ]);
  });
});

/**
 * Style attributes of relayed markup become `data-style` (P-24): the same
 * declarations, no `style` attribute, and nothing lost on the way.
 */

import { describe, expect, it } from 'vitest';
import { parseDeclarations, styleToData } from '../style-data';

/** The `data-style` of a tag, parsed back. */
function dataOf(tag: string): Record<string, string> {
  const raw = /data-style="([^"]*)"/.exec(tag)?.[1] ?? '{}';
  const text = raw
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  return JSON.parse(text) as Record<string, string>;
}

describe('parseDeclarations', () => {
  it('reads name: value pairs, trimmed', () => {
    expect(parseDeclarations(' width : 54.4% ; background:rgb(var(--yellow))')).toEqual({
      width: '54.4%',
      background: 'rgb(var(--yellow))',
    });
  });

  it('keeps a semicolon inside parentheses or quotes in its value', () => {
    expect(
      parseDeclarations('background:url(data:image/png;base64,AAAA);--q:\'a;b\';content:"x;y"'),
    ).toEqual({
      background: 'url(data:image/png;base64,AAAA)',
      '--q': "'a;b'",
      content: '"x;y"',
    });
  });

  it('treats an escaped quote as part of the string', () => {
    expect(parseDeclarations("content:'it\\'s;ok';color:red")).toEqual({
      content: "'it\\'s;ok'",
      color: 'red',
    });
  });

  it('drops a declaration without a name or a value, and an unbalanced parenthesis does not run away', () => {
    expect(parseDeclarations(':red;color:;;x;  : y;ok:1)')).toEqual({ ok: '1)' });
    expect(parseDeclarations('')).toEqual({});
  });

  it('keeps !important on the value', () => {
    expect(parseDeclarations('display:block !important')).toEqual({ display: 'block !important' });
  });
});

describe('styleToData', () => {
  it('moves a double-quoted style to data-style', () => {
    const out = styleToData('<i class="ob-sw" style="background:#6c8cff">');
    expect(out).not.toMatch(/\sstyle=/);
    expect(out).toMatch(/^<i class="ob-sw" data-style="/);
    expect(dataOf(out)).toEqual({ background: '#6c8cff' });
    expect(out.endsWith('">')).toBe(true);
  });

  it('moves a single-quoted style and keeps a self-closing end', () => {
    const out = styleToData("<rect x='1' STYLE='fill: red' />");
    expect(out).not.toMatch(/\sstyle=/i);
    expect(out.endsWith('" />')).toBe(true);
    expect(dataOf(out)).toEqual({ fill: 'red' });
  });

  it('decodes the entities of the attribute (&quot;, &#39;, &#x27;, &amp;) before it parses', () => {
    const out = styleToData(
      '<div style="--com-ini:&quot;VI&quot;;--l:url(&#39;/a.png&#39;);--m:&#x27;q&#x27;;--n:a&amp;b;--o:x&nbsp;y;--p:&unknown;">',
    );
    expect(dataOf(out)).toEqual({
      '--com-ini': '"VI"',
      '--l': "url('/a.png')",
      '--m': "'q'",
      '--n': 'a&b',
      '--o': 'x\u00a0y',
      // An entity the table does not know stays as written, and its `;` still ends the declaration.
      '--p': '&unknown',
    });
  });

  it('escapes what could close the attribute or the tag', () => {
    const out = styleToData("<p style=\"content:'\\''; --x:&lt;b&gt;&quot;\">");
    expect(out).not.toMatch(/data-style="[^"]*["<>][^"]*"[^>]*"/);
    expect(dataOf(out)['--x']).toBe('<b>"');
  });

  it('drops an empty or malformed style attribute altogether', () => {
    expect(styleToData('<p class="a" style="">')).toBe('<p class="a">');
    expect(styleToData('<p style=";;:">')).toBe('<p>');
  });

  it('leaves a tag without style, and data-style or title text that looks like it, as it was', () => {
    for (const tag of ['<p class="a">', '<p data-style=\'{"a":"b"}\'>', '<p title="x style=y">']) {
      expect(styleToData(tag)).toBe(tag);
    }
  });

  it('merges into an existing data-style, the style attribute winning', () => {
    const out = styleToData(
      '<b data-style=\'{"left":"1px","top":"2px"}\' style="left: 9px;width:3px">',
    );
    expect(out).not.toMatch(/\sstyle=/);
    expect(dataOf(out)).toEqual({ left: '9px', top: '2px', width: '3px' });
  });

  it('merges as well into an entity-escaped data-style, and stringifies a non-string value', () => {
    const out = styleToData('<b data-style="{&quot;n&quot;:1}" style="x:y">');
    expect(dataOf(out)).toEqual({ n: '1', x: 'y' });
  });

  it.each([
    ['not JSON', '<b data-style="nope" style="x:y">'],
    ['an array', '<b data-style="[1]" style="x:y">'],
    ['null', '<b data-style="null" style="x:y">'],
  ])('replaces a data-style that is %s', (_name, tag) => {
    expect(dataOf(styleToData(tag))).toEqual({ x: 'y' });
  });

  it('is idempotent: a converted tag has nothing left to convert', () => {
    const once = styleToData('<div style="width:5%">');
    expect(styleToData(once)).toBe(once);
  });
});

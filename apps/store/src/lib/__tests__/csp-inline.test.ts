/**
 * The inline-script allowlist of the Content-Security-Policy (MIS-269).
 * What must hold: an executable inline script is found in HTML and in an
 * .astro source, data is not mistaken for code, an external script is not
 * hashed, the hash is the one a browser computes, and a missing or damaged
 * list degrades to today's policy instead of taking a page down.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  HASHES_PATH,
  SCRIPT_HASH_TOKEN,
  STYLE_HASH_TOKEN,
  HEADERS_LINE_LIMIT,
  applyHashes,
  applyScriptHashes,
  inlineScriptBodies,
  inlineStyleAttributes,
  inlineStyleBodies,
  loadInlineHashes,
  loadScriptHashes,
  parseHashList,
  parseStyleList,
  styleHashSources,
  scriptHashSource,
  scriptHashSources,
  sealHeaders,
} from '../csp-inline';

const GOOD = `'sha256-${'A'.repeat(43)}='`;

describe('inlineScriptBodies', () => {
  it('finds classic and module inline scripts', () => {
    const html =
      '<script>var a=1</script><p>x</p><script type="module">import("/x.js")</script>' +
      "<script type='text/javascript'>b()</script><script type=application/javascript>c()</script>";
    expect(inlineScriptBodies(html)).toEqual(['var a=1', 'import("/x.js")', 'b()', 'c()']);
  });

  it('ends a script at a closing tag that carries attributes or whitespace, as a browser does', () => {
    // `</script\t\n bar>` closes the script in a browser: the body must stop there.
    const html = '<script>a()</script\t\n bar><p>x</p><script>b()</script >';
    expect(inlineScriptBodies(html)).toEqual(['a()', 'b()']);
  });

  it('skips external scripts, data blocks and types a browser does not run', () => {
    const html =
      '<script src="/a.js"></script><script type="module" src="/b.js"></script>' +
      '<script type="application/ld+json">{"a":1}</script><script type="importmap">{}</script>' +
      '<script type="speculationrules">{}</script><script type="text/plain">x</script>';
    expect(inlineScriptBodies(html)).toEqual([]);
  });

  it('is not fooled by a > inside a quoted attribute', () => {
    const html = `<script data-t='{"a":"x>y"}'>run()</script><script data-u="a>b">go()</script>`;
    expect(inlineScriptBodies(html)).toEqual(['run()', 'go()']);
  });

  it('keeps the exact bytes of the body, whitespace included', () => {
    expect(inlineScriptBodies('<script>\n  a();\n</script>')).toEqual(['\n  a();\n']);
  });

  it('reads an empty script as an empty body', () => {
    expect(inlineScriptBodies('<script></script>')).toEqual(['']);
  });

  it('in an .astro source takes only is:inline scripts, whatever the attribute braces hold', () => {
    const source = [
      '<script>bundled()</script>',
      '<script is:inline>boot()</script>',
      '<script is:inline data-x={fn((a) => a)}>templated()</script>',
      '<script is:inline type="application/json" set:html={json(x)} />',
      '<script is:inline src="/x.js"></script>',
      '<script data-is:inline-not>other()</script>',
    ].join('\n');
    expect(inlineScriptBodies(source, true)).toEqual(['boot()', 'templated()']);
  });
});

describe('scriptHashSource', () => {
  it('is the base64 SHA-256 of the UTF-8 bytes, quoted as a CSP source', async () => {
    const body = 'console.log("ñ")';
    const expected = createHash('sha256').update(body, 'utf8').digest('base64');
    expect(await scriptHashSource(body)).toBe(`'sha256-${expected}'`);
  });
});

describe('scriptHashSources', () => {
  it('lists each distinct hash once, sorted, from the pages and the .astro sources', async () => {
    const pages = ['<script>b()</script>', '<script>a()</script><script>b()</script>'];
    const astro = ['<script is:inline>c()</script>', '<script>not-shipped()</script>'];
    const list = await scriptHashSources(pages, astro);
    const want = await Promise.all(['a()', 'b()', 'c()'].map(scriptHashSource));
    expect(list).toEqual([...want].sort());
  });

  it('has no sources to add by default', async () => {
    expect(await scriptHashSources(['<script>a()</script>'])).toHaveLength(1);
    expect(await scriptHashSources([])).toEqual([]);
  });
});

describe('parseHashList', () => {
  it('accepts a non-empty list of sha256 sources', () => {
    expect(parseHashList({ scripts: [GOOD] })).toEqual([GOOD]);
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['no scripts key', {}],
    ['scripts not an array', { scripts: 'x' }],
    ['an empty list', { scripts: [] }],
    ['a non-string entry', { scripts: [GOOD, 3] }],
    ['an entry that is not a sha256 source', { scripts: ["'unsafe-inline'"] }],
    ['an unquoted hash', { scripts: [`sha256-${'A'.repeat(43)}=`] }],
  ])('refuses %s', (_name, raw) => {
    expect(parseHashList(raw)).toBeNull();
  });
});

describe('applyScriptHashes', () => {
  const policy = `default-src 'self'; script-src 'self' ${SCRIPT_HASH_TOKEN}; style-src 'self'`;

  it('puts the list where the placeholder is', () => {
    expect(applyScriptHashes(policy, [GOOD, "'sha256-x'"])).toBe(
      `default-src 'self'; script-src 'self' ${GOOD} 'sha256-x'; style-src 'self'`,
    );
  });

  it("falls back to 'unsafe-inline' when there is no list", () => {
    expect(applyScriptHashes(policy, null)).toBe(
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'",
    );
  });

  it('replaces every occurrence', () => {
    expect(applyScriptHashes(`${SCRIPT_HASH_TOKEN}|${SCRIPT_HASH_TOKEN}`, [GOOD])).toBe(
      `${GOOD}|${GOOD}`,
    );
  });
});

describe('loadScriptHashes', () => {
  const answer = (body: unknown, status = 200) => ({
    fetch: (request: Request): Promise<Response> => {
      expect(new URL(request.url).pathname).toBe(HASHES_PATH);
      return Promise.resolve(new Response(JSON.stringify(body), { status }));
    },
  });

  it('reads the list through the assets binding', async () => {
    expect(await loadScriptHashes(answer({ scripts: [GOOD] }), 'https://numinia.com')).toEqual([
      GOOD,
    ]);
  });

  it('answers null without a binding (node, dev)', async () => {
    expect(await loadScriptHashes(undefined, 'https://numinia.com')).toBeNull();
  });

  it('answers null when the file is missing', async () => {
    expect(await loadScriptHashes(answer({}, 404), 'https://numinia.com')).toBeNull();
  });

  it('answers null when the file is damaged', async () => {
    expect(await loadScriptHashes(answer({ scripts: ['x'] }), 'https://numinia.com')).toBeNull();
  });

  it('answers null when the fetch or the JSON fails', async () => {
    const broken = { fetch: () => Promise.reject(new Error('boom')) };
    expect(await loadScriptHashes(broken, 'https://numinia.com')).toBeNull();
    const notJson = { fetch: () => Promise.resolve(new Response('<html>')) };
    expect(await loadScriptHashes(notJson, 'https://numinia.com')).toBeNull();
  });
});

describe('sealHeaders', () => {
  const template = `/*\n  Content-Security-Policy: script-src 'self' ${SCRIPT_HASH_TOKEN}; style-src 'self' ${STYLE_HASH_TOKEN}\n`;

  it('seals the template with the hashes of the built pages and returns the list', async () => {
    const { headers, sources } = await sealHeaders(template, ['<script>a()</script>']);
    expect(sources).toEqual([await scriptHashSource('a()')]);
    expect(headers).toBe(
      `/*\n  Content-Security-Policy: script-src 'self' ${sources[0]}; style-src 'self'\n`,
    );
    expect(headers).not.toContain(SCRIPT_HASH_TOKEN);
  });

  it('counts the .astro sources too', async () => {
    const { sources } = await sealHeaders(
      template,
      ['<script>a()</script>'],
      ['<script is:inline>b()</script>'],
    );
    expect(sources).toHaveLength(2);
  });

  it('keeps the scripts of on-demand pages out of _headers and in the list of the Worker', async () => {
    const many = Array.from({ length: 40 }, (_, i) => `<script>s${i}()</script>`);
    const { headers, sources } = await sealHeaders(template, ['<script>a()</script>'], [], many);
    expect(sources).toHaveLength(41);
    expect(sources).toContain(await scriptHashSource('s0()'));
    expect(headers).toContain(await scriptHashSource('a()'));
    expect(headers).not.toContain(await scriptHashSource('s0()'));
  });

  it('lists the styles of on-demand pages too, and keeps them out of _headers', async () => {
    const page = '<style>.b{}</style>';
    const sealed = await sealHeaders(template, ['<script>a()</script>'], [], [page]);
    const hash = await scriptHashSource('.b{}');
    expect(sealed.styles).toEqual([hash]);
    expect(sealed.headers).not.toContain(hash);
  });

  it('refuses a template without the placeholder', async () => {
    await expect(sealHeaders('/*\n  X: y\n', ['<script>a()</script>'])).rejects.toThrow(
      /has no \{\{INLINE_SCRIPT_HASHES\}\}/,
    );
  });

  it('refuses pages with no inline script at all: the scan would be broken', async () => {
    await expect(sealHeaders(template, ['<p>none</p>'])).rejects.toThrow(/no inline script/);
  });

  it("refuses a line past Cloudflare's limit", async () => {
    const many = Array.from({ length: 40 }, (_, i) => `<script>s${i}()</script>`);
    await expect(sealHeaders(template, many)).rejects.toThrow(
      new RegExp(`past|limit is ${HEADERS_LINE_LIMIT}`),
    );
  });
});

const STYLE_PAGE = '<script>a()</script><style>.a{color:red}</style>';

describe('inlineStyleBodies', () => {
  it('finds the bodies of inline <style> blocks, bytes exact', () => {
    expect(
      inlineStyleBodies('<style>.a{}</style><p/><style media="print">\n.b{}\n</style>'),
    ).toEqual(['.a{}', '\n.b{}\n']);
  });

  it('is not fooled by a > inside a quoted attribute', () => {
    expect(inlineStyleBodies('<style data-x="a>b">.c{}</style>')).toEqual(['.c{}']);
  });

  it('in an .astro source takes only is:inline blocks, whatever the attribute braces hold', () => {
    const source =
      '<style>.bundled{}</style><style is:inline>.shipped{}</style><style is:global>.g{}</style>';
    expect(inlineStyleBodies(source, true)).toEqual(['.shipped{}']);
    expect(inlineStyleBodies(source)).toHaveLength(3);
  });

  it('reads an empty block as an empty body', () => {
    expect(inlineStyleBodies('<style></style>')).toEqual(['']);
  });
});

describe('inlineStyleAttributes', () => {
  it('returns the start tags that carry a style attribute', () => {
    expect(
      inlineStyleAttributes('<p class="a" style="color:red">x</p><b STYLE=\'x\'>y</b>'),
    ).toEqual(['<p class="a" style="color:red">', "<b STYLE='x'>"]);
  });

  it('ignores data-style, aria text, scripts, style blocks and comments', () => {
    const page =
      '<p data-style="{}" title="style=x">a</p><script>el.innerHTML = \'<i style="x">\'</script>' +
      '<style>.a::after{content:"style=x"}</style><!-- <b style="x"> --><p>style="x"</p>';
    expect(inlineStyleAttributes(page)).toEqual([]);
  });

  it('is not fooled by a > inside a quoted attribute value', () => {
    expect(inlineStyleAttributes('<a title="a>b" style="x">t</a>')).toEqual([
      '<a title="a>b" style="x">',
    ]);
  });
});

describe('styleHashSources', () => {
  it('lists each distinct style hash once, sorted, from pages and .astro sources', async () => {
    const sources = await styleHashSources(
      [STYLE_PAGE, '<style>.a{color:red}</style><style>.b{}</style>'],
      ['<style is:inline>.c{}</style>', '<style>.not-shipped{}</style>'],
    );
    expect(sources).toHaveLength(3);
    expect(sources).toEqual([...sources].sort());
    expect(sources).toContain(await scriptHashSource('.a{color:red}'));
  });

  it('has no sources to add by default', async () => {
    expect(await styleHashSources(['<p>none</p>'])).toEqual([]);
  });
});

describe('parseStyleList', () => {
  it('accepts a list of sha256 sources, empty included', () => {
    expect(parseStyleList({ styles: [GOOD] })).toEqual([GOOD]);
    expect(parseStyleList({ styles: [] })).toEqual([]);
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['no styles key', { scripts: [GOOD] }],
    ['styles not an array', { styles: 'x' }],
    ['a non-string entry', { styles: [GOOD, 3] }],
    ['an unsafe-inline entry', { styles: ["'unsafe-inline'"] }],
  ])('refuses %s', (_name, raw) => {
    expect(parseStyleList(raw)).toBeNull();
  });
});

describe('applyHashes', () => {
  const policy = `script-src 'self' ${SCRIPT_HASH_TOKEN}; style-src 'self' ${STYLE_HASH_TOKEN}; img-src 'self'`;

  it('fills both placeholders', () => {
    expect(applyHashes(policy, [GOOD], ["'sha256-s'"])).toBe(
      `script-src 'self' ${GOOD}; style-src 'self' 'sha256-s'; img-src 'self'`,
    );
  });

  it('leaves style-src bare when the build has no inline style at all', () => {
    expect(applyHashes(policy, [GOOD], [])).toBe(
      `script-src 'self' ${GOOD}; style-src 'self'; img-src 'self'`,
    );
  });

  it("falls back to 'unsafe-inline' for a list that could not be read", () => {
    expect(applyHashes(policy, null, null)).toBe(
      "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self'",
    );
  });
});

describe('loadInlineHashes', () => {
  const answer = (body: unknown, status = 200) => ({
    fetch: (): Promise<Response> => Promise.resolve(new Response(JSON.stringify(body), { status })),
  });

  it('reads both lists through the assets binding', async () => {
    expect(
      await loadInlineHashes(answer({ scripts: [GOOD], styles: [GOOD] }), 'https://numinia.com'),
    ).toEqual({ scripts: [GOOD], styles: [GOOD] });
  });

  it('answers a null style list for a file that predates it', async () => {
    expect(await loadInlineHashes(answer({ scripts: [GOOD] }), 'https://numinia.com')).toEqual({
      scripts: [GOOD],
      styles: null,
    });
  });

  it('answers null without a binding, on a missing or damaged file, and on a failed fetch', async () => {
    expect(await loadInlineHashes(undefined, 'https://numinia.com')).toBeNull();
    expect(await loadInlineHashes(answer({}, 404), 'https://numinia.com')).toBeNull();
    expect(await loadInlineHashes(answer({ scripts: ['x'] }), 'https://numinia.com')).toBeNull();
    expect(
      await loadInlineHashes(
        { fetch: () => Promise.reject(new Error('boom')) },
        'https://numinia.com',
      ),
    ).toBeNull();
  });
});

describe('sealHeaders and inline styles', () => {
  const template = `/*\n  Content-Security-Policy: script-src 'self' ${SCRIPT_HASH_TOKEN}; style-src 'self' ${STYLE_HASH_TOKEN}\n`;

  it('seals style-src with the hashes of the inline style blocks and returns the list', async () => {
    const sealed = await sealHeaders(template, [STYLE_PAGE]);
    expect(sealed.styles).toEqual([await scriptHashSource('.a{color:red}')]);
    expect(sealed.headers).toContain(`style-src 'self' ${sealed.styles[0]}`);
    expect(sealed.headers).not.toContain(STYLE_HASH_TOKEN);
    expect(sealed.headers).not.toContain('unsafe-inline');
  });

  it('allows the screen-change opt-in the layout writes before any script or stylesheet', async () => {
    const layout = readFileSync(new URL('../../layouts/BaseLayout.astro', import.meta.url), 'utf8');
    const start = layout.split('<head>')[1]?.split(/<script|<link|<\/head>/i)[0] ?? '';
    const rule = '@view-transition{navigation:auto}';
    expect(inlineStyleBodies(start, true)).toEqual([rule]);
    const sealed = await sealHeaders(template, ['<script>a()</script>'], [layout]);
    const hash = `'sha256-${createHash('sha256').update(rule).digest('base64')}'`;
    expect(sealed.styles).toContain(hash);
    expect(sealed.headers).toContain(hash);
    expect(sealed.headers).not.toContain('unsafe-inline');
  });

  it('refuses a template without the style placeholder', async () => {
    const old = `/*\n  Content-Security-Policy: script-src 'self' ${SCRIPT_HASH_TOKEN}; style-src 'self' 'unsafe-inline'\n`;
    await expect(sealHeaders(old, ['<script>a()</script>'])).rejects.toThrow(
      /has no \{\{INLINE_STYLE_HASHES\}\}/,
    );
  });

  it('fails the build when a built page still carries a style attribute', async () => {
    await expect(
      sealHeaders(template, ['<script>a()</script><div style="left:4px">x</div>']),
    ).rejects.toThrow(/style attribute.*<div style="left:4px">/);
  });

  it('names at most three offenders and counts them all', async () => {
    const page = `<script>a()</script>${'<i style="a:b"></i>'.repeat(5)}`;
    await expect(sealHeaders(template, [page])).rejects.toThrow(/5 .*style attribute/);
  });
});

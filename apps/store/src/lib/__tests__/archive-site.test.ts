/**
 * The transplanted archive's addresses: where each page, twin and file of
 * numinia.org stands in the platform, and the rewrite of a page's HTML.
 */

import { describe, expect, it } from 'vitest';
import {
  FORGE_DEFAULT,
  assetUrl,
  forgeOrigin,
  linkOf,
  pageUrl,
  rewritePage,
  routes,
  siteFrom,
  stylesheetsOf,
  twinUrl,
  type ArchiveSite,
} from '../archive-site';

const row = (path: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  path,
  file: `pages${path === '/' ? '/index' : path}.html`,
  kind: 'document',
  title: path,
  ...extra,
});

const MANIFEST = {
  about: { repo: 'numengames/numinia-archive', ref: 'main', site: 'https://numinia.org/' },
  pages: [
    row('/', {
      kind: 'home',
      md: 'md/home.md',
      description: 'The archive',
      stylesheets: ['/_astro/Layout.x.css'],
    }),
    row('/core', {
      md: 'md/core.md',
      fullTitle: 'The core — full',
      inlineStyles: ['styles/abc.css'],
      wayfinder: 'wayfinder/core.html',
    }),
    row('/standards/std-009', { md: 'md/standards/std-009.md' }),
    row('/en/notes'),
    row('/brand'),
    row('/manual', { md: 'md/manual.md' }),
    row('/manual/ch-1'),
    row('/nodescription', { title: undefined }),
  ],
  redirects: [
    { from: '/about', to: '/' },
    { from: '/about.md', to: '/home.md' },
    { from: 1, to: '/' },
    'junk',
  ],
};

const SITE = siteFrom('numen-games', MANIFEST, 'http://127.0.0.1:3300') as ArchiveSite;
const ROOM = '/es/communities/numen-games/archivo';

describe('forgeOrigin', () => {
  it('takes an http(s) origin, without a trailing slash', () => {
    expect(forgeOrigin('https://forge.example/')).toBe('https://forge.example');
    expect(forgeOrigin(' http://10.0.0.2:3000 ')).toBe('http://10.0.0.2:3000');
  });

  it('falls back to the local forge', () => {
    expect(forgeOrigin(undefined)).toBe(FORGE_DEFAULT);
    expect(forgeOrigin('')).toBe(FORGE_DEFAULT);
    expect(forgeOrigin('ftp://x')).toBe(FORGE_DEFAULT);
    expect(forgeOrigin('https://forge.example/path')).toBe(FORGE_DEFAULT);
  });
});

describe('siteFrom', () => {
  it('reads the pages, the redirects and the text twins', () => {
    expect(SITE.origin).toBe('https://numinia.org');
    expect(SITE.repo).toBe('numengames/numinia-archive');
    expect(SITE.pages.get('/core')?.fullTitle).toBe('The core — full');
    expect(SITE.pages.get('/nodescription')?.title).toBe('/nodescription');
    expect(SITE.pages.get('/')?.description).toBe('The archive');
    expect(SITE.pages.get('/core')?.wayfinder).toBe('wayfinder/core.html');
    expect(SITE.pages.get('/')?.wayfinder).toBeUndefined();
    expect(SITE.pages.get('/standards/std-009')?.kind).toBe('document');
    expect(SITE.redirects.get('/about')).toBe('/');
    expect(SITE.redirects.size).toBe(2);
    expect(SITE.twins.has('core.md')).toBe(true);
  });

  it("leaves the manual's pages to the Codex", () => {
    expect(SITE.pages.has('/manual')).toBe(false);
    expect(SITE.pages.has('/manual/ch-1')).toBe(false);
    expect(SITE.twins.has('manual.md')).toBe(true);
  });

  it('refuses what is malformed', () => {
    const about = MANIFEST.about;
    const home = [row('/')];
    expect(siteFrom('x', null, 'f')).toBeNull();
    expect(siteFrom('x', {}, 'f')).toBeNull();
    expect(siteFrom('x', { about, pages: 1 }, 'f')).toBeNull();
    expect(siteFrom('x', { about: 1, pages: home }, 'f')).toBeNull();
    expect(siteFrom('x', { about: { ...about, repo: undefined }, pages: home }, 'f')).toBeNull();
    expect(siteFrom('x', { about: { ...about, ref: undefined }, pages: home }, 'f')).toBeNull();
    expect(siteFrom('x', { about: { ...about, site: undefined }, pages: home }, 'f')).toBeNull();
    expect(siteFrom('x', { about, pages: [1] }, 'f')).toBeNull();
    expect(siteFrom('x', { about, pages: [{ file: 'a' }] }, 'f')).toBeNull();
    expect(siteFrom('x', { about, pages: [{ path: 'core', file: 'a' }] }, 'f')).toBeNull();
    expect(siteFrom('x', { about, pages: [{ path: '/core' }] }, 'f')).toBeNull();
    expect(siteFrom('x', { about, pages: [row('/core')] }, 'f')).toBeNull();
  });

  it('works without redirects, defaulting a page with no kind', () => {
    const site = siteFrom(
      'x',
      { about: MANIFEST.about, pages: [{ path: '/', file: 'pages/index.html' }] },
      'f',
    );
    expect(site?.redirects.size).toBe(0);
    expect(site?.pages.get('/')?.kind).toBe('document');
    expect(site?.pages.get('/')?.stylesheets).toEqual([]);
  });
});

describe('addresses', () => {
  it("puts a page in the community's Archivo", () => {
    expect(pageUrl(SITE, '/')).toBe(`${ROOM}/`);
    expect(pageUrl(SITE, '/core')).toBe(`${ROOM}/core/`);
    expect(pageUrl(SITE, '/en/notes')).toBe(`${ROOM}/_en/notes/`);
  });

  it('serves static files and twins', () => {
    expect(assetUrl(SITE, '/icons.svg')).toBe('/archivo-assets/numen-games/icons.svg');
    expect(assetUrl(SITE, '_astro/a.js')).toBe('/archivo-assets/numen-games/_astro/a.js');
    expect(twinUrl(SITE, 'core.md')).toBe(`${ROOM}/core.md`);
  });

  it("lists a page's scoped stylesheets in the order it links them", () => {
    expect(stylesheetsOf(SITE, SITE.pages.get('/core')!)).toEqual([
      '/archivo-assets/numen-games/suma/inline-abc.css',
    ]);
    expect(stylesheetsOf(SITE, SITE.pages.get('/')!)).toEqual([
      '/archivo-assets/numen-games/suma/Layout.x.css',
    ]);
  });

  it('routes every page but the home', () => {
    expect(routes(SITE).map((entry) => entry.slug)).toEqual([
      'brand',
      'core',
      '_en/notes',
      'nodescription',
      'standards/std-009',
    ]);
    expect(routes(SITE)[1]).toEqual({ slug: 'core', path: '/core' });
  });
});

describe('linkOf', () => {
  const open = (href: string) => linkOf(SITE, href);

  it('keeps pages in the platform', () => {
    expect(open('/core')).toEqual({ href: `${ROOM}/core/`, external: false, known: true });
    expect(open('/core/')).toEqual({ href: `${ROOM}/core/`, external: false, known: true });
    expect(open('/core#why')).toEqual({ href: `${ROOM}/core/#why`, external: false, known: true });
    expect(open('/core?a=1#b').href).toBe(`${ROOM}/core/?a=1#b`);
    expect(open('/').href).toBe(`${ROOM}/`);
    expect(open('https://numinia.org').href).toBe(`${ROOM}/`);
    expect(open('https://numinia.org/core#x').href).toBe(`${ROOM}/core/#x`);
  });

  it("follows the archive's own redirects", () => {
    expect(open('/about').href).toBe(`${ROOM}/`);
    expect(open('/about.md').href).toBe(`${ROOM}/home.md`);
  });

  it('serves text twins next to their page', () => {
    expect(open('/core.md').href).toBe(`${ROOM}/core.md`);
    expect(open('/standards/std-009.md').href).toBe(`${ROOM}/standards/std-009.md`);
  });

  it('serves the archive files from the statics', () => {
    expect(open('/_astro/a.js').href).toBe('/archivo-assets/numen-games/_astro/a.js');
    expect(open('/pagefind/pagefind.js').href).toBe(
      '/archivo-assets/numen-games/pagefind/pagefind.js',
    );
    expect(open('/icons.svg#i-copy').href).toBe('/archivo-assets/numen-games/icons.svg#i-copy');
    expect(open('/llms.txt').href).toBe('/archivo-assets/numen-games/llms.txt');
    expect(open('/design/kit.zip').known).toBe(true);
  });

  it('sends the role-playing manual to the Codex', () => {
    expect(open('/manual').href).toBe('/es/lap/codex/');
    expect(open('/manual/ch-1#x').href).toBe('/es/lap/codex/');
    expect(open('https://numinia.org/manual/ch-1').href).toBe('/es/lap/codex/');
    expect(open('/manual').external).toBe(false);
  });

  it("sends the archive's GitHub repository to the forge", () => {
    const base = 'http://127.0.0.1:3300/numengames/numinia-archive';
    const github = 'https://github.com/numengames/numinia-archive';
    expect(open(`${github}/blob/main/standards/STD-030.md`)).toEqual({
      href: `${base}/src/branch/main/standards/STD-030.md`,
      external: true,
      known: true,
    });
    expect(open(`${github}/tree/main/agents`).href).toBe(`${base}/src/branch/main/agents`);
    expect(open(`${github}/raw/main/a.csv`).href).toBe(`${base}/raw/branch/main/a.csv`);
    expect(open(`${github}/commits/main`).href).toBe(`${base}/commits/branch/main`);
    expect(open(`${github}/blob/main`).href).toBe(`${base}/src/branch/main`);
    expect(open(github).href).toBe(base);
    expect(open(`${github}/issues/3`).href).toBe(base);
    expect(open(`${github}?tab=readme`).href).toBe(base);
  });

  it('leaves the rest of the web as it is, outside', () => {
    expect(open('https://example.org/a')).toEqual({
      href: 'https://example.org/a',
      external: true,
      known: false,
    });
    expect(open('//cdn.example/a').external).toBe(true);
    expect(open('https://github.com/other/repo').external).toBe(true);
    expect(open('/nowhere')).toEqual({
      href: 'https://numinia.org/nowhere',
      external: true,
      known: false,
    });
    expect(open('/nowhere?x=1#y').href).toBe('https://numinia.org/nowhere?x=1#y');
  });

  it('does not touch what is not an address of the site', () => {
    expect(open('#top')).toEqual({ href: '#top', external: false, known: false });
    expect(open('mailto:a@b.c').external).toBe(false);
    expect(open('javascript:void(0)').known).toBe(false);
    expect(open('relative/path')).toEqual({ href: 'relative/path', external: false, known: false });
  });
});

describe('rewritePage', () => {
  const page = (html: string): string => rewritePage(SITE, html);

  it('moves a style attribute to data-style (the policy refuses the attribute), in text and in svg', () => {
    const out = page(
      '<p><i class="sw" style="background:#6c8cff">x</i><svg><rect style="fill:red"/></svg></p>' +
        '<script>const a = \'<b style="x:y">\';</script><style>.a{color:red}</style>',
    );
    expect(out.split('<script>')[0]).not.toMatch(/<[a-z][^>]*\sstyle=/i);
    expect(out).toContain('data-style="{&quot;background&quot;:&quot;#6c8cff&quot;}"');
    expect(out).toContain('<rect data-style="{&quot;fill&quot;:&quot;red&quot;}"/>');
    // Scripts and style blocks are text, not markup: untouched.
    expect(out).toContain('<script>const a = \'<b style="x:y">\';</script>');
    expect(out).toContain('<style>.a{color:red}</style>');
  });

  it("turns the archive's <main> into a div of its own", () => {
    expect(page('<main id="main"><p>a</p></main>')).toBe(
      '<div id="suma-main" class="suma-main"><p>a</p></div>',
    );
  });

  it('rewrites every address attribute and opens outside links in a new tab', () => {
    const out = page(
      '<a href="/core">c</a><a href="https://github.com/numengames/numinia-archive/blob/main/a.md">g</a>' +
        '<a href="https://example.org" target="_self">x</a><a href="/nowhere"/>' +
        '<button data-md-url=\'/core.md\' data-book="/brand"></button><svg><use href="/icons.svg#i-x"/></svg>' +
        '<img src="/_astro/a.png">',
    );
    expect(out).toContain(`<a href="${ROOM}/core/">c</a>`);
    expect(out).toContain(
      '<a href="http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/a.md" target="_blank" rel="noopener noreferrer">g</a>',
    );
    expect(out).toContain('<a href="https://example.org" target="_self">x</a>');
    expect(out).toContain(
      '<a href="https://numinia.org/nowhere" target="_blank" rel="noopener noreferrer">',
    );
    expect(out).toContain(`data-md-url="${ROOM}/core.md"`);
    expect(out).toContain(`data-book="${ROOM}/brand/"`);
    expect(out).toContain('href="/archivo-assets/numen-games/icons.svg#i-x"');
    expect(out).toContain('src="/archivo-assets/numen-games/_astro/a.png"');
  });

  it('rewrites the addresses a page script names, and nothing else in it', () => {
    const out = page(
      '<script>const a="/core",b=`/standards/std-009`,c="/nowhere",d="/",e="/core.md";fetch(e)</script>',
    );
    expect(out).toContain(`"${ROOM}/core/"`);
    expect(out).toContain(`\`${ROOM}/standards/std-009/\``);
    expect(out).toContain('"/nowhere"');
    expect(out).toContain('d="/"');
    expect(out).toContain(`e="${ROOM}/core.md"`);
  });

  it('leaves JSON blocks and styles alone, and rewrites the src of a script', () => {
    const json = '<script type="application/json" id="d">{"u":"/core"}</script>';
    const style = '<style>a{background:url("/core")}</style>';
    expect(page(json)).toBe(json);
    expect(page(style)).toBe(style);
    expect(page('<script src="/_astro/a.js" type="module"></script>')).toBe(
      '<script src="/archivo-assets/numen-games/_astro/a.js" type="module"></script>',
    );
  });

  it('leaves text between tags as it is', () => {
    expect(page('<p>see /core and href="/core"</p>')).toBe('<p>see /core and href="/core"</p>');
  });

  it("gives the toolbar's source button the forge's mark and words, and a metric id", () => {
    const github = 'https://github.com/numengames/numinia-archive/blob/main/standards/STD-009.md';
    const out = page(
      `<a href="${github}" target="_blank" rel="noopener noreferrer" class="doc-icon" aria-label="Open STD-009.md in the repository" data-tip="See the original on GitHub">` +
        '<svg><use href="/icons.svg#i-github-logo"></use></svg></a>',
    );
    expect(out).toContain(
      'aria-label="View in the forge" data-tip="View in the forge" data-metric="archive-doc-source"',
    );
    expect(out).not.toContain('GitHub');
    expect(out).not.toContain('i-github-logo');
    expect(out).toContain('href="/archivo-assets/numen-games/icons.svg#i-git-branch"');
    expect(out).toContain(
      'href="http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/standards/STD-009.md"',
    );
  });

  it('leaves other anchors and icons as they are', () => {
    const out = page(
      '<a href="/core" data-tip="Another tip" aria-label="Open the core">c</a><svg><use href="/icons.svg#i-copy"></use></svg>',
    );
    expect(out).toContain(
      `<a href="${ROOM}/core/" data-tip="Another tip" aria-label="Open the core">`,
    );
    expect(out).toContain('#i-copy');
  });
});

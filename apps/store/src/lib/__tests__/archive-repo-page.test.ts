/**
 * The pages of a community's archive (lib/archive-repo-page.ts): which files
 * feed a community, the page model, the search index, the wayfinder strip and
 * the transplanted document toolbar.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildArchive, type Archive, type RepoFile, type RepoSource } from '../archive-repo';
import {
  pageAt,
  pickRepo,
  plainText,
  repoCommunities,
  repoTreesFrom,
  scopeOf,
  searchIndexOf,
  sourcePath,
  titleOf,
  toolbarChunk,
  toolbarFor,
  trailOf,
  twinHref,
  twinOf,
  wayfinderOf,
  type ArchivePage,
  type RepoTree,
} from '../archive-repo-page';
import { rewritePage, siteFrom } from '../archive-site';

const SOURCE: RepoSource = { forge: 'http://forge.test', repo: 'org-acme/archive', ref: 'main' };
const ROOM = '/es/communities/acme/archivo/';

function archiveOf(files: readonly RepoFile[], name = 'Acme'): Archive {
  return buildArchive({ community: 'acme', name, source: SOURCE, files });
}

const FILES: readonly RepoFile[] = [
  { path: 'README.md', raw: '# Acme archive\n\nWe make **things**.\n' },
  {
    path: 'canon/C-001-mission.md',
    raw: '---\ntitle: Mission\nlicense: CC0\n---\n\n# Mission\n\nWe [exist](C-002-vision.md) because `x`.\n',
  },
  {
    path: 'canon/C-002-vision.md',
    raw: '# Vision\n\nSee the <b>horizon</b>.\n\n```js\nconst hidden = 1;\n```\n\nEnd.\n',
  },
  { path: 'notes/idea.md', raw: '# Idea\n\nA loose note.\n' },
  { path: 'changelog.md', raw: '# Changelog\n\nPlaced by its file name.\n' },
  { path: 'top.md', raw: '---\nbook: solo\n---\n\nNo heading here.\n' },
  {
    path: 'docs/a.md',
    raw: '---\ntitle: Guide A\nsection: Finance\nbook: guide\nbook_order: 1\n---\n\nBody A.\n',
  },
  {
    path: 'extra/b.md',
    raw: '---\ntitle: Guide B\nbook: guide\nbook_order: 2\n---\n\nBody B.\n',
  },
];

const ARCHIVE = archiveOf(FILES);

function docAt(path: string): Archive['docs'][number] {
  const doc = ARCHIVE.docs.find((entry) => entry.path === path);
  if (doc === undefined) throw new Error(`no document ${path}`);
  return doc;
}

function seriesAt(folder: string): Archive['series'][number] {
  const series = ARCHIVE.series.find((entry) => entry.folder === folder);
  if (series === undefined) throw new Error(`no series ${folder}`);
  return series;
}

function bookAt(slug: string): Archive['books'][number] {
  const book = ARCHIVE.books.find((entry) => entry.slug === slug);
  if (book === undefined) throw new Error(`no book ${slug}`);
  return book;
}

const docPage = (path: string): ArchivePage => ({ kind: 'document', doc: docAt(path) });
const seriesPage = (folder: string): ArchivePage => ({
  kind: 'series',
  series: seriesAt(folder),
});
const bookPage = (slug: string): ArchivePage => ({ kind: 'book', book: bookAt(slug) });
const HOME: ArchivePage = { kind: 'home' };

describe('which files make a community archive', () => {
  const sources = {
    '/lore/archive-repo/acme/source.json': {
      forge: 'http://forge.test///',
      repo: 'org-acme/archive',
      ref: 'main',
    },
    '/lore/archive-repo/empty/source.json': { forge: 'http://f', repo: 'org-e/x', ref: 'main' },
    '/lore/archive-repo/broken/source.json': { forge: 'http://f', repo: 3, ref: 'main' },
    '/lore/archive-repo/null/source.json': null,
    '/lore/archive-repo/text/source.json': 'nope',
    '/lore/archive-repo/noforge/source.json': { repo: 'a/b', ref: 'main' },
    '/lore/archive-repo/noref/source.json': { forge: 'http://f', repo: 'a/b' },
    '/lore/elsewhere/other/source.json': { forge: 'http://f', repo: 'a/b', ref: 'main' },
  };
  const texts = {
    '/lore/archive-repo/acme/files/canon/C-001.md': '# One',
    '/lore/archive-repo/acme/files/README.MD': '# Home',
    '/lore/archive-repo/acme/files/notes.txt': 'not markdown',
    '/lore/archive-repo/broken/files/a.md': '# Never',
    '/lore/archive-repo/stranger/files/a.md': '# No source',
    '/lore/archive-repo/other/files/a.md': '# No match',
    '/lore/archive-repo/null/files/a.md': '# Null source',
  };

  it('pairs each community source with its own markdown files', () => {
    const trees = repoTreesFrom(sources, texts);
    expect([...trees.keys()]).toEqual(['acme']);
    const acme = trees.get('acme');
    expect(acme?.source).toEqual({
      forge: 'http://forge.test',
      repo: 'org-acme/archive',
      ref: 'main',
    });
    expect(acme?.files).toEqual([
      { path: 'canon/C-001.md', raw: '# One' },
      { path: 'README.MD', raw: '# Home' },
    ]);
  });

  it('skips a community without files, with a malformed source or outside the folder', () => {
    const trees = repoTreesFrom(sources, texts);
    for (const id of ['empty', 'broken', 'null', 'text', 'noforge', 'noref', 'other', 'stranger']) {
      expect(trees.has(id)).toBe(false);
    }
    expect(repoTreesFrom({}, texts).size).toBe(0);
  });

  const tree = (repo: string): RepoTree => ({ source: { ...SOURCE, repo }, files: [] });
  const real = new Map([
    ['a', tree('real-a')],
    ['b', tree('real-b')],
  ]);
  const fixture = new Map([
    ['b', tree('fix-b')],
    ['c', tree('fix-c')],
  ]);

  it('picks the fetched files first, the snapshot when none or when forced', () => {
    expect(pickRepo('a', false, real, fixture)?.source.repo).toBe('real-a');
    expect(pickRepo('b', false, real, fixture)?.source.repo).toBe('real-b');
    expect(pickRepo('c', false, real, fixture)?.source.repo).toBe('fix-c');
    expect(pickRepo('b', true, real, fixture)?.source.repo).toBe('fix-b');
    expect(pickRepo('a', true, real, fixture)).toBeUndefined();
    expect(pickRepo('z', false, real, fixture)).toBeUndefined();
  });

  it('lists the communities with files, sorted and without repeats', () => {
    expect(repoCommunities(false, real, fixture)).toEqual(['a', 'b', 'c']);
    expect(repoCommunities(true, real, fixture)).toEqual(['b', 'c']);
    expect(repoCommunities(false, new Map(), new Map())).toEqual([]);
  });
});

describe('pageAt', () => {
  it('finds the home, a document, a series and a book by address', () => {
    expect(pageAt(ARCHIVE, '')).toEqual({ kind: 'home' });
    const doc = docAt('canon/C-001-mission.md');
    expect(pageAt(ARCHIVE, doc.slug)).toEqual({ kind: 'document', doc });
    const series = seriesAt('notes');
    expect(pageAt(ARCHIVE, series.slug)).toEqual({ kind: 'series', series });
    const book = bookAt('canon-book');
    expect(pageAt(ARCHIVE, 'canon-book')).toEqual({ kind: 'book', book });
  });

  it('is undefined for an address the archive does not have', () => {
    expect(pageAt(ARCHIVE, 'nothing/here')).toBeUndefined();
  });
});

describe('trailOf', () => {
  it('is the home alone at the home, named after the archive', () => {
    expect(trailOf(ARCHIVE, HOME)).toEqual([{ label: 'Acme', href: ROOM }]);
  });

  it('puts a book under the home', () => {
    expect(trailOf(ARCHIVE, bookPage('canon-book'))).toEqual([
      { label: 'Acme', href: ROOM },
      { label: 'Canon', href: `${ROOM}canon-book/` },
    ]);
  });

  it('puts a series under its section, when it has one', () => {
    expect(trailOf(ARCHIVE, seriesPage('canon'))).toEqual([
      { label: 'Acme', href: ROOM },
      { label: 'Strategy and governance', href: `${ROOM}#strategy-and-governance` },
      { label: 'Canon', href: `${ROOM}canon/` },
    ]);
    expect(trailOf(ARCHIVE, seriesPage('notes')).map((crumb) => crumb.label)).toEqual([
      'Acme',
      'Notes',
    ]);
  });

  it('walks a document from the home through its section and series, ending on its id', () => {
    expect(trailOf(ARCHIVE, docPage('canon/C-001-mission.md'))).toEqual([
      { label: 'Acme', href: ROOM },
      { label: 'Strategy and governance', href: `${ROOM}#strategy-and-governance` },
      { label: 'Canon', href: `${ROOM}canon/` },
      { label: 'C-001', href: `${ROOM}${docAt('canon/C-001-mission.md').slug}/` },
    ]);
  });

  it('leaves out what a document has not: a section, a series, an id', () => {
    // No section, no id: the title ends the trail.
    expect(trailOf(ARCHIVE, docPage('top.md')).map((crumb) => crumb.label)).toEqual([
      'Acme',
      'top',
    ]);
    // A section by the file's name, no series at the top.
    expect(trailOf(ARCHIVE, docPage('changelog.md')).map((crumb) => crumb.label)).toEqual([
      'Acme',
      'Knowledge and quality',
      'Changelog',
    ]);
    // A series with no section.
    expect(trailOf(ARCHIVE, docPage('notes/idea.md')).map((crumb) => crumb.label)).toEqual([
      'Acme',
      'Notes',
      'Idea',
    ]);
  });

  it('points an unknown section at the bare home anchor, and ignores an unknown series', () => {
    const doc = { ...docAt('canon/C-001-mission.md'), section: 'Nowhere', series: 'ghost' };
    expect(trailOf(ARCHIVE, { kind: 'document', doc })).toEqual([
      { label: 'Acme', href: ROOM },
      { label: 'Nowhere', href: `${ROOM}#` },
      { label: 'C-001', href: `${ROOM}${doc.slug}/` },
    ]);
  });
});

describe('titleOf', () => {
  it("is the document's title, the series' label, the book's title, or the archive's name", () => {
    expect(titleOf(ARCHIVE, docPage('canon/C-001-mission.md'))).toBe('Mission');
    expect(titleOf(ARCHIVE, seriesPage('canon'))).toBe('Canon');
    expect(titleOf(ARCHIVE, bookPage('guide-book'))).toBe('Guide');
    expect(titleOf(ARCHIVE, HOME)).toBe('Acme');
  });
});

describe('the text twin', () => {
  it("is a document's own file, named after it", () => {
    const doc = docAt('canon/C-001-mission.md');
    expect(twinOf(ARCHIVE, { kind: 'document', doc })).toEqual({
      text: doc.raw,
      file: 'C-001-mission.md',
    });
  });

  it("is a series' list and a book's chapters, named after the address", () => {
    const series = twinOf(ARCHIVE, seriesPage('canon'));
    expect(series.file).toBe(`${seriesAt('canon').slug}.md`);
    expect(series.text).toContain('# Canon');
    expect(series.text).toContain('Mission');
    const book = twinOf(ARCHIVE, bookPage('canon-book'));
    expect(book.file).toBe('canon-book.md');
    expect(book.text).toContain('## Vision');
  });

  it('is the README at the home, or a title alone when there is none', () => {
    expect(twinOf(ARCHIVE, HOME)).toEqual({
      text: '# Acme archive\n\nWe make **things**.\n',
      file: 'README.md',
    });
    const bare = archiveOf([{ path: 'canon/C-001-x.md', raw: '# X\n' }], 'Bare');
    expect(twinOf(bare, HOME)).toEqual({ text: '# Bare\n', file: 'README.md' });
  });

  it('is served next to the page, with the extension (the home is home.md)', () => {
    expect(twinHref(ARCHIVE, HOME)).toBe(`${ROOM}home.md`);
    const doc = docAt('canon/C-001-mission.md');
    expect(twinHref(ARCHIVE, { kind: 'document', doc })).toBe(`${ROOM}${doc.slug}.md`);
    expect(twinHref(ARCHIVE, seriesPage('canon'))).toBe(`${ROOM}${seriesAt('canon').slug}.md`);
    expect(twinHref(ARCHIVE, bookPage('canon-book'))).toBe(`${ROOM}canon-book.md`);
  });
});

describe('sourcePath', () => {
  it('is the file of a document and the folder of a series', () => {
    expect(sourcePath(ARCHIVE, docPage('canon/C-001-mission.md'))).toBe('canon/C-001-mission.md');
    expect(sourcePath(ARCHIVE, seriesPage('canon'))).toBe('canon/');
  });

  it('is the folder of a book whose chapters all sit in one', () => {
    expect(sourcePath(ARCHIVE, bookPage('canon-book'))).toBe('canon/');
  });

  it('is nothing for a book spread over folders or kept at the top', () => {
    expect(sourcePath(ARCHIVE, bookPage('guide-book'))).toBeUndefined();
    expect(sourcePath(ARCHIVE, bookPage('solo-book'))).toBeUndefined();
  });

  it("is the README's path at the home, when there is a README", () => {
    expect(sourcePath(ARCHIVE, HOME)).toBe('README.md');
    expect(
      sourcePath(archiveOf([{ path: 'canon/C-001-x.md', raw: '# X\n' }]), HOME),
    ).toBeUndefined();
  });
});

describe('plainText', () => {
  it('drops code fences of both kinds', () => {
    expect(plainText('before\n```js\nconst a = 1;\n```\nafter')).toBe('before after');
    expect(plainText('before\n~~~\nraw\n~~~\nafter')).toBe('before after');
  });

  it('drops comments and tags, keeping what is inside the tags', () => {
    expect(plainText('a <!-- hidden\nnote --> b <b>bold</b> c')).toBe('a b bold c');
  });

  it('keeps the text of links and the alt text of images', () => {
    expect(plainText('see [the guide](/x/y) and ![a logo](/l.png)!')).toBe(
      'see the guide and a logo!',
    );
  });

  it('drops the marks of markdown and of the templates', () => {
    expect(plainText('# Title\n\n**bold** _it_ `code` > quote | cell ~~gone~~ {{ var }}')).toBe(
      'Title bold it code quote cell gone var',
    );
  });

  it('is empty for nothing', () => {
    expect(plainText('  \n\n ')).toBe('');
  });
});

describe('searchIndexOf', () => {
  const index = searchIndexOf(ARCHIVE);

  it('has one entry per document, then one per series', () => {
    expect(index).toHaveLength(ARCHIVE.docs.length + ARCHIVE.series.length);
    expect(index.slice(0, ARCHIVE.docs.length).map((entry) => entry.t)).toEqual(
      ARCHIVE.docs.map((doc) => doc.title),
    );
  });

  it("gives a document its address, title, id and plain words; '' for no id", () => {
    const doc = docAt('canon/C-002-vision.md');
    const entry = index.find((one) => one.u === `${ROOM}${doc.slug}/`);
    expect(entry).toEqual({
      u: `${ROOM}${doc.slug}/`,
      t: 'Vision',
      i: 'C-002',
      x: 'See the horizon . End.',
    });
    expect(index.find((one) => one.t === 'top')?.i).toBe('');
  });

  it('gives a series its label and its line as words', () => {
    const series = seriesAt('canon');
    expect(index.find((one) => one.u === `${ROOM}${series.slug}/`)).toEqual({
      u: `${ROOM}${series.slug}/`,
      t: 'Canon',
      i: '',
      x: series.line,
    });
  });
});

describe('wayfinderOf', () => {
  const scope = { 'data-astro-cid-abc123': '' };

  it('draws the crumbs, the depth bars and the compass, scoped as the archive builds them', () => {
    const html = wayfinderOf(ARCHIVE, docPage('canon/C-001-mission.md'), scope);
    expect(html).toContain(`<a href="${ROOM}" data-astro-cid-abc123>Acme</a>`);
    expect(html).toContain('<span data-astro-cid-abc123>/</span>');
    expect(html).toContain(
      `<nav class="crumbs" aria-label="Where you are in the archive" data-astro-cid-abc123>`,
    );
    expect(html).toContain(`<a class="compass" href="${ROOM}"`);
    expect(html).toContain('aria-label="Back to the archive home"');
    expect(html).toContain('<svg width="64" height="64" viewBox="0 0 84 84"');
    // Every element of the strip carries the scope.
    expect(
      html
        .match(/<(?:div|nav|a|span|svg|circle)\b[^>]*>/g)
        ?.every((tag) => tag.includes('data-astro-cid-abc123')),
    ).toBe(true);
  });

  it('lights the bar and the ring of the depth: home, series (and book), document', () => {
    const lit = (page: ArchivePage): string[] => {
      const html = wayfinderOf(ARCHIVE, page, scope);
      return [
        ...[...html.matchAll(/<span class="on" title="([^"]+)"/g)].map((m) => m[1] as string),
        ...[...html.matchAll(/<circle [^>]*r="(\d+)" class="on"/g)].map((m) => `r${m[1]}`),
      ];
    };
    expect(lit(HOME)).toEqual(['The archive', 'r38']);
    expect(lit(seriesPage('canon'))).toEqual(['A series', 'r26']);
    expect(lit(bookPage('canon-book'))).toEqual(['A series', 'r26']);
    expect(lit(docPage('canon/C-001-mission.md'))).toEqual(['A document', 'r14']);
  });

  it('says in the compass title where the reader is', () => {
    expect(wayfinderOf(ARCHIVE, HOME, scope)).toContain(
      'title="The archive — open the archive home"',
    );
    expect(wayfinderOf(ARCHIVE, docPage('top.md'), scope)).toContain(
      'title="A document — open the archive home"',
    );
  });

  it('escapes what the archive names', () => {
    const odd = archiveOf([{ path: 'canon/C-001-x.md', raw: '# X\n' }], 'A & "B" <c>');
    const html = wayfinderOf(odd, HOME, scope);
    expect(html).toContain('>A &amp; &quot;B&quot; &lt;c&gt;</a>');
    expect(html).not.toContain('<c>');
  });

  it('draws without a scope when the archive has none', () => {
    const html = wayfinderOf(ARCHIVE, HOME, {});
    expect(html).not.toContain('data-astro-cid');
    expect(html).toContain('<div class="wf" >');
  });
});

describe('scopeOf', () => {
  it("reads the build's scope attribute off the home", () => {
    expect(scopeOf('<main><h1 data-astro-cid-x9k2m1>a</h1><p data-astro-cid-x9k2m1>b</p>')).toEqual(
      { 'data-astro-cid-x9k2m1': '' },
    );
  });

  it('is empty when the page carries none', () => {
    expect(scopeOf('<main><h1>a</h1></main>')).toEqual({});
  });
});

describe('the document toolbar', () => {
  const CHUNK =
    '<div class="doc-toolbar flex" data-md-url="/x.md">' +
    '<div class="speech-player"><button type="button" class="sp-toggle inline">T</button>' +
    '<!-- dock --><div class="sp-dock"><button type="button" class="sp-back">B</button></div></div>' +
    '<script type="module" src="/a.js"></script>' +
    '<button type="button" class="copy-md doc-icon x">C</button>' +
    '<a href="/old.md" download="old.md" class="doc-icon" aria-label="Download old.md" data-tip="Download the file (.md)">D</a>' +
    '<!-- c -->' +
    '<a href="https://forge/x" target="_blank" rel="noopener noreferrer" class="doc-icon" aria-label="View in the forge" data-tip="View in the forge" data-metric="archive-doc-source">S</a>' +
    '</div><script type="module">copy()</script>';

  describe('toolbarChunk', () => {
    it("takes the toolbar and its copy script from a built page's HTML", () => {
      const html = `<main>before</main>${CHUNK}<footer>after</footer><script type="module">other()</script>`;
      expect(toolbarChunk(html)).toBe(CHUNK);
    });

    it('is undefined when the page has no toolbar', () => {
      expect(toolbarChunk('<main>nothing</main>')).toBeUndefined();
    });

    it('is undefined when the toolbar is not followed by its script', () => {
      expect(
        toolbarChunk('<div class="doc-toolbar"><script type="module" src="/a.js"></script>'),
      ).toBeUndefined();
      expect(toolbarChunk('<div class="doc-toolbar"><script>x()</script>')).toBeUndefined();
    });

    it('is undefined when the script is never closed', () => {
      expect(
        toolbarChunk('<div class="doc-toolbar"></div><script type="module">x()'),
      ).toBeUndefined();
    });
  });

  describe('toolbarFor', () => {
    const to = { mdUrl: `${ROOM}c-001.md`, file: 'C-001.md', forgeUrl: 'http://forge.test/org/x' };

    it('points the copy and the download at the twin', () => {
      const out = toolbarFor(CHUNK, to);
      expect(out).toContain(`data-md-url="${ROOM}c-001.md"`);
      expect(out).not.toContain('data-md-url="/x.md"');
      expect(out).toContain(
        `<a href="${ROOM}c-001.md" download="C-001.md" class="doc-icon" aria-label="Download C-001.md" data-metric="archive-doc-download" data-tip="Download the file (.md)">`,
      );
    });

    it('measures every control', () => {
      const out = toolbarFor(CHUNK, to);
      expect(out).toContain(
        '<button type="button" data-metric="archive-doc-copy" class="copy-md doc-icon x">',
      );
      expect(out).toContain(
        '<button type="button" data-metric="archive-doc-listen" class="sp-toggle inline">',
      );
      expect(out).toContain(
        '<button type="button" data-metric="archive-doc-listen" class="sp-back">',
      );
      expect(out).toContain('data-metric="archive-doc-source"');
      expect(out.match(/data-metric="archive-doc-listen"/g)).toHaveLength(2);
    });

    it('strips the comments', () => {
      expect(CHUNK).toContain('<!--');
      expect(toolbarFor(CHUNK, to)).not.toContain('<!--');
    });

    it("points the source button at the page's file in the forge", () => {
      const out = toolbarFor(CHUNK, to);
      expect(out).toContain('<a href="http://forge.test/org/x" target="_blank"');
      expect(out).not.toContain('https://forge/x');
      expect(out).not.toContain(' hidden');
    });

    it('drops the source button when the page has no file in the forge', () => {
      const out = toolbarFor(CHUNK, { ...to, forgeUrl: undefined });
      expect(out).not.toContain('archive-doc-source');
      expect(out).not.toContain('View in the forge');
      expect(out).not.toContain('target="_blank"');
      // The rest of the toolbar stays, script included.
      expect(out).toContain('archive-doc-download');
      expect(out.endsWith('</div><script type="module">copy()</script>')).toBe(true);
    });

    it('escapes the names it writes into attributes', () => {
      const out = toolbarFor(CHUNK, {
        mdUrl: '/a&b.md',
        file: 'a"b&c.md',
        forgeUrl: 'http://f/?a=1&b="2"',
      });
      expect(out).toContain('data-md-url="/a&amp;b.md"');
      expect(out).toContain('download="a&quot;b&amp;c.md"');
      expect(out).toContain('aria-label="Download a&quot;b&amp;c.md"');
      expect(out).toContain('<a href="http://f/?a=1&amp;b=&quot;2&quot;" target="_blank"');
    });

    it("transplants the archive's real toolbar", () => {
      const html = readFileSync(
        new URL(
          '../../../fixtures/archive-reader/numen-games/pages/principles/pri-001-welcome-to-numinia.html',
          import.meta.url,
        ),
        'utf8',
      );
      const site = siteFrom(
        'numen-games',
        {
          about: { repo: 'numengames/numinia-archive', ref: 'main', site: 'https://numinia.org' },
          // The page's twin is one of the archive's, so the download link stays in the platform.
          pages: [
            { path: '/', file: 'pages/index.html' },
            {
              path: '/principles/pri-001-welcome-to-numinia',
              file: 'pages/principles/pri-001-welcome-to-numinia.html',
              md: 'md/principles/pri-001-welcome-to-numinia.md',
            },
          ],
        },
        'http://forge.test',
      );
      expect(site).not.toBeNull();
      // The platform's own rewrite turns GitHub's button into the forge's, as the page is drawn.
      const chunk = toolbarChunk(rewritePage(site as NonNullable<typeof site>, html));
      expect(chunk).toBeDefined();
      const out = toolbarFor(chunk as string, {
        mdUrl: `${ROOM}pri-001.md`,
        file: 'PRI-001.md',
        forgeUrl: 'http://forge.test/org-acme/archive/src/branch/main/principles/PRI-001.md',
      });
      expect(out).toContain(`data-md-url="${ROOM}pri-001.md"`);
      expect(out).toContain(`<a href="${ROOM}pri-001.md" download="PRI-001.md"`);
      expect(out).toContain('aria-label="Download PRI-001.md" data-metric="archive-doc-download"');
      expect(out).toContain('data-metric="archive-doc-copy" class="copy-md ');
      expect(out).toContain('data-metric="archive-doc-listen" class="sp-toggle ');
      expect(out).toContain('data-metric="archive-doc-listen" class="sp-back"');
      expect(out).toContain(
        '<a href="http://forge.test/org-acme/archive/src/branch/main/principles/PRI-001.md" target="_blank"',
      );
      expect(out).not.toContain('<!--');
      expect(out).not.toContain('github.com');
      expect(out.endsWith('</script>')).toBe(true);

      const without = toolbarFor(chunk as string, {
        mdUrl: `${ROOM}pri-001.md`,
        file: 'PRI-001.md',
        forgeUrl: undefined,
      });
      expect(without).not.toContain('archive-doc-source');
      expect(without).not.toContain('target="_blank"');
    });
  });
});

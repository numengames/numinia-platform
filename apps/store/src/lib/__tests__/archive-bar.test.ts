/**
 * The archive's bar (lib/archive-bar.ts): the dial's three moons, the words a
 * marked element takes, where a search result opens, the wayfinder's metrics.
 */

import { describe, expect, it } from 'vitest';
import {
  CHROME_HOME,
  DEFAULT_STOP,
  NARRATIVE_KEY,
  STOPS,
  dialLabels,
  excerptParts,
  measureWayfinder,
  nextStop,
  repoBar,
  searchHref,
  searchIndex,
  siteBar,
  stopOf,
  wordAt,
  type IndexEntry,
} from '../archive-bar';
import { siteFrom, type ArchiveSite } from '../archive-site';

const ROOM = '/es/communities/numen-games/archivo';

describe('the dial', () => {
  it("keeps numinia.org's own key and opens on the plain words", () => {
    expect(NARRATIVE_KEY).toBe('numinia-narrative');
    expect(DEFAULT_STOP).toBe('plain');
    expect(STOPS.map((stop) => stop.id)).toEqual(['plain', 'bridge', 'numinia']);
    expect(STOPS.map((stop) => stop.level)).toEqual(['L1', 'L2', 'L3']);
  });

  it('reads a stored value as a stop, anything else as the plain one', () => {
    expect(stopOf('bridge').id).toBe('bridge');
    expect(stopOf('numinia').level).toBe('L3');
    expect(stopOf('full').id).toBe('plain');
    expect(stopOf(null).id).toBe('plain');
    expect(stopOf(undefined).id).toBe('plain');
  });

  it('turns L1 → L2 → L3 → L1', () => {
    expect(nextStop('plain').id).toBe('bridge');
    expect(nextStop('bridge').id).toBe('numinia');
    expect(nextStop('numinia').id).toBe('plain');
  });

  it('draws three moons: new, half, full', () => {
    expect(stopOf('plain').lit).toBe('');
    expect(stopOf('bridge').lit).toMatch(/^M0 -9 A9 9 0 0 1 0 9 Z$/);
    expect(stopOf('numinia').lit).toContain('A9 9 0 0 1 0 -9');
  });

  it('names the level, and what the next tap does', () => {
    expect(dialLabels(stopOf('plain'))).toEqual({
      title: 'Narrative level L1',
      aria: 'Narrative level L1. Tap for L2.',
    });
    expect(dialLabels(stopOf('numinia')).aria).toBe('Narrative level L3. Tap for L1.');
  });
});

describe('wordAt', () => {
  const words = { plain: 'Knowledge Base', numinia: 'Summa Archive' };

  it('gives a marked element its own word at the new and the full moon', () => {
    expect(wordAt(words, 'plain')).toBe('Knowledge Base');
    expect(wordAt(words, 'numinia')).toBe('Summa Archive');
  });

  it('leaves the page as served at the half moon, or where the archive has no word', () => {
    expect(wordAt(words, 'bridge')).toBeUndefined();
    expect(wordAt({}, 'plain')).toBeUndefined();
    expect(wordAt({ plain: 'a' }, 'numinia')).toBeUndefined();
  });
});

describe('searchHref', () => {
  it("moves a result of numinia.org's index into the community's Archivo", () => {
    expect(searchHref('/system/open-books/', 'numen-games')).toBe(`${ROOM}/system/open-books/`);
    expect(searchHref('/system/open-books', 'numen-games')).toBe(`${ROOM}/system/open-books/`);
    expect(searchHref('/', 'numen-games')).toBe(`${ROOM}/`);
    expect(searchHref('/index.html', 'numen-games')).toBe(`${ROOM}/`);
    expect(searchHref('/core/index.html', 'numen-games')).toBe(`${ROOM}/core/`);
  });

  it('keeps the fragment and the query, and routes the language folders as the platform does', () => {
    expect(searchHref('/map/#s-rules', 'numen-games')).toBe(`${ROOM}/map/#s-rules`);
    expect(searchHref('/lexicon/b/?q=x', 'numen-games')).toBe(`${ROOM}/lexicon/b/?q=x`);
    expect(searchHref('/es/notes/', 'numen-games')).toBe(`${ROOM}/_es/notes/`);
  });

  it('sends the role-playing manual to the Codex', () => {
    expect(searchHref('/manual/ch-1/', 'numen-games')).toBe('/es/lap/codex/');
  });

  it("serves the design kit's static pages as files", () => {
    expect(searchHref('/design/templates/invoice.html', 'numen-games')).toBe(
      '/archivo-assets/numen-games/design/templates/invoice.html',
    );
    expect(searchHref('/design/templates/invoice.html#a', 'numen-games')).toBe(
      '/archivo-assets/numen-games/design/templates/invoice.html#a',
    );
  });
});

describe('excerptParts', () => {
  it('splits the found words from the text around them', () => {
    expect(excerptParts('the <mark>open</mark> <mark>books</mark> page')).toEqual([
      { text: 'the ', mark: false },
      { text: 'open', mark: true },
      { text: ' ', mark: false },
      { text: 'books', mark: true },
      { text: ' page', mark: false },
    ]);
  });

  it('gives plain text, never markup', () => {
    expect(excerptParts('a &lt;b&gt; &amp; &quot;c&quot; it&#39;s <mark>x</mark>')).toEqual([
      { text: 'a <b> & "c" it\'s ', mark: false },
      { text: 'x', mark: true },
    ]);
    expect(excerptParts('<img src=x onerror=1>plain')).toEqual([{ text: 'plain', mark: false }]);
    expect(excerptParts('')).toEqual([]);
  });
});

describe('measureWayfinder', () => {
  const html =
    '<div class="wf"><nav class="crumbs"><a href="/map">A</a><span>/</span><a href="/b">B</a></nav>' +
    '<div class="wf-lens">Also on <a href="/map#l-x">x</a></div></div>' +
    '<a class="compass" href="/map">o</a>';

  it('gives every anchor of the strip and the compass a data-metric', () => {
    const out = measureWayfinder(html, '/home/');
    expect(out.match(/data-metric="archive-wf-crumb"/g)).toHaveLength(2);
    expect(out).toContain('<a data-metric="archive-wf-compass" class="compass" href="/map">');
  });

  it('starts the path at the archive home', () => {
    const out = measureWayfinder(html, '/home/');
    expect(out).toContain('<a data-metric="archive-wf-crumb" href="/home/">A</a>');
    expect(out).toContain('<a data-metric="archive-wf-crumb" href="/b">B</a>');
  });

  it('drops the «Also on …» sister-site links', () => {
    const out = measureWayfinder(html, '/home/');
    expect(out).not.toContain('wf-lens');
    expect(out).not.toContain('Also on');
    expect(out).not.toContain('/map#l-x');
  });

  it('leaves a page with no wayfinder empty', () => {
    expect(measureWayfinder('', '/home/')).toBe('');
  });
});

describe('searchIndex', () => {
  const entry = (t: string, x: string, i = '', u = `/p/${t}/`): IndexEntry => ({ u, t, i, x });

  it('finds nothing for an empty or blank query', () => {
    const entries = [entry('Alpha', 'alpha text')];
    expect(searchIndex(entries, '')).toEqual([]);
    expect(searchIndex(entries, '   \t ')).toEqual([]);
  });

  it('finds nothing in an empty index, or when no page has the word', () => {
    expect(searchIndex([], 'alpha')).toEqual([]);
    expect(searchIndex([entry('Alpha', 'alpha text')], 'zeta')).toEqual([]);
  });

  it('answers in the bar shape: address, title, excerpt', () => {
    expect(searchIndex([entry('Alpha', 'the alpha page', 'A-1', '/a/')], 'alpha')).toEqual([
      { url: '/a/', meta: { title: 'Alpha' }, excerpt: 'the <mark>alpha</mark> page' },
    ]);
  });

  it('wants every word: a page with one of two is not an answer', () => {
    const entries = [
      entry('One', 'red green'),
      entry('Two', 'red only'),
      entry('Three', 'green only'),
    ];
    expect(searchIndex(entries, 'red green').map((hit) => hit.meta.title)).toEqual(['One']);
    expect(searchIndex(entries, 'RED  Green').map((hit) => hit.meta.title)).toEqual(['One']);
  });

  it('takes a word found in the title or the id for a hit, even when the text lacks it', () => {
    const entries = [entry('Mission', 'nothing here', 'C-001')];
    expect(searchIndex(entries, 'mission')).toHaveLength(1);
    expect(searchIndex(entries, 'c-001')).toHaveLength(1);
    expect(searchIndex(entries, 'mission c-001')).toHaveLength(1);
    expect(searchIndex(entries, 'mission absent')).toEqual([]);
  });

  it('ranks a word in the title above any number of times in the text', () => {
    const entries = [
      entry('Plain', 'moon '.repeat(30)),
      entry('The moon', 'nothing'),
      entry('By id', 'nothing', 'moon-1'),
    ];
    expect(searchIndex(entries, 'moon').map((hit) => hit.meta.title)).toEqual([
      'By id',
      'The moon',
      'Plain',
    ]);
  });

  it('ranks by how often the word is in the text, up to ten times', () => {
    const entries = [
      entry('Few', 'moon moon'),
      entry('Many', 'moon '.repeat(12)),
      entry('Most', 'moon '.repeat(40)),
    ];
    // Twelve and forty both count ten: the tie goes to the title.
    expect(searchIndex(entries, 'moon').map((hit) => hit.meta.title)).toEqual([
      'Many',
      'Most',
      'Few',
    ]);
  });

  it('breaks ties by title', () => {
    const entries = [entry('Charlie', 'moon'), entry('alpha', 'moon'), entry('Bravo', 'moon')];
    expect(searchIndex(entries, 'moon').map((hit) => hit.meta.title)).toEqual([
      'alpha',
      'Bravo',
      'Charlie',
    ]);
  });

  it('answers ten at most, or as many as asked', () => {
    const entries = Array.from({ length: 12 }, (_, n) =>
      entry(`Page ${String(n).padStart(2, '0')}`, 'moon'),
    );
    expect(searchIndex(entries, 'moon')).toHaveLength(10);
    expect(searchIndex(entries, 'moon', 3).map((hit) => hit.meta.title)).toEqual([
      'Page 00',
      'Page 01',
      'Page 02',
    ]);
    expect(searchIndex(entries, 'moon', 50)).toHaveLength(12);
  });

  describe('the excerpt', () => {
    it('starts at the top when the word is near it', () => {
      const [hit] = searchIndex([entry('T', 'a short moon text')], 'moon');
      expect(hit?.excerpt).toBe('a short <mark>moon</mark> text');
    });

    it('starts at the top when the word is only in the title', () => {
      const [hit] = searchIndex([entry('Moon', 'some body text')], 'moon');
      expect(hit?.excerpt).toBe('some body text');
    });

    it('opens a window sixty characters before the first word found, with an ellipsis', () => {
      const text = `${'x'.repeat(100)} moon ${'y'.repeat(300)}`;
      const [hit] = searchIndex([entry('T', text)], 'moon');
      expect(hit?.excerpt.startsWith(`… ${'x'.repeat(59)} <mark>moon</mark> `)).toBe(true);
      // The window is two hundred characters of the text.
      expect(hit?.excerpt.replace(/<\/?mark>/g, '')).toHaveLength(2 + 200);
    });

    it('does not use an ellipsis when the window is the top itself', () => {
      const text = `${'x'.repeat(59)}moon`;
      const [hit] = searchIndex([entry('T', text)], 'moon');
      expect(hit?.excerpt.startsWith('…')).toBe(false);
      expect(hit?.excerpt.startsWith('xxx')).toBe(true);
    });

    it('starts at the earliest of the words found', () => {
      const text = `${'z'.repeat(200)} beta ${'z'.repeat(10)} alpha`;
      const [hit] = searchIndex([entry('T', text)], 'alpha beta');
      expect(hit?.excerpt).toContain('<mark>beta</mark>');
      expect(hit?.excerpt.startsWith('… ')).toBe(true);
    });

    it('marks every word found, in the text as it is written', () => {
      const [hit] = searchIndex([entry('T', 'Open BOOKS and open books')], 'open books');
      expect(hit?.excerpt).toBe(
        '<mark>Open</mark> <mark>BOOKS</mark> and <mark>open</mark> <mark>books</mark>',
      );
    });

    it('escapes the text, so only the marks are markup', () => {
      const [hit] = searchIndex([entry('T', 'a <b>bold</b> & "q" moon > x')], 'moon');
      expect(hit?.excerpt).toBe('a &lt;b&gt;bold&lt;/b&gt; &amp; "q" <mark>moon</mark> &gt; x');
    });

    it('escapes a found word that is itself markup', () => {
      const [hit] = searchIndex([entry('T', 'a < b & c')], '< &');
      expect(hit?.excerpt).toBe('a <mark>&lt;</mark> b <mark>&amp;</mark> c');
    });

    it('reads the characters of a regular expression as written', () => {
      const text = 'use c++ and (x) or [y] or a.b not aXb, cost $5 ^ 2 | 3 \\ 4 {z} what?';
      for (const query of ['c++', '(x)', '[y]', 'a.b', '$5', '^', '|', '\\', '{z}', 'what?', '*']) {
        const hits = searchIndex([entry('T', text)], query);
        const expected = text.toLowerCase().includes(query);
        expect(hits).toHaveLength(expected ? 1 : 0);
      }
      const [dot] = searchIndex([entry('T', text)], 'a.b');
      expect(dot?.excerpt).toContain('<mark>a.b</mark> not aXb');
      expect(dot?.excerpt).not.toContain('<mark>aXb</mark>');
      const [plus] = searchIndex([entry('T', text)], 'c++');
      expect(plus?.excerpt).toContain('<mark>c++</mark>');
    });
  });
});

describe('the bar of a transplanted archive', () => {
  const site: ArchiveSite = (() => {
    const found = siteFrom(
      'numen-games',
      {
        about: { repo: 'numengames/numinia-archive', ref: 'main', site: 'https://numinia.org' },
        pages: [{ path: '/', file: 'pages/index.html' }],
      },
      'http://forge.test',
    );
    if (found === null) throw new Error('the manifest is valid');
    return found;
  })();

  it('links its own map, numinia.org’s search and the dial', () => {
    expect(siteBar(site, '/')).toEqual({
      community: 'numen-games',
      assets: '/archivo-assets/numen-games',
      home: `${ROOM}/`,
      map: site.pages.has('/map') ? `${ROOM}/map/` : undefined,
      here: 'home',
      search: { kind: 'pagefind', url: '/archivo-assets/numen-games/pagefind/pagefind.js' },
      dial: true,
    });
  });

  it('links the map only when the archive has one', () => {
    const pages = new Map(site.pages);
    pages.delete('/map');
    expect(siteBar({ ...site, pages }, '/').map).toBeUndefined();
    pages.set('/map', site.pages.get('/') as never);
    expect(siteBar({ ...site, pages }, '/').map).toBe(`${ROOM}/map/`);
  });

  it('says which page is open: home, map, or any other', () => {
    expect(siteBar(site, '/').here).toBe('home');
    expect(siteBar(site, '/map').here).toBe('map');
    expect(siteBar(site, '/core').here).toBe('page');
    expect(siteBar(site, '/principles/pri-001').here).toBe('page');
  });
});

describe('the bar of an archive drawn from a repository', () => {
  it('serves its shared files from the transplant that carries them', () => {
    expect(CHROME_HOME).toBe('numen-games');
  });

  it('has no map, no dial and a small search of its own', () => {
    expect(repoBar('acme', 'home')).toEqual({
      community: 'acme',
      assets: '/archivo-assets/numen-games',
      home: '/es/communities/acme/archivo/',
      map: undefined,
      here: 'home',
      search: { kind: 'index', url: '/es/communities/acme/archivo/search-index.json' },
      dial: false,
    });
  });

  it('says which page is open', () => {
    expect(repoBar('acme', 'page').here).toBe('page');
    expect(repoBar('acme', 'home').here).toBe('home');
  });
});

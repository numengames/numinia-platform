/**
 * The archive's bar (lib/archive-bar.ts): the dial's three moons, the words a
 * marked element takes, where a search result opens, the wayfinder's metrics.
 */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STOP,
  NARRATIVE_KEY,
  STOPS,
  dialLabels,
  excerptParts,
  measureWayfinder,
  nextStop,
  searchHref,
  stopOf,
  wordAt,
} from '../archive-bar';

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
    const out = measureWayfinder(html);
    expect(out.match(/data-metric="archive-wf-crumb"/g)).toHaveLength(2);
    expect(out).toContain('<a data-metric="archive-wf-lens" href="/map#l-x">');
    expect(out).toContain('<a data-metric="archive-wf-compass" class="compass" href="/map">');
  });

  it('leaves a page with no wayfinder empty', () => {
    expect(measureWayfinder('')).toBe('');
  });
});

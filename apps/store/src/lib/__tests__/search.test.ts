/**
 * The city's search: what can be found, how a query matches and in which
 * order the answers come.
 */

import { describe, expect, it } from 'vitest';
import type { Community, Ritual } from '../communities';
import { fold, rank, search, searchEntries, step, type SearchEntry } from '../search';

const community = (id: string, name: string): Community =>
  ({ id, name, kind: { en: 'Association', es: 'Asociación' } }) as unknown as Community;
const ritual = (id: string, owner: string, title: string, start: string): Ritual =>
  ({ id, community: owner, title: { en: title, es: `${title} (es)` }, start }) as unknown as Ritual;

const ENTRIES = searchEntries(
  {
    communities: [
      community('active-inference', 'Active Inference'),
      community('veron', 'Fundación Verón'),
    ],
    encounters: [
      ritual('reading', 'active-inference', 'Reading group', '2026-12-09T18:00:00Z'),
      ritual('orphan', 'gone', 'Open day', '2026-12-10'),
    ],
    worlds: [{ id: 'plaza', name: 'La plaza', community: { name: 'Active Inference' } }],
    pages: [{ label: 'Encuentros', path: '/calendar/' }],
  },
  'es',
);

describe('what can be found', () => {
  it('makes one entry per thing, with its kind, its line and its address', () => {
    expect(ENTRIES).toEqual([
      {
        kind: 'community',
        title: 'Active Inference',
        sub: 'Asociación',
        path: '/communities/active-inference/',
      },
      {
        kind: 'community',
        title: 'Fundación Verón',
        sub: 'Asociación',
        path: '/communities/veron/',
      },
      {
        kind: 'encounter',
        title: 'Reading group (es)',
        sub: 'Active Inference · 2026-12-09',
        path: '/rituals/reading/',
      },
      { kind: 'encounter', title: 'Open day (es)', sub: '2026-12-10', path: '/rituals/orphan/' },
      { kind: 'world', title: 'La plaza', sub: 'Active Inference', path: '/mundos/plaza/' },
      { kind: 'page', title: 'Encuentros', sub: '', path: '/calendar/' },
    ]);
  });
});

describe('folding', () => {
  it('drops accents, case and extra spaces', () => {
    expect(fold('  Fundación   VERÓN ')).toBe('fundacion veron');
  });
});

describe('ranking', () => {
  const entry: SearchEntry = {
    kind: 'community',
    title: 'Fundación Verón',
    sub: 'Asociación de Madrid',
    path: '/x/',
  };

  it('answers nothing to an empty query or a word it does not hold', () => {
    expect(rank(entry, '   ')).toBeNull();
    expect(rank(entry, 'veron lisboa')).toBeNull();
  });

  it('prefers the start of the title, then the start of a word, then anywhere, then the line under it', () => {
    expect(rank(entry, 'fundacion')).toBe(0);
    expect(rank(entry, 'veron')).toBe(1);
    expect(rank(entry, 'dacion')).toBe(2);
    expect(rank(entry, 'madrid')).toBe(3);
    expect(rank(entry, 'veron madrid')).toBe(3);
  });
});

describe('searching', () => {
  it('groups the answers by kind, in the kinds’ order, and leaves empty kinds out', () => {
    const groups = search(ENTRIES, 'active');
    expect(groups.map((group) => group.kind)).toEqual(['community', 'encounter', 'world']);
    expect(groups[0]?.entries.map((entry) => entry.title)).toEqual(['Active Inference']);
  });

  it('puts the best answer first and keeps the entries’ order on a tie', () => {
    const entries: SearchEntry[] = [
      { kind: 'world', title: 'Gran plaza', sub: '', path: '/a/' },
      { kind: 'world', title: 'Plaza mayor', sub: '', path: '/b/' },
      { kind: 'world', title: 'Plaza menor', sub: '', path: '/c/' },
    ];
    expect(search(entries, 'plaza')[0]?.entries.map((entry) => entry.path)).toEqual([
      '/b/',
      '/c/',
      '/a/',
    ]);
    expect(search(entries, 'plaza', 2)[0]?.entries).toHaveLength(2);
  });

  it('answers nothing to nothing', () => {
    expect(search(ENTRIES, '')).toEqual([]);
  });
});

describe('the arrow keys', () => {
  it('walk the rows and wrap at both ends', () => {
    expect(step(-1, 1, 3)).toBe(0);
    expect(step(2, 1, 3)).toBe(0);
    expect(step(0, -1, 3)).toBe(2);
    expect(step(0, 1, 0)).toBe(-1);
  });
});

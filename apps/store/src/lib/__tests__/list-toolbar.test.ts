import { describe, expect, it } from 'vitest';
import { narrowList, readList, writeList } from '../list-toolbar';

const rows = [
  { text: 'Ágora', filters: ['city', 'people'] },
  { text: 'Forest', filters: ['community'] },
  { text: 'Port', filters: ['city'] },
];
const groups = [['city', 'community'], ['people']];

describe('list toolbar', () => {
  it('unions choices within one facet and intersects facets, counting alternatives', () => {
    const result = narrowList(rows, groups, '', ['city', 'community', 'people']);
    expect(result.matches).toEqual([true, false, false]);
    expect(result.counts).toEqual(
      new Map([
        ['city', 1],
        ['community', 0],
        ['people', 1],
      ]),
    );
    expect(result.active).toBe(2);
    expect(narrowList(rows, groups, '', ['city', 'community']).shown).toBe(3);
    expect(narrowList(rows, groups, '  AGor ', []).shown).toBe(1);
  });
  it('matches separate words only for lists that opt in', () => {
    const item = [{ text: 'Ágora de Numinia', filters: [] }];
    expect(narrowList(item, [], 'num agor', [], true).shown).toBe(1);
    expect(narrowList(item, [], 'num agor', []).shown).toBe(0);
    expect(narrowList(item, [], 'num missing', [], true).shown).toBe(0);
  });
  it('ignores unknown options, duplicate filters and malformed order keys', () => {
    const params = new URLSearchParams('filter=city&filter=bad&filter=city&sort=random');
    expect(readList(params, groups, ['world'])).toEqual({ query: '', filters: ['city'], sort: '' });
  });
  it('round-trips an explicit sort, filters and query without modifying other parameters', () => {
    const params = new URLSearchParams('via=home');
    const state = { query: 'Ágora & +', filters: ['city', 'people'], sort: '-world' };
    writeList(params, state);
    expect(readList(params, groups, ['world'])).toEqual(state);
    params.set('sort', 'world');
    expect(readList(params, groups, ['world']).sort).toBe('world');
    writeList(params, { query: '', filters: [], sort: '' });
    expect(params.toString()).toBe('via=home');
    expect(readList(params, [], []).sort).toBe('');
  });
});

/**
 * The strip keeps each person's order of their communities.
 */

import { describe, expect, it } from 'vitest';
import { STRIP_ORDER_KEY, inStripOrder, readStripOrder, stepInStrip } from '../strip-order';

describe('readStripOrder', () => {
  it('reads a saved list of keys', () => {
    expect(readStripOrder('["b","a"]')).toEqual(['b', 'a']);
  });

  it('drops what is not a key', () => {
    expect(readStripOrder('["b",3,null,"a"]')).toEqual(['b', 'a']);
  });

  it('nothing saved, broken or not a list: no order', () => {
    expect(readStripOrder(null)).toEqual([]);
    expect(readStripOrder('{not json')).toEqual([]);
    expect(readStripOrder('{"a":1}')).toEqual([]);
  });

  it('keeps its own key on this browser', () => {
    expect(STRIP_ORDER_KEY).toBe('numinia:strip-order');
  });
});

describe('inStripOrder', () => {
  const items = [{ id: 'house' }, { id: 'a' }, { id: 'b' }, { id: 'c' }];
  const ids = (list: readonly { id: string }[]): string[] => list.map((item) => item.id);

  it('no order saved: the default order', () => {
    expect(ids(inStripOrder(items, (item) => item.id, []))).toEqual(['house', 'a', 'b', 'c']);
  });

  it('the saved order first, the ones it does not name after, in default order', () => {
    expect(ids(inStripOrder(items, (item) => item.id, ['c', 'house']))).toEqual([
      'c',
      'house',
      'a',
      'b',
    ]);
  });

  it('a saved key with no square is ignored', () => {
    expect(ids(inStripOrder(items, (item) => item.id, ['gone', 'b']))).toEqual([
      'b',
      'house',
      'a',
      'c',
    ]);
  });
});

describe('stepInStrip', () => {
  const keys = ['a', 'b', 'c'];

  it('moves a key one place up or down', () => {
    expect(stepInStrip(keys, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(stepInStrip(keys, 'b', 1)).toEqual(['a', 'c', 'b']);
  });

  it('never past either end', () => {
    expect(stepInStrip(keys, 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(stepInStrip(keys, 'c', 1)).toEqual(['a', 'b', 'c']);
  });

  it('an unknown key changes nothing', () => {
    expect(stepInStrip(keys, 'z', 1)).toEqual(['a', 'b', 'c']);
  });
});

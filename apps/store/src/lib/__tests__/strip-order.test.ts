/**
 * The strip keeps each person's order of their communities, and their folders.
 */

import { describe, expect, it } from 'vitest';
import {
  STRIP_FOLDER_NAME_MAX,
  STRIP_KEYS_MAX,
  STRIP_ORDER_KEY,
  arrangeStrip,
  cleanFolderName,
  newFolderId,
  readSavedStrip,
  readStripLayout,
  stepInStrip,
  tidyStrip,
} from '../strip-order';

const folder = (
  id: string,
  items: string[],
  name = '',
): { folder: string; name: string; items: string[] } => ({
  folder: id,
  name,
  items,
});

describe('readStripLayout', () => {
  it('reads squares and folders', () => {
    const layout = ['a', folder('f-1', ['b', 'c'], 'Madrid')];
    expect(readStripLayout(layout)).toEqual(layout);
    expect(readStripLayout([])).toEqual([]);
  });

  it('takes the till’s bound of squares and no more', () => {
    const keys = (n: number): string[] => Array.from({ length: n }, (_, index) => `k${index}`);
    expect(readStripLayout(keys(STRIP_KEYS_MAX))).toHaveLength(STRIP_KEYS_MAX);
    expect(readStripLayout(keys(STRIP_KEYS_MAX + 1))).toBeUndefined();
  });

  it('refuses what is out of shape', () => {
    for (const bad of [
      'a',
      ['a b'],
      ['a', 'a'],
      ['a', folder('f-1', ['a'])],
      [folder('f-1', [])],
      [{ folder: 'f-1', name: '', items: 'a' }],
      [folder('F-1', ['a'])],
      [{ folder: 1, name: '', items: ['a'] }],
      [folder('f-1', ['a']), folder('f-1', ['b'])],
      [folder('f-1', ['a'], ' Madrid')],
      [folder('f-1', ['a'], 'x'.repeat(STRIP_FOLDER_NAME_MAX + 1))],
      [{ folder: 'f-1', name: 2, items: ['a'] }],
      [['a']],
      [3],
    ]) {
      expect(readStripLayout(bad)).toBeUndefined();
    }
  });
});

describe('cleanFolderName', () => {
  it('drops control characters, trims and cuts to the bound', () => {
    expect(cleanFolderName('  Ma\u0007drid ')).toBe('Madrid');
    expect(cleanFolderName('x'.repeat(50))).toHaveLength(STRIP_FOLDER_NAME_MAX);
  });
});

describe('readSavedStrip', () => {
  it('reads this browser’s copy, the old plain order too', () => {
    expect(STRIP_ORDER_KEY).toBe('numinia-strip-order');
    expect(readSavedStrip('["b","a"]')).toEqual(['b', 'a']);
    expect(readSavedStrip(JSON.stringify([folder('f-1', ['a', 'b'])]))).toEqual([
      folder('f-1', ['a', 'b']),
    ]);
  });

  it('nothing saved, broken or out of shape: nothing', () => {
    expect(readSavedStrip(null)).toEqual([]);
    expect(readSavedStrip('{not json')).toEqual([]);
    expect(readSavedStrip('["a","a"]')).toEqual([]);
  });
});

describe('tidyStrip', () => {
  it('a folder of one square is that square; an empty one goes', () => {
    expect(
      tidyStrip(['a', folder('f-1', ['b']), folder('f-2', []), folder('f-3', ['c', 'd'])]),
    ).toEqual(['a', 'b', folder('f-3', ['c', 'd'])]);
  });
});

describe('arrangeStrip', () => {
  const keys = ['house', 'a', 'b', 'c'];

  it('nothing saved: the default order', () => {
    expect(arrangeStrip(keys, [])).toEqual(keys);
  });

  it('the saved layout first, the squares it does not name after, in default order', () => {
    expect(arrangeStrip(keys, [folder('f-1', ['c', 'house'], 'Casa'), 'b'])).toEqual([
      folder('f-1', ['c', 'house'], 'Casa'),
      'b',
      'a',
    ]);
  });

  it('a square no longer had goes, and a folder it leaves alone with one opens', () => {
    expect(arrangeStrip(keys, ['gone', folder('f-1', ['b', 'gone']), 'b', 'a'])).toEqual([
      'b',
      'a',
      'house',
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

describe('newFolderId', () => {
  it('a folder id the till takes', () => {
    expect(newFolderId(0)).toBe('f-0');
    expect(newFolderId(0.5)).toMatch(/^f-[a-z0-9]{1,16}$/);
    expect(readStripLayout([folder(newFolderId(0.999999), ['a', 'b'])])).toBeDefined();
  });
});

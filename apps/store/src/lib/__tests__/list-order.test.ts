import { describe, expect, it } from 'vitest';
import { inOrder, orderValue } from '../list-order';

describe('orderValue', () => {
  it('reads nothing, words and numbers', () => {
    expect(orderValue(null)).toBeNull();
    expect(orderValue(undefined)).toBeNull();
    expect(orderValue('  ')).toBeNull();
    expect(orderValue(' Ágora ')).toBe('Ágora');
    expect(orderValue('12', true)).toBe(12);
    expect(orderValue('soon', true)).toBeNull();
  });
});

describe('inOrder', () => {
  const rows = [
    { id: 'b', n: 2, name: 'beta' },
    { id: 'x', n: null, name: null },
    { id: 'a', n: 10, name: 'Alfa' },
    { id: 'c', n: 2, name: 'BETA' },
  ];
  const ids = (list: readonly { id: string }[]) => list.map((row) => row.id).join('');

  it('puts numbers in order, upwards and downwards, the silent ones last', () => {
    expect(ids(inOrder(rows, (row) => row.n))).toBe('bcax');
    expect(ids(inOrder(rows, (row) => row.n, true))).toBe('abcx');
    expect(ids(inOrder([...rows].reverse(), (row) => row.n))).toBe('cbax');
  });

  it('puts words in order whatever their case, and keeps a tie as it came', () => {
    expect(ids(inOrder(rows, (row) => row.name))).toBe('abcx');
    expect(ids(inOrder(rows, (row) => row.name, true))).toBe('bcax');
  });

  it('compares a number with a word as words, and leaves two silent ones be', () => {
    expect(
      ids(
        inOrder(
          [
            { id: 'p', v: 'z' as string | number },
            { id: 'q', v: 3 },
          ],
          (row) => row.v,
        ),
      ),
    ).toBe('qp');
    expect(ids(inOrder([{ id: 'p' }, { id: 'q' }], () => null, true))).toBe('pq');
  });
});

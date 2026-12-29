import { describe, expect, it } from 'vitest';
import { isPersonId, isStoredPersonId } from '../src/index.js';

const ADDRESS = `0x${'ab'.repeat(20)}`;
const MIXED = `0x${'aB'.repeat(20)}`;
const PERSON = `per_${'0f'.repeat(16)}`;

const MALFORMED = [
  '',
  'per_',
  `per_${'0'.repeat(31)}`,
  `per_${'0'.repeat(33)}`,
  `per_${'g'.repeat(32)}`,
  `per_${'AB'.repeat(16)}`,
  `PER_${'ab'.repeat(16)}`,
  `per-${'ab'.repeat(16)}`,
  `0x${'a'.repeat(39)}`,
  `0x${'a'.repeat(41)}`,
  `0x${'z'.repeat(40)}`,
  `0X${'ab'.repeat(20)}`,
  `0x${'ab'.repeat(16)}`,
  'ab'.repeat(20),
  ` ${PERSON}`,
  `${PERSON}\n`,
  `${ADDRESS} `,
];

describe('a person number', () => {
  it('is a wallet address or per_ and 32 hex', () => {
    for (const value of [ADDRESS, PERSON]) {
      expect(isPersonId(value)).toBe(true);
      expect(isStoredPersonId(value)).toBe(true);
    }
  });

  it('takes a mixed case address as it arrives, never as it is kept', () => {
    expect(isPersonId(MIXED)).toBe(true);
    expect(isStoredPersonId(MIXED)).toBe(false);
  });

  it('refuses everything else', () => {
    for (const value of MALFORMED) {
      expect(isPersonId(value), value).toBe(false);
      expect(isStoredPersonId(value), value).toBe(false);
    }
  });
});

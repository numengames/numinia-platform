import { describe, expect, it } from 'vitest';
import { COMMUNITY_LIMITS, counterOf } from '../community-limits';

describe('what a community holds', () => {
  it('has the numbers the layout holds, the same ones the till keeps', () => {
    expect(COMMUNITY_LIMITS).toEqual({
      name: 45,
      kind: 40,
      does: 110,
      summary: 600,
      linkLabel: 30,
      linkHref: 300,
      links: 8,
      places: 8,
    });
  });
});

describe('the counter beside a field', () => {
  it('says how many of how many', () => {
    expect(counterOf(0, 45)).toEqual({ text: '0/45', warn: false });
    expect(counterOf(23, 45)).toEqual({ text: '23/45', warn: false });
  });

  it('warns in the last tenth of the limit, and not before', () => {
    // 45 → the last 4 (41 on); 40 → 36 on; 110 → 99 on; 600 → 540 on; 30 → 27 on.
    expect(counterOf(40, 45).warn).toBe(false);
    expect(counterOf(41, 45).warn).toBe(true);
    expect(counterOf(45, 45)).toEqual({ text: '45/45', warn: true });
    expect(counterOf(35, 40).warn).toBe(false);
    expect(counterOf(36, 40).warn).toBe(true);
    expect(counterOf(98, 110).warn).toBe(false);
    expect(counterOf(99, 110).warn).toBe(true);
    expect(counterOf(539, 600).warn).toBe(false);
    expect(counterOf(540, 600).warn).toBe(true);
    expect(counterOf(26, 30).warn).toBe(false);
    expect(counterOf(27, 30).warn).toBe(true);
  });
});

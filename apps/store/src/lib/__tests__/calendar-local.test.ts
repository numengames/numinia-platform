import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { localDay, localSpan } from '../calendar-local';

beforeAll(() => {
  vi.stubEnv('TZ', 'Europe/Madrid');
});
afterAll(() => {
  vi.unstubAllEnvs();
});

describe('the grid speaks the reader’s day and hour', () => {
  it('puts a late UTC encounter on the next local day', () => {
    expect(localSpan('2027-03-31T22:30:00Z', '2027-03-31T23:30:00Z')).toEqual({
      days: ['2027-04-01'],
      at: '00:30',
    });
  });

  it('follows daylight saving', () => {
    expect(localSpan('2027-03-27T16:00:00Z', '2027-03-27T17:00:00Z').at).toBe('17:00');
    expect(localSpan('2027-03-29T16:00:00Z', '2027-03-29T17:00:00Z').at).toBe('18:00');
  });

  it('keeps every day it crosses, and not the one it only touches at midnight', () => {
    expect(localSpan('2027-03-29T21:00:00Z', '2027-03-29T23:00:00Z').days).toEqual([
      '2027-03-29',
      '2027-03-30',
    ]);
    expect(localSpan('2027-03-29T20:00:00Z', '2027-03-29T22:00:00Z').days).toEqual(['2027-03-29']);
  });

  it('names today by the local day', () => {
    expect(localDay(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });
});

import { describe, expect, it } from 'vitest';
import { progressAddress, readFootprint } from '../world-footprint';

const answer = (extra: Record<string, unknown> = {}): unknown => ({
  season: 'season-000',
  signedIn: true,
  hasPass: false,
  held: ['s0-thought-chest'],
  doors: [
    { id: 's0-thought', state: 'done' },
    { id: 's0-justice', state: 'current' },
  ],
  gated: {},
  ...extra,
});

describe('progressAddress', () => {
  it('asks the route for the season', () => {
    expect(progressAddress('season-000')).toBe('/api/seasons/progress?season=season-000');
  });
});

describe('readFootprint', () => {
  it('says the door is crossed and which seals are held', () => {
    expect(
      readFootprint(answer(), 's0-thought', ['s0-thought-chest', 's0-thought-platform']),
    ).toEqual({
      crossed: true,
      seals: [
        { id: 's0-thought-chest', held: true },
        { id: 's0-thought-platform', held: false },
      ],
    });
  });

  it('says a door not yet crossed is not crossed', () => {
    expect(readFootprint(answer(), 's0-justice', ['x'])).toEqual({
      crossed: false,
      seals: [{ id: 'x', held: false }],
    });
  });

  it('draws nothing for a signed-out answer', () => {
    expect(readFootprint(answer({ signedIn: false }), 's0-thought', [])).toBeNull();
  });

  it.each([
    ['not an object', 'x'],
    ['null', null],
    ['an array', []],
    ['no held list', answer({ held: 'x' })],
    ['no doors list', answer({ doors: {} })],
    ['no such door', answer({ doors: [{ id: 'other', state: 'done' }, 7] })],
  ])('draws nothing for an answer that is %s', (_name, json) => {
    expect(readFootprint(json, 's0-thought', ['a'])).toBeNull();
  });
});

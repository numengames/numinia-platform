/**
 * A filter or a sort changes the list at once; the rows that stayed then slide from where they were.
 */

import { describe, expect, it } from 'vitest';
import { milisegundos, recolocar, type Fila, type Ritmo } from '../tx-recoloca';

interface Played {
  readonly frames: readonly Record<string, string | number>[];
  readonly duration: number;
}

const row = (top: number, height = 40) => {
  const played: Played[] = [];
  const state = { top, height, left: 0 };
  return {
    state,
    played,
    getBoundingClientRect: () => ({ ...state }),
    animate: (frames: Played['frames'], timing: { duration: number }) => {
      played.push({ frames, duration: timing.duration });
    },
  };
};

const rhythm: Ritmo = { ms: 200, quiet: 100, still: false, screen: 800 };

describe('recolocar', () => {
  it('applies the change at once and slides only the rows that moved', () => {
    const stays = row(0);
    const rises = row(80);
    let changed = false;
    recolocar(
      [stays, rises],
      () => {
        changed = true;
        rises.state.top = 40;
        rises.state.left = 10;
      },
      rhythm,
    );
    expect(changed).toBe(true);
    expect(stays.played).toEqual([]);
    expect(rises.played).toEqual([
      { frames: [{ transform: 'translate(-10px, 40px)' }, { transform: 'none' }], duration: 200 },
    ]);
  });

  it('leaves alone the rows that were hidden, that are hidden now, or that are off the screen', () => {
    const appears = row(0, 0);
    const goes = row(40);
    const far = row(5000);
    recolocar(
      [appears, goes, far],
      () => {
        appears.state.height = 40;
        goes.state.height = 0;
        far.state.top = 4000;
      },
      rhythm,
    );
    expect([...appears.played, ...goes.played, ...far.played]).toEqual([]);
  });

  it('under reduced motion a moved row only fades, briefly', () => {
    const rises = row(80);
    recolocar([rises], () => (rises.state.top = 40), { ...rhythm, still: true });
    expect(rises.played).toEqual([{ frames: [{ opacity: 0 }, { opacity: 1 }], duration: 100 }]);
  });

  it('a row that cannot animate just takes its place', () => {
    const old: Fila = { getBoundingClientRect: () => ({ top: 0, left: 0, height: 40 }) };
    let top = 0;
    old.getBoundingClientRect = () => ({ top: (top += 40), left: 0, height: 40 });
    expect(() => recolocar([old], () => undefined, rhythm)).not.toThrow();
  });
});

describe('recolocar, pressed again while rows still slide', () => {
  it('drops its own unfinished slide before reading where the row belongs', () => {
    const rises = row(80);
    let cancelled = 0;
    let other = 0;
    const running = [
      { id: 'tx-recoloca', cancel: () => void (cancelled += 1) },
      { id: 'hover', cancel: () => void (other += 1) },
    ];
    recolocar([Object.assign(rises, { getAnimations: () => running })], () => undefined, rhythm);
    expect([cancelled, other]).toEqual([1, 0]);
  });
});

describe('milisegundos', () => {
  it('reads a token in ms or in s, and falls back when there is none', () => {
    expect(milisegundos(' 200ms', 1)).toBe(200);
    expect(milisegundos('.2s', 1)).toBe(200);
    expect(milisegundos('', 150)).toBe(150);
  });
});

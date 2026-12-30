/**
 * The loading moon's eight phases, shared by the React moon and the QA
 * notice: new, three waxing, full, three mirrored waning, wrapping both ways.
 */

import { describe, expect, it } from 'vitest';
import { LUNA_FULL, LUNA_PHASE_MS, LUNA_PHASES, litPath, lunaPhase } from '../luna-espera';

describe('the loading moon', () => {
  it('turns through eight phases, 900ms each', () => {
    expect(LUNA_PHASES).toHaveLength(8);
    expect(LUNA_PHASE_MS).toBe(900);
    expect(LUNA_PHASES[0]).toEqual({ d: null, transform: null });
    expect(lunaPhase(LUNA_FULL)).toEqual({ d: litPath(1), transform: null });
  });

  it('wanes as the mirror of its waxing', () => {
    for (const step of [1, 2, 3]) {
      const waxing = lunaPhase(step);
      const waning = lunaPhase(8 - step);
      expect(waning.d).toBe(waxing.d);
      expect(waxing.transform).toBeNull();
      expect(waning.transform).toBe('scale(-1,1) translate(-22,0)');
    }
  });

  it('wraps any step, forwards and backwards', () => {
    expect(lunaPhase(8)).toBe(LUNA_PHASES[0]);
    expect(lunaPhase(13)).toBe(LUNA_PHASES[5]);
    expect(lunaPhase(-1)).toBe(LUNA_PHASES[7]);
    expect(lunaPhase(2.7)).toBe(LUNA_PHASES[2]);
  });

  it('draws the terminator on the right side of half', () => {
    expect(litPath(0.25)).toContain('0 1,0 11,2 Z');
    expect(litPath(0.75)).toContain('0 1,1 11,2 Z');
    expect(litPath(0.5)).toContain('A0.4,9');
  });
});

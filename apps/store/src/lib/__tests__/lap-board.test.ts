import { describe, expect, it } from 'vitest';
import { ringSpot } from '../lap-board';

describe('ringSpot', () => {
  it('spaces the spots evenly on the ring, the first one at -45°', () => {
    expect(ringSpot(0, 4, 44)).toEqual({ x: 81.11, y: 18.89 });
    expect(ringSpot(1, 4, 44)).toEqual({ x: 81.11, y: 81.11 });
    expect(ringSpot(2, 4, 44)).toEqual({ x: 18.89, y: 81.11 });
    expect(ringSpot(3, 4, 44)).toEqual({ x: 18.89, y: 18.89 });
  });

  it('takes another starting angle', () => {
    expect(ringSpot(0, 4, 10, 0)).toEqual({ x: 60, y: 50 });
  });
});

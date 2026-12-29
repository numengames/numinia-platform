/**
 * The platform's one tooltip: a thought bubble hung from the target's top right vertex, 1 CSS cm away
 * along the up-right diagonal; moved only as much as the window needs, and never over the target.
 */

import { describe, expect, it } from 'vitest';
import { CM, DIAGONAL, placeBubble } from '../rail-tip';

describe('placeBubble', () => {
  const viewport = { width: 1600, height: 900 };
  const size = { width: 120, height: 30 };
  const target = { left: 100, right: 200, top: 300, bottom: 340 };

  it('1 cm is 96/2.54 px and the diagonal splits it evenly on both axes', () => {
    expect(CM).toBeCloseTo(37.795, 3);
    expect(Math.hypot(DIAGONAL, DIAGONAL)).toBeCloseTo(CM, 9);
  });

  it('hangs 1 cm (total) up and to the right of the top right vertex', () => {
    const place = placeBubble(target, size, viewport);
    expect(place.below).toBe(false);
    // The bubble's lower left corner against the vertex.
    const dx = place.left - target.right;
    const dy = target.top - (place.top + size.height);
    expect(dx).toBeCloseTo(DIAGONAL, 9);
    expect(dy).toBeCloseTo(DIAGONAL, 9);
    expect(Math.hypot(dx, dy)).toBeCloseTo(CM, 9);
  });

  it('is a function of the target only: the same box, the same place', () => {
    expect(placeBubble(target, size, viewport)).toEqual(placeBubble({ ...target }, size, viewport));
  });

  it('no room above, still right of the target: only stays inside the window', () => {
    const high = { left: 100, right: 200, top: 10, bottom: 50 };
    expect(placeBubble(high, size, viewport)).toEqual({
      top: 8,
      left: 200 + DIAGONAL,
      below: false,
    });
  });

  it('slides in sideways only when the window would cut it, keeping the diagonal height', () => {
    const edge = { left: 1500, right: 1590, top: 300, bottom: 340 };
    const place = placeBubble(edge, size, viewport);
    expect(place.left).toBe(1472);
    expect(place.top).toBeCloseTo(300 - DIAGONAL - 30, 9);
    expect(place.below).toBe(false);
  });

  it('slid over the target and no room above: goes under it, never over it', () => {
    const corner = { left: 1500, right: 1590, top: 10, bottom: 54 };
    const place = placeBubble(corner, size, viewport);
    expect(place.below).toBe(true);
    expect(place.top).toBeGreaterThanOrEqual(corner.bottom);
  });

  it('a window smaller than the bubble still gives a position inside it', () => {
    const place = placeBubble(
      { left: 0, right: 10, top: 10, bottom: 20 },
      { width: 400, height: 80 },
      { width: 300, height: 60 },
    );
    expect(place.left).toBe(8);
    expect(place.top).toBe(8);
  });
});

/**
 * Where the one tooltip of the platform floats (rails, section heads, list bars, cards): a thought
 * bubble anchored to the TOP RIGHT vertex of the real target — never to the pointer, so it stays put
 * while the pointer moves inside the target and is the same for the keyboard. The bubble's lower left
 * corner sits 1 CSS cm away from that vertex along the up-right diagonal (1 cm in total, not per
 * axis); its two small bubbles climb from that corner back towards the vertex. It only moves off that
 * spot when the window would cut it, and then as little as needed: sideways it slides in; with no room
 * above it first just stays inside the window (when it is still to the right of the target) or goes
 * under the target (when it had to slide over it). It never covers the target. Its own module on
 * purpose: the rails' tooltip script is inlined into every page, and sharing lib/app-nav.ts with the
 * rails' script would turn both into an external chunk (the landing page ships no external JavaScript).
 */

import type { Point, Rect, Size } from './rails';

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(value, high));

/** 1 CSS cm in px (96 dpi / 2.54). */
export const CM = 96 / 2.54;
/** The offset on each axis for a total distance of 1 cm along the diagonal. */
export const DIAGONAL = CM / Math.SQRT2;

export interface Bubble extends Point {
  /** No room above and it had to slide over the target: it sits under it, small bubbles up. */
  readonly below: boolean;
}

/** `anchor` is the target's box: the bubble hangs from its top right vertex. */
export function placeBubble(anchor: Rect, tip: Size, viewport: Size, margin = 8): Bubble {
  const wanted = anchor.right + DIAGONAL;
  const left = clamp(wanted, margin, Math.max(margin, viewport.width - tip.width - margin));
  const slid = left < wanted - 0.5;
  const above = anchor.top - DIAGONAL - tip.height;
  const low = Math.max(margin, viewport.height - tip.height - margin);
  if (above >= margin) return { top: Math.min(above, low), left, below: false };
  // No room above: still to the right of the target, only stay inside the window; else go under it.
  if (!slid) return { top: clamp(above, margin, low), left, below: false };
  return { top: clamp(anchor.bottom + DIAGONAL, margin, low), left, below: true };
}

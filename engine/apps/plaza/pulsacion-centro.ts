// Builder on phones, slice 2 (M22b-2 part 2) — the small pure arithmetic: where the centre reticle points, and when a
// finger resting on a thing is a long press. No DOM, no clock: the page owns the timer and the pointer events.
import { GRACIA_PX } from "./gesto-dos-dedos.ts";

/** A finger that rests this long on a placed thing opens its inspector. */
export const LARGA_MS = 500;
/** Moves up to this far (CSS px, the two-finger grace radius) do not cancel a long press nor start a drag. */
export const QUIETO_PX = GRACIA_PX;

/** The screen point the reticle sits on: the middle of the 3D view's box. Null when the box has no area or is not finite. */
export function centroDe(r: { left: number; top: number; width: number; height: number }): { x: number; y: number } | null {
  const v = [r.left, r.top, r.width, r.height];
  if (!v.every(Number.isFinite) || r.width <= 0 || r.height <= 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** True while the finger is still inside the grace radius of where it landed (so the long press may still fire). */
export function sigueQuieto(x0: number, y0: number, x: number, y: number): boolean {
  const d = Math.hypot(x - x0, y - y0);
  return Number.isFinite(d) && d <= QUIETO_PX;
}

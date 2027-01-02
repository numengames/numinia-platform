// lanzado-politica: the arithmetic of a thing thrown across the world that somebody else sees fly (LAN2). Pure, so a test reads it; the drawing is
// lanzado.ts. The server has already decided where the thing lands: the page only draws a short arc from the thrower's hand to that spot.
export type P3 = { x: number; y: number; z: number };
/** What `view.lanzado` takes: from where, to where, how long it flies, how long to wait first (the throwing clip's wind-up), the colour. */
export type Tiro = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; ms?: number; retrasoMs?: number; color?: number; /** LAN3: who threw it (the entity): when the clip releases, the arc starts at that avatar's right hand; without it, or without the bone, at (x0,y0,z0) */ quien?: number };

export const MAX_TIROS = 3;          // flights alive at once (more are dropped: it is only a picture)
export const VUELO_MIN_MS = 200, VUELO_MAX_MS = 600; // the arc lasts at most 0.6 s
export const ALTO_MIN_M = 0.5, ALTO_MAX_M = 2.5;

/** How long the flight lasts (ms), clamped to [VUELO_MIN_MS, VUELO_MAX_MS]; a missing or odd value is the maximum. Pure. */
export const duracionDe = (ms: number | undefined): number => (Number.isFinite(ms) ? Math.max(VUELO_MIN_MS, Math.min(VUELO_MAX_MS, Math.round(ms as number))) : VUELO_MAX_MS);

/** The height of the arc's top above the straight line: a third of the way's length, between ALTO_MIN_M and ALTO_MAX_M. Pure. */
export const altoDe = (t: Tiro): number => Math.max(ALTO_MIN_M, Math.min(ALTO_MAX_M, Math.hypot(t.x1 - t.x0, t.z1 - t.z0) * 0.35));

/** Where the thing is at `f` in [0, 1] of its flight: straight line plus a parabola that is 0 at both ends and `altoDe` at the middle. Writes into `out`. Pure. */
export function puntoDelArco(t: Tiro, f: number, out: P3): P3 {
  const u = Math.max(0, Math.min(1, f)), alto = altoDe(t);
  out.x = t.x0 + (t.x1 - t.x0) * u; out.z = t.z0 + (t.z1 - t.z0) * u;
  out.y = t.y0 + (t.y1 - t.y0) * u + 4 * alto * u * (1 - u);
  return out;
}

/** A flight is worth drawing when its numbers are real and it goes somewhere (more than a hand's width). Pure. */
export const vale = (t: Tiro): boolean => [t.x0, t.y0, t.z0, t.x1, t.y1, t.z1].every(Number.isFinite) && Math.hypot(t.x1 - t.x0, t.y1 - t.y0, t.z1 - t.z0) > 0.3;

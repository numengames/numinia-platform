// pads: the jump pads of the shared state and the launch of a body standing on one.
import { fx, fxToFloat, fxMul, fxSqrt, fxDiv, fxClamp, TICK_HZ, byKey } from "../../core/src/index.ts";
import { BOUND, Y_BOUND, GRAVITY, FALL_MAX, VEL_MAX, IMPULSO_MAX, MODO_PIE, PAD_ENFRIA_TICKS, PADS_MAX, PAD_TOL, PAD_VUELO, PAD_CUENTA, PAD_STRIDE } from "./constantes.ts";
import { hasGeometry } from "./estado.ts";
import type { SimState, Columnas } from "./estado.ts";
import { groundHeight } from "./suelo.ts";

// sim 12: the jump pads the shared state lists (the trampolin feature's entries, keys «trampolin:<id>»: x y z radio altura, metres), sorted by key,
// at most PADS_MAX, as the flat table `setPads` takes plus their keys (the instance tells the features which one threw someone). null = none.
// Numbers are rounded to the state's own steps first, so the server's raw values and the page's received ones give the same integers. Pure.
const PAD_NUM_MAX = 100; // two of these squared still fit in Q16.16
export function padsFrom(values: Iterable<[string, Record<string, unknown>]>): { pads: Int32Array; claves: string[] } | null {
  const q = (v: unknown, d: number): number => Math.round(Number(v) * d) / d;
  const list = [...values].filter(([k, v]) => k.startsWith("trampolin:") && Number.isFinite(q(v.x, 1)) && Number.isFinite(q(v.z, 1)) && (Number(v.altura) > 0 || Number(v.empuje) > 0))
    .sort(byKey).slice(0, PADS_MAX);
  if (!list.length) return null;
  const pads = new Int32Array(list.length * PAD_STRIDE);
  // every number is cut to its range BEFORE it becomes fixed point or is multiplied (NaN ends as 0)
  const corta = (n: number, max: number): number => fx(Math.max(-max, Math.min(max, n)));
  list.forEach(([, v], i) => {
    const o = i * PAD_STRIDE;
    pads[o] = corta(q(v.x, 100), fxToFloat(BOUND)); pads[o + 1] = corta(q(v.y ?? 0, 100), fxToFloat(Y_BOUND)); pads[o + 2] = corta(q(v.z, 100), fxToFloat(BOUND)); pads[o + 3] = corta(q(v.radio, 10), PAD_NUM_MAX);
    pads[o + 4] = Number(v.altura) > 0 ? Math.min(VEL_MAX, fxSqrt(fxMul(2 * GRAVITY, corta(q(v.altura, 10), PAD_NUM_MAX)))) : 0;
    // sim 12 (additive): an optional sideways boost, the pad's `empuje` (m/s, 0 = none) along its direction (`dx`, `dz`, any length: the unit
    // vector is made here with integers, no trigonometry), in the same unit EMPUJAR uses (m/tick added to the body's impulse)
    const ex = corta(q(v.dx, 1000), PAD_NUM_MAX), ez = corta(q(v.dz, 1000), PAD_NUM_MAX), largo = fxSqrt(fxMul(ex, ex) + fxMul(ez, ez)), emp = Math.min(IMPULSO_MAX, corta(q(v.empuje, 10), PAD_NUM_MAX));
    if (largo > 0 && emp > 0) { pads[o + 5] = fxDiv(fxMul(fxDiv(ex, largo), emp), fx(TICK_HZ)); pads[o + 6] = fxDiv(fxMul(fxDiv(ez, largo), emp), fx(TICK_HZ)); }
  });
  return { pads, claves: list.map(([k]) => k.slice(10)) };
}
// sim 12: tell the simulation where the jump pads are (`padsFrom`); null = none. Both sides call it when the shared state changes.
export function setPads(s: SimState, pads: Int32Array | null): void { s.pads = pads; }

/** One applied input of body `e` against the pads: the cooldown runs down, or a pad throws it. `modo` is its mode before this input. */
export function lanzarPad(s: SimState, c: Columnas, e: number, modo: number): void {
  const { X, Y, Z, VY, IX, IZ, PAD } = c;
  // sim 12: jump pads (only when the world has some): a body on its feet, on the floor, inside a pad's disc and with no cooldown is thrown up before this input is applied
  if ((PAD[e] & PAD_CUENTA) > 0) PAD[e]--;
  else if (s.pads !== null && modo === MODO_PIE && VY[e] === 0 && Y[e] === (hasGeometry(s) ? groundHeight(X[e], Z[e], s, Y[e]) : 0)) {
    const P = s.pads;
    for (let k = 0; k < P.length; k += PAD_STRIDE) {
      const dx = X[e] - P[k], dz = Z[e] - P[k + 2], r = P[k + 3], dy = Y[e] - P[k + 1];
      if (dx > r || dx < -r || dz > r || dz < -r || dy > PAD_TOL || dy < -PAD_TOL || fxMul(dx, dx) + fxMul(dz, dz) > fxMul(r, r)) continue;
      VY[e] = fxClamp(VY[e] + P[k + 4], -FALL_MAX, VEL_MAX); IX[e] = fxClamp(IX[e] + P[k + 5], -VEL_MAX, VEL_MAX); IZ[e] = fxClamp(IZ[e] + P[k + 6], -VEL_MAX, VEL_MAX); PAD[e] = PAD_ENFRIA_TICKS | PAD_VUELO; s.lanzamientos.push(e, k / PAD_STRIDE);
      break;
    }
  }
}

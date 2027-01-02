// impulso: the dash, a short sweep along the ground.
import { fxMul, fxSqrt, fxDiv, fxClamp, FX_ONE } from "../../core/src/index.ts";
import { BOUND, STICK_MAX, COYOTE_TICKS, SNAP_DOWN, MODO_PIE, IMPULSO_DIST, IMPULSO_PASO, IMPULSO_MIN, IMPULSO_ENFRIA_TICKS, CONTACTO_PASOS } from "./constantes.ts";
import { hasGeometry } from "./estado.ts";
import type { SimState } from "./estado.ts";
import { blocked } from "./solidos.ts";
import { groundHeight } from "./suelo.ts";

/**
 * sim 10: the dash. Moves the body up to IMPULSO_DIST along the heading (mx, mz: stick units, any size; 0, 0 = no heading = no dash) and
 * leaves it standing on the ground there. Only a body on its feet (not frozen, not flying, not in the air) with no cooldown running can.
 * Returns whether it moved. Integers only; the same function runs on the server and in the owner's prediction.
 */
export function impulsar(s: SimState, e: number, mx: number, mz: number): boolean {
  const X = s.tf.cols.x, Y = s.tf.cols.y, Z = s.tf.cols.z, MO = s.mo.cols;
  if (MO.imp[e] > 0 || MO.modo[e] !== MODO_PIE) return false;
  const geo = hasGeometry(s), x0 = X[e], y0 = Y[e], z0 = Z[e];
  if (MO.vy[e] !== 0 || y0 !== (geo ? groundHeight(x0, z0, s, y0) : 0)) return false; // on the ground only: no hop, no arc
  const ax = fxClamp(mx, -STICK_MAX, STICK_MAX) * FX_ONE, az = fxClamp(mz, -STICK_MAX, STICK_MAX) * FX_ONE;
  const len = fxSqrt(fxMul(ax, ax) + fxMul(az, az));
  if (len === 0) return false;
  const ux = fxDiv(ax, len), uz = fxDiv(az, len);
  // the height of the ground to stand on at distance d, or null if the body cannot be there (a wall, a ledge too high, no ground within SNAP_DOWN)
  const llegada = (d: number, y: number): number | null => {
    const px = fxClamp(x0 + fxMul(ux, d), -BOUND, BOUND), pz = fxClamp(z0 + fxMul(uz, d), -BOUND, BOUND);
    if (!geo) return 0;
    const g = groundHeight(px, pz, s, y);
    if (g < y - SNAP_DOWN || blocked(s, px, y, pz) || blocked(s, px, g, pz)) return null;
    return g;
  };
  let libre = 0, yFin = y0, tope = -1;
  for (let d = IMPULSO_PASO; d <= IMPULSO_DIST; d += IMPULSO_PASO) {
    const g = llegada(d, yFin);
    if (g === null) { tope = d; break; }
    libre = d; yFin = g;
  }
  if (tope >= 0) { // close in on the obstacle: halve the gap six times (under 4 mm), keeping the last point that was fine
    let alto = tope;
    for (let k = 0; k < CONTACTO_PASOS; k++) {
      const mitad = (libre + alto) >> 1, g = llegada(mitad, yFin);
      if (g === null) alto = mitad; else { libre = mitad; yFin = g; }
    }
  }
  if (libre < IMPULSO_MIN) return false;
  X[e] = fxClamp(x0 + fxMul(ux, libre), -BOUND, BOUND); Z[e] = fxClamp(z0 + fxMul(uz, libre), -BOUND, BOUND); Y[e] = yFin;
  MO.vy[e] = 0; MO.air[e] = 0; MO.buf[e] = 0; MO.cy[e] = COYOTE_TICKS; MO.ix[e] = 0; MO.iz[e] = 0; MO.vx[e] = 0; MO.vz[e] = 0;
  MO.imp[e] = IMPULSO_ENFRIA_TICKS;
  s.impulsos.push(e, x0, y0, z0, X[e], yFin, Z[e]);
  return true;
}

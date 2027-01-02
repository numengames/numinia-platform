// andar: the horizontal half of one applied input (acceleration, push, walls and sliding).
import { ritmo } from "./leyes.ts";
import { fxMul, fxSqrt, fxDiv, fxClamp, FX_ONE } from "../../core/src/index.ts";
import { BOUND, VEL_MAX, FLY_FACTOR, FLY_SWEEP_M, GROUND_ACCEL, GROUND_BRAKE, AIR_CONTROL, BTN_RUN, MODO_QUIETO, MODO_VOLANDO, CONTACTO_PASOS, BODY_HEIGHT } from "./constantes.ts";
import type { SimState, Columnas } from "./estado.ts";
import { blocked as tapado, sacar } from "./solidos.ts";
import { groundHeight } from "./suelo.ts";
import { altoDe, posturaDe, pasoPostura } from "./postura.ts";

/** sim 7: one tick of the push's decay: the magnitude drops by an eighth, rounded UP, so it reaches exactly 0 from either sign
 * (`v - (v >> 3)` rounds the eighth down, which left up to 7 units of a positive push alive for ever). */
const decaer = (v: number): number => (v > 0 ? v - ((v + 7) >> 3) : v - (v >> 3));

/** `mx`, `mz`: the stick (Q16.16, length at most 1). `geo`: the world has geometry; `grounded`: the body stood on something before this input. */
export function andar(s: SimState, c: Columnas, e: number, mx: number, mz: number, buttons: number, geo: boolean, grounded: boolean): void {
  const { X, Y, Z, MODO, IX, IZ, VX, VZ } = c;
  const vuela = MODO[e] === MODO_VOLANDO;
  const p = posturaDe(s, e), alto = altoDe(s, e); // sim 13: low or floating
  // a low body must also fit on the step it would climb: under a ceiling there may be no room for both
  const blocked = (s: SimState, x: number, y: number, z: number): boolean => tapado(s, x, y, z, alto) || (alto !== BODY_HEIGHT && tapado(s, x, groundHeight(x, z, s, y), z, alto));
  const base = p !== 0 ? pasoPostura(s, p, buttons) : (buttons & BTN_RUN ? s.pasoCorrer : s.paso) * (vuela ? FLY_FACTOR : 1);
  const st = ritmo(s, X[e], Z[e], base);
  // sim 5: the stick sets the speed the body WANTS (tx, tz, m/tick); the body's own velocity goes toward it by at most
  // `rate` per tick: GROUND_ACCEL when it speeds up the way it already goes (or starts from rest), GROUND_BRAKE when it
  // slows down, stops or turns (more than ~27°, sim 9); AIR_CONTROL of either in the air (flying and a frozen body are not «in the air»).
  // It reaches the wanted speed exactly (never a tiny leftover), and a stick at rest ends in exactly 0.
  let vx = VX[e], vz = VZ[e];
  const tx = fxMul(mx, st), tz = fxMul(mz, st);
  const congelado = MODO[e] === MODO_QUIETO; // H2 historia 2: a frozen body does not move; its velocity is kept, so a one-tick freeze (the fight's slowing rungs) only skips a tick
  if (!congelado) {
    const dvx = tx - vx, dvz = tz - vz, dist = fxSqrt(fxMul(dvx, dvx) + fxMul(dvz, dvz));
    const vv = fxMul(vx, vx) + fxMul(vz, vz), tt = fxMul(tx, tx) + fxMul(tz, tz), dot = fxMul(vx, tx) + fxMul(vz, tz);
    // sim 9: the gentle rate is for a body speeding up roughly the way it already goes (within ~27°: cos² ≥ 0.8); a bigger turn is a turn, at the braking rate (a quarter turn at a run: 0.25 s, was 0.45 s)
    let rate = vv === 0 || (dot > 0 && tt >= vv && fxMul(dot, dot) * 5 >= fxMul(vv, tt) * 4) ? GROUND_ACCEL : GROUND_BRAKE;
    if (!grounded && MODO[e] !== MODO_VOLANDO) rate = fxMul(rate, AIR_CONTROL);
    if (vuela) rate *= FLY_FACTOR;
    if (dist <= rate) { vx = tx; vz = tz; }
    else { vx += fxDiv(fxMul(dvx, rate), dist); vz += fxDiv(fxMul(dvz, rate), dist); }
  }
  // H2 historia 3: EMPUJAR's impulse adds to the body's move and decays by 1/8 every tick it is applied
  // (an exact integer step that ends in exactly 0: ~0.4 s to all but stop, about 4 s to nothing); it slides along the same walls the body does.
  let nx = fxClamp(X[e] + fxClamp((congelado ? 0 : vx) + IX[e], -VEL_MAX, VEL_MAX), -BOUND, BOUND);
  let nz = fxClamp(Z[e] + fxClamp((congelado ? 0 : vz) + IZ[e], -VEL_MAX, VEL_MAX), -BOUND, BOUND);
  if (!geo) { X[e] = nx; Z[e] = nz; }
  else { // walked in pieces no longer than FLY_SWEEP_M; a wall stops the axis it blocks and the rest of the step slides along it
    const x0 = X[e], z0 = Z[e], ddx = nx - x0, ddz = nz - z0;
    const partes = Math.max(1, Math.ceil(fxSqrt(fxMul(ddx, ddx) + fxMul(ddz, ddz)) / FLY_SWEEP_M));
    let andaX = true, andaZ = true;
    for (let k = 1; k <= partes; k++) {
      const px = andaX ? x0 + Math.trunc(ddx * k / partes) : X[e], pz = andaZ ? z0 + Math.trunc(ddz * k / partes) : Z[e];
      if (!blocked(s, px, Y[e], pz)) { X[e] = px; Z[e] = pz; }
      else if (blocked(s, X[e], Y[e], Z[e])) { // sim 11: the body is ALREADY inside something (born there, a thing placed or moved onto it, a fall that ended against a wall): nudge it out, the shortest way
        if (partes <= 2 && !blocked(s, nx, Y[e], nz)) { X[e] = nx; Z[e] = nz; } // a walking or running step that ends free walks out by itself; a longer one could come out past a wall
        else if (sacar(s, e)) { vx = 0; vz = 0; nx = X[e]; nz = Z[e]; }
        break;
      }
      else if (px !== X[e] && !blocked(s, px, Y[e], Z[e])) { X[e] = px; andaZ = false; }   // U10/M6 h6: slide along a wall or a too-steep triangle
      else if (pz !== Z[e] && !blocked(s, X[e], Y[e], pz)) { Z[e] = pz; andaX = false; }
      else { // straight into it: go as far as it lets you (no gap left in front of a wall; the front reaches the next step)
        const cx = X[e], cz = Z[e], dx = px - cx, dz = pz - cz;
        let libre = 0, tope = FX_ONE;
        for (let c = 0; c < CONTACTO_PASOS; c++) {
          const mitad = (libre + tope) >> 1;
          if (blocked(s, cx + fxMul(dx, mitad), Y[e], cz + fxMul(dz, mitad))) tope = mitad; else libre = mitad;
        }
        X[e] = cx + fxMul(dx, libre); Z[e] = cz + fxMul(dz, libre);
        break;
      }
    }
  }
  if (!congelado && X[e] !== nx) vx = 0; // a wall (or a too-steep triangle) takes the speed it stopped
  if (!congelado && Z[e] !== nz) vz = 0;
  VX[e] = vx; VZ[e] = vz;
  IX[e] = decaer(IX[e]); IZ[e] = decaer(IZ[e]);
}

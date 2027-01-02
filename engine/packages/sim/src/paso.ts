// paso: one tick of the simulation (orders first, then each body's input), in this order.
import { fxMul, fxSqrt, fxDiv, fxClamp, FX_ONE } from "../../core/src/index.ts";
import { STICK_MAX, INPUT_STRIDE, NO_ORDERS, BTN_KNOWN, BTN_JUMP, BTN_IMPULSO, MODO_PIE, MODO_QUIETO, MODO_SENTADO, MODO_VOLANDO } from "./constantes.ts";
import { hasGeometry, columnas } from "./estado.ts";
import type { SimState } from "./estado.ts";
import { groundHeight } from "./suelo.ts";
import { trepando } from "./trepar.ts";
import { lanzarPad } from "./pads.ts";
import { impulsar } from "./impulso.ts";
import { aplicarOrdenes } from "./ordenes.ts";
import { andar } from "./andar.ts";
import { vertical } from "./vertical.ts";
import { cambiarPostura } from "./postura.ts";

/**
 * Inputs: Int32Array of quadruples [entity, mx, mz, buttons], mx/mz in [-127, 127], buttons BTN_*.
 * The caller orders them by entity; the sim re-sorts defensively so order never matters.
 * An avatar advances ONLY when one of its inputs is applied (gravity included): one input = one step of its owner's
 * clock, so the owner's prediction stays exact even on ticks where the server got no input from it (J2).
 */
export function step(s: SimState, inputs: Int32Array, orders: Int32Array = NO_ORDERS): void {
  const n = (inputs.length / INPUT_STRIDE) | 0;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => inputs[a * INPUT_STRIDE] - inputs[b * INPUT_STRIDE]);
  const c = columnas(s);
  const { X, Y, Z, VY, MODO, IMP } = c;
  s.impulsos.length = 0; s.trepas.length = 0; s.liberados.length = 0; s.lanzamientos.length = 0;
  aplicarOrdenes(s, c, orders);
  for (const i of order) {
    const o = i * INPUT_STRIDE, e = inputs[o];
    if (!s.world.alive[e] || !s.tf.has[e]) continue;
    let buttons = inputs[o + 3] & BTN_KNOWN;
    const modo = MODO[e];
    lanzarPad(s, c, e, modo); // sim 12: before this input is applied
    // H2 historia 4: seated — the stick or a jump stands you up (a normal step, right away); push already stood
    // you up when it landed (ordenes.ts). Otherwise you stay put: no gravity, no movement, nothing to slide on.
    if (modo === MODO_SENTADO) {
      const mxRaw = fxClamp(inputs[o + 1], -STICK_MAX, STICK_MAX), mzRaw = fxClamp(inputs[o + 2], -STICK_MAX, STICK_MAX);
      if (mxRaw === 0 && mzRaw === 0 && !(buttons & BTN_JUMP)) continue; // stays seated this tick
      MODO[e] = MODO_PIE;
    }
    if (MODO[e] !== MODO_VOLANDO) buttons = cambiarPostura(s, c, e, buttons); // sim 13: down, floating or up again, before this input moves it
    // sim 10: the dash cooldown runs down with every applied input; a dash input moves the body at once and its stick is the heading, not a walk
    if (IMP[e] > 0) IMP[e]--;
    let sx = inputs[o + 1], sz = inputs[o + 2];
    if (buttons & BTN_IMPULSO && impulsar(s, e, sx, sz)) { sx = 0; sz = 0; }
    // horizontal: the stick, walking or running (H2 historia 2: frozen ignores it, still on the floor or falling)
    let mx = fxDiv(fxClamp(sx, -STICK_MAX, STICK_MAX) * FX_ONE, STICK_MAX * FX_ONE);
    let mz = fxDiv(fxClamp(sz, -STICK_MAX, STICK_MAX) * FX_ONE, STICK_MAX * FX_ONE);
    if (MODO[e] === MODO_QUIETO) { mx = 0; mz = 0; }
    const len = fxSqrt(fxMul(mx, mx) + fxMul(mz, mz));
    if (len > FX_ONE) { mx = fxDiv(mx, len); mz = fxDiv(mz, len); } // no faster diagonals
    // sim 11: climbing (only with the world's switch on): decided before any walking, from the same input the page predicts with
    if (s.trepar !== null && MODO[e] === MODO_PIE && !(buttons & BTN_JUMP) && VY[e] <= 0 && trepando(s, e, mx, mz, buttons)) continue;
    // N1b: standing on something before this step (only with geometry — solids or a mesh: the flat plaza never needs
    // it, so the reference fingerprint stands)
    const geo = hasGeometry(s);
    const ground0 = geo ? groundHeight(X[e], Z[e], s, Y[e]) : 0;
    const grounded = VY[e] === 0 && Y[e] === ground0;
    const onGround = geo && grounded;
    andar(s, c, e, mx, mz, buttons, geo, grounded);
    vertical(s, c, e, buttons, geo, onGround);
  }
  s.tick++;
}

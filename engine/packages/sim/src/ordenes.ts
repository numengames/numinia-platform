// ordenes: what the server makes an avatar do on purpose, applied before the inputs of the tick.
import { fx, fxMul, fxSqrt, fxDiv, fxClamp, TICK_HZ } from "../../core/src/index.ts";
import { BOUND, Y_BOUND, FALL_MAX, VEL_MAX, IMPULSO_MAX, QUIETO_MAX, ORDER_STRIDE, ORDER_PONER, ORDER_QUIETO, ORDER_EMPUJAR, ORDER_SENTAR, ORDER_VOLAR, ORDER_IMPULSO, MODO_PIE, MODO_QUIETO, MODO_SENTADO, MODO_VOLANDO, MODO_REPTANDO } from "./constantes.ts";
import type { SimState, Columnas } from "./estado.ts";
import { impulsar } from "./impulso.ts";
import { posturaDe, cabeDePie } from "./postura.ts";

export function aplicarOrdenes(s: SimState, c: Columnas, orders: Int32Array): void {
  const { X, Y, Z, VY, AIR, BUF, MODO, CNT, IX, IZ, VX, VZ, CY, TRAS } = c;
  // D-045/H2: orders first (ascending entity, like inputs): the avatar is put there, still, frozen, pushed, seated
  // or flying, on whatever the order says.
  const no = (orders.length / ORDER_STRIDE) | 0;
  const oo = Array.from({ length: no }, (_, i) => i).sort((a, b) => orders[a * ORDER_STRIDE] - orders[b * ORDER_STRIDE]);
  for (const i of oo) {
    const o = i * ORDER_STRIDE, e = orders[o], tipo = orders[o + 1];
    if (!s.world.alive[e] || !s.tf.has[e]) continue;
    if (tipo === ORDER_PONER) {
      X[e] = fxClamp(orders[o + 2], -BOUND, BOUND); Y[e] = fxClamp(orders[o + 3], -Y_BOUND, Y_BOUND); Z[e] = fxClamp(orders[o + 4], -BOUND, BOUND);
      VY[e] = 0; AIR[e] = 0; BUF[e] = 0; MODO[e] = MODO_PIE; TRAS[e] = 0; CNT[e] = 0; VX[e] = 0; VZ[e] = 0; CY[e] = 0;
    } else if (tipo === ORDER_QUIETO) {
      const a = orders[o + 2];
      if (a > 0) { TRAS[e] = posturaDe(s, e); MODO[e] = MODO_QUIETO; CNT[e] = a > QUIETO_MAX ? QUIETO_MAX : a; }
      else if (MODO[e] === MODO_QUIETO) { MODO[e] = TRAS[e] || MODO_PIE; TRAS[e] = 0; CNT[e] = 0; }
    } else if (tipo === ORDER_EMPUJAR) {
      let vx = fxClamp(orders[o + 2], -IMPULSO_MAX, IMPULSO_MAX), vy = fxClamp(orders[o + 3], -IMPULSO_MAX, IMPULSO_MAX), vz = fxClamp(orders[o + 4], -IMPULSO_MAX, IMPULSO_MAX); // before squaring: a huge value would overflow
      const mag = fxSqrt(fxMul(vx, vx) + fxMul(vy, vy) + fxMul(vz, vz));
      if (mag > IMPULSO_MAX) { vx = fxDiv(fxMul(vx, IMPULSO_MAX), mag); vy = fxDiv(fxMul(vy, IMPULSO_MAX), mag); vz = fxDiv(fxMul(vz, IMPULSO_MAX), mag); }
      IX[e] = fxClamp(IX[e] + fxDiv(vx, fx(TICK_HZ)), -VEL_MAX, VEL_MAX); IZ[e] = fxClamp(IZ[e] + fxDiv(vz, fx(TICK_HZ)), -VEL_MAX, VEL_MAX); VY[e] = fxClamp(VY[e] + fxDiv(vy, fx(TICK_HZ)), -FALL_MAX, VEL_MAX);
      if (MODO[e] === MODO_SENTADO) { MODO[e] = MODO_PIE; } // a push gets you off a seat
    } else if (tipo === ORDER_SENTAR) {
      X[e] = fxClamp(orders[o + 2], -BOUND, BOUND); Y[e] = fxClamp(orders[o + 3], -Y_BOUND, Y_BOUND); Z[e] = fxClamp(orders[o + 4], -BOUND, BOUND);
      VY[e] = 0; AIR[e] = 0; BUF[e] = 0; MODO[e] = MODO_SENTADO; TRAS[e] = 0; CNT[e] = 0; IX[e] = 0; IZ[e] = 0; VX[e] = 0; VZ[e] = 0; CY[e] = 0;
    } else if (tipo === ORDER_VOLAR) {
      if (orders[o + 2] !== 0) { if (posturaDe(s, e) !== MODO_REPTANDO || cabeDePie(s, e)) { MODO[e] = MODO_VOLANDO; TRAS[e] = 0; } } // a flying body is upright: under a low ceiling it stays lying
      else if (MODO[e] === MODO_VOLANDO) MODO[e] = MODO_PIE;
    } else if (tipo === ORDER_IMPULSO) {
      impulsar(s, e, orders[o + 2], orders[o + 3]); // refused (cooldown, frozen, in the air, no room): nothing happens
    }
  }
}

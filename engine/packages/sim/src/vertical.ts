// vertical: the up and down half of one applied input (flight, jumps, gravity, ceilings and landing).
import { gravedad } from "./leyes.ts";
import { fxClamp } from "../../core/src/index.ts";
import { Y_BOUND, BODY_HEIGHT, FALL_MAX, FLY_VERT, JUMP_V, AIR_JUMP_V, JUMP_BUFFER, JUMP_CUT_GRAVITY, COYOTE_TICKS, SNAP_DOWN, BTN_JUMP, BTN_RUN, BTN_BAJAR, BTN_JUMP_RELEASED, PAD_VUELO, PAD_CUENTA, MODO_PIE, MODO_QUIETO, MODO_VOLANDO, MODO_NADANDO } from "./constantes.ts";
import type { SimState, Columnas } from "./estado.ts";
import { techo, blocked, sacar } from "./solidos.ts";
import { groundHeight } from "./suelo.ts";
import { altoDe, posturaDe, flotar } from "./postura.ts";

/** `geo`: the world has geometry; `onGround`: it has and the body stood on something before this input moved it. */
export function vertical(s: SimState, c: Columnas, e: number, buttons: number, geo: boolean, onGround: boolean): void {
  const { X, Y, Z, VY, AIR, BUF, MODO, CNT, CY, PAD, TRAS } = c;
  // H2 historia 2: the countdown is spent by applied INPUTS, not server ticks, so a client that predicts from
  // the same inputs decounts identically. sim 13: it gives back the posture the freeze found.
  const descontar = (): void => { if (MODO[e] === MODO_QUIETO) { CNT[e]--; if (CNT[e] <= 0) { CNT[e] = 0; MODO[e] = TRAS[e] || MODO_PIE; TRAS[e] = 0; } } };
  // vertical: H2 historia 4 — flying has no gravity; SALTAR climbs, BAJAR (additive button) descends, both at
  // walk/run speed; a ceiling stops the climb and the floor the descent. Otherwise J2 as before: jump
  // from the ground, or the one jump in the air, then gravity, then a ceiling stops the rise and the ground the fall
  // (frozen: gravity still runs, so someone caught in the air falls).
  if (MODO[e] === MODO_VOLANDO) {
    const vst = (buttons & BTN_RUN ? s.pasoCorrer : s.paso) * FLY_VERT;
    let y = Y[e];
    if (buttons & BTN_JUMP) y += vst;
    if (buttons & BTN_BAJAR) y -= vst;
    if (geo && y > Y[e]) { const c = techo(s, X[e], Y[e], Z[e], y - Y[e]); if (c !== null && y + BODY_HEIGHT > c) y = c - BODY_HEIGHT; }
    if (geo && y < Y[e]) { const g = groundHeight(X[e], Z[e], s, Y[e]); if (y < g) y = g > Y[e] ? Y[e] : g; }
    Y[e] = fxClamp(y, -Y_BOUND, Y_BOUND); VY[e] = 0; AIR[e] = 0; BUF[e] = 0; PAD[e] &= PAD_CUENTA; // flying ends a pad's throw
    return;
  }
  if (posturaDe(s, e) === MODO_NADANDO) { flotar(s, c, e); descontar(); return; }
  const alto = altoDe(s, e);
  const ground = geo ? groundHeight(X[e], Z[e], s, Y[e]) : 0;
  let y = Y[e], vy = VY[e], air = AIR[e];
  let buf = MODO[e] === MODO_QUIETO ? BUF[e] : (buttons & BTN_JUMP ? JUMP_BUFFER + 1 : BUF[e]);
  if (onGround && ground < y && y - ground <= SNAP_DOWN) y = ground; // N1b: down a step, still on the ground
  // sim 5: standing refills the coyote ticks; they run down only while falling off an edge (a jump empties them)
  let cy = CY[e];
  if (y <= ground) cy = COYOTE_TICKS;
  if (buf > 0) {
    buf--;
    const lanzado = (PAD[e] & PAD_VUELO) !== 0; // a pad's throw is never lowered or topped up by a jump: no ground jump below its speed, and the throw spends the air jump until landing
    if (y <= ground) { if (!lanzado || vy < JUMP_V) vy = JUMP_V; buf = 0; cy = 0; }
    else if (cy > 0 && air === 0) { if (!lanzado || vy < JUMP_V) vy = JUMP_V; buf = 0; cy = 0; }   // coyote: a ground jump a moment after the edge (the air jump stays)
    else if (air === 0 && !lanzado) { vy = AIR_JUMP_V; air = 1; buf = 0; }
  }
  if (y > ground && cy > 0) cy--;
  const aceleracion = gravedad(s, X[e], Z[e]);
  const grav = vy > 0 && buttons & BTN_JUMP_RELEASED && !(PAD[e] & PAD_VUELO) ? aceleracion * JUMP_CUT_GRAVITY : aceleracion; // sim 5: let go of jump while rising: cut the rise
  let vy1 = vy - grav < -FALL_MAX ? -FALL_MAX : vy - grav;
  const antes = y;
  y += (vy + vy1) >> 1; // the exact parabola for constant gravity: mean of the speeds before and after
  if (geo && y > antes) { // rising: the head stops at a ceiling and the fall starts there (never through it, onto its top)
    const c = techo(s, X[e], antes, Z[e], y - antes, alto);
    if (c !== null && y + alto > c) { y = c - alto < antes ? antes : c - alto; if (vy1 > 0) vy1 = 0; }
  }
  vy = vy1;
  if (y <= ground) { y = ground; vy = 0; air = 0; PAD[e] &= PAD_CUENTA; }
  Y[e] = y; VY[e] = vy; AIR[e] = air; BUF[e] = buf; CY[e] = y <= ground ? COYOTE_TICKS : cy;
  if (geo && y < antes && blocked(s, X[e], y, Z[e], alto)) sacar(s, e); // sim 11: a fall beside a ledge ended inside it: out now, not next tick
  descontar();
}

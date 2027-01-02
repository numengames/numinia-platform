// trepar: climbable faces (which boxes, which face a body touches) and one tick of climbing.
import { fx, fxDiv, fxClamp, FX_ONE, TICK_HZ, byKey } from "../../core/src/index.ts";
import { BODY_RADIUS, BODY_HEIGHT, STEP_UP, SNAP_DOWN, SOLIDS_MAX, BOUND, CONTACTO_PASOS, BTN_TREPAR, BTN_REPTAR, COYOTE_TICKS } from "./constantes.ts";
import type { SimState } from "./estado.ts";
import { cellOf, cellKey, solidGrid } from "./rejilla.ts";
import { blocked, techo, esSolido } from "./solidos.ts";
import { groundHeight } from "./suelo.ts";

/** sim 11: the climbing speed (metres per tick: 1.5 m/s), how far from a face a body can still grab it, and how far in from the edge it
 * is put when it mantles onto the top. */
export const TREPAR_V = fxDiv(fx(1.5), fx(TICK_HZ));
export const TREPAR_ALCANCE = fx(0.12);
export const TREPAR_REMATE = fx(0.1);
/** The pull at the edge (metres per tick: 3 m/s): the last STEP_UP of the face, the move over the edge, and the move out over it to come down. */
export const TREPAR_IMPULSO = fxDiv(fx(3), fx(TICK_HZ));
/** Along the face, holding on (metres per tick: 1 m/s). */
export const TREPAR_LADO = fxDiv(fx(1), fx(TICK_HZ));
/** From half the stick on, it asks for something. */
const MEDIO = FX_ONE >> 1;
export type Cara = { o: number; sx: number; sz: number };
/** sim 11: the climbable face a body at (x, y, z) touches (within TREPAR_ALCANCE of its footprint, the face's height reaching the body's
 * height range), and the unit direction INTO it (sx, sz one of ±1, the other 0); null = none. The nearest face wins, ties go to the box
 * listed first, so server and page choose alike. */
export function caraTrepable(s: SimState, x: number, y: number, z: number): Cara | null { return buscarCara(s, x, y, z, y + STEP_UP); }
/** The same, among the faces whose top is above `min`; with `dir`, only one straight ahead that way (its span takes in the point ± `m`). */
function buscarCara(s: SimState, x: number, y: number, z: number, min: number, dir?: { sx: number; sz: number }, m = 0): Cara | null {
  const flags = s.trepar, grid = solidGrid(s);
  if (!flags || !grid) return null;
  const b = s.solids, reach = BODY_RADIUS + TREPAR_ALCANCE;
  let mejor: Cara | null = null, hueco = reach;
  const cx0 = cellOf(x - reach), cx1 = cellOf(x + reach), cz0 = cellOf(z - reach), cz1 = cellOf(z + reach);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const k = cellKey(cx, cz);
      for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
        const o = grid.boxes[p];
        if (!flags[(o / 6) | 0]) continue;
        if (b[o + 4] <= min || b[o + 1] >= y + BODY_HEIGHT) continue; // too low to need climbing (it is stepped onto), or above the head
        const dx = Math.max(b[o] - x, x - b[o + 3], 0), dz = Math.max(b[o + 2] - z, z - b[o + 5], 0);
        if (dx > reach || dz > reach || (dx === 0 && dz === 0)) continue;
        const enX = dir ? dir.sx : dx >= dz, g = enX ? dx : dz;
        if (g > hueco || (mejor && g === hueco && o >= mejor.o)) continue;
        const c = enX ? { o, sx: x < b[o] ? 1 : -1, sz: 0 } : { o, sx: 0, sz: z < b[o + 2] ? 1 : -1 };
        if (dir && (!g || dx + dz - g > m || c.sx !== dir.sx || c.sz !== dir.sz)) continue;
        hueco = g; mejor = c;
      }
    }
  }
  return mejor;
}
/** The faces a body at (x, y, z) can hold: from the floor, only one too high to step onto; off the floor, also the last STEP_UP of a face, its
 * top included (that is the edge), unless it is a mere step over the floor `g`. */
const asidero = (y: number, g: number): number => (y <= g ? y : Math.max(y - 1 - STEP_UP, g)) + STEP_UP;
/** The edge a body off the floor is holding, for whoever draws it: the unit direction into the face and how far the feet are under the top
 * (Q16.16, STEP_UP…0), or null (on the face proper, on the floor, nothing climbable). Pure, from the position alone: it works for any body. */
export function bordeTrepable(s: SimState, x: number, y: number, z: number): { sx: number; sz: number; falta: number } | null {
  if (!buscarCara(s, x, y, z, y - 1)) return null;
  const g = groundHeight(x, z, s, y), c = y > g ? buscarCara(s, x, y, z, asidero(y, g)) : null, falta = c ? s.solids[c.o + 4] - y : -1;
  return c && falta >= 0 && falta <= STEP_UP ? { sx: c.sx, sz: c.sz, falta } : null;
}
/** `v` moved toward `meta` by at most TREPAR_IMPULSO. */
const acercar = (v: number, meta: number): number => v + fxClamp(meta - v, -TREPAR_IMPULSO, TREPAR_IMPULSO);
/** Is there headroom for a standing body at (x, y, z)? `blocked` does not see a FLAT mesh triangle over the waist (it takes it for a floor): this does. */
function cabeza(s: SimState, x: number, y: number, z: number): boolean {
  const c = s.mesh ? techo(s, x, y, z, BODY_HEIGHT - STEP_UP, STEP_UP) : null;
  return c === null || c >= y + BODY_HEIGHT;
}
/** Where a body stands once up, along one axis of the box (`lo`…`hi`): just inside the edge it came over (`d` = ±1), or beside where it was
 * (`d` = 0); the middle when the top is too narrow for that. */
function sitioArriba(v: number, d: number, lo: number, hi: number): number {
  const m = BODY_RADIUS + (d ? TREPAR_REMATE : 0);
  if (hi - lo < 2 * m) return (lo + hi) >> 1;
  return d > 0 ? lo + m : d < 0 ? hi - m : fxClamp(v, lo + m, hi - m);
}
/** Put the body at (x, y, z) holding the wall (its own speed is spent; a jump from here is a ground jump) and say so (`que`: 1 = climbing, 2 = up). */
function agarrado(s: SimState, e: number, que: number, x: number, y: number, z: number): true {
  const T = s.tf.cols, M = s.mo.cols;
  T.x[e] = x; T.y[e] = y; T.z[e] = z;
  M.vy[e] = 0; M.air[e] = 0; M.buf[e] = 0; M.vx[e] = 0; M.vz[e] = 0; M.ix[e] = 0; M.iz[e] = 0; M.cy[e] = COYOTE_TICKS;
  s.trepas.push(e, que, x, y, z);
  return true;
}
/** One tick along the face `c` toward `d` (±1; 0 = hold still), at the same height. The side of the body that leads needs a climbable face in front of it, so the
 * body stops with its whole width on the face: at its end, at a gap, before a part nobody may climb, a wall or a low ceiling. There it holds on. */
function travesia(s: SimState, e: number, x: number, y: number, z: number, c: Cara, d: number, min: number): true {
  const b = s.solids, j = c.sx ? 2 : 0, v = c.sx ? z : x, lo = b[c.o + j], hi = b[c.o + j + 3], m = Math.min(BODY_RADIUS, (hi - lo) >> 1);
  const vuelve = d > 0 ? v < lo : v > hi; // it hangs by a corner, past the end of the face: coming back onto it needs nothing more
  for (let k = 0, paso = TREPAR_LADO; k <= CONTACTO_PASOS; k++, paso >>= 1) {
    const w = v + d * paso, nx = c.sx ? x : w, nz = c.sx ? w : z, borde = w + d * m;
    if (Math.abs(w) > BOUND || !(vuelve || buscarCara(s, c.sx ? x : borde, y, c.sx ? borde : z, min, c))) continue;
    const ny = Math.max(y, groundHeight(nx, nz, s, y)); // a step under the feet is stepped onto
    if (!blocked(s, nx, ny, nz) && cabeza(s, nx, ny, nz)) return agarrado(s, e, 1, nx, ny, nz);
  }
  return agarrado(s, e, 1, x, y, z);
}
/** Standing on a climbable top near its edge, holding, with the stick out over it: one tick toward hanging from that edge. Only over a real drop
 * (a step or a neighbouring top is walked) and with room for the body beside the wall; false = nothing to come down from here. */
function asomar(s: SimState, e: number, x: number, y: number, z: number, mx: number, mz: number): boolean {
  const grid = solidGrid(s), b = s.solids, ejeX = Math.abs(mx) >= Math.abs(mz), m = ejeX ? mx : mz;
  if (!grid || Math.abs(m) < MEDIO) return false;
  const v = ejeX ? x : z, i = ejeX ? 0 : 2, d = m > 0 ? 1 : -1;
  for (let q = 0; q < 4; q++) for (let k = cellKey(cellOf(q & 1 ? x + BODY_RADIUS : x - BODY_RADIUS), cellOf(q & 2 ? z + BODY_RADIUS : z - BODY_RADIUS)), p = grid.starts[k]; p < grid.starts[k + 1]; p++) { // the cells of the footprint's corners
    const o = grid.boxes[p];
    if (!s.trepar![(o / 6) | 0] || b[o + 4] !== y || x + BODY_RADIUS <= b[o] || x - BODY_RADIUS >= b[o + 3] || z + BODY_RADIUS <= b[o + 2] || z - BODY_RADIUS >= b[o + 5]) continue;
    const fuera = d > 0 ? b[o + i + 3] + BODY_RADIUS : b[o + i] - BODY_RADIUS; // flush with the face, outside
    if ((fuera - v) * d > 2 * BODY_RADIUS + TREPAR_REMATE) continue; // still well inside the top: it walks
    const fx1 = ejeX ? fuera : x, fz1 = ejeX ? z : fuera, nx = ejeX ? acercar(x, fuera) : x, nz = ejeX ? z : acercar(z, fuera);
    if (y - groundHeight(fx1, fz1, s, y) <= SNAP_DOWN || blocked(s, fx1, y, fz1) || blocked(s, nx, y, nz) || !cabeza(s, fx1, y, fz1)) continue;
    return agarrado(s, e, 1, nx, y, nz);
  }
  return false;
}
/** sim 11: one tick of climbing for avatar `e`, or false (nothing climbable to hold, or no wish to climb). `mx`, `mz` = the stick as the
 * step reads it (-1…1, Q16.16). Up the face, pulled up its last STEP_UP, over the edge onto the top (carried in by a push that dies out, so the
 * same input stream lands the same whether the stick is kept or let go), and the way back: out over the edge and down. The phase is read from
 * the position every tick: nothing is stored, so a page that starts again from any snapshot goes on alike.
 * With the button held and the feet off the floor, the stick mostly along the face goes along it, and BTN_REPTAR («stay low») with the stick at
 * rest holds still; without BTN_REPTAR the button alone goes up, as ever. */
export function trepando(s: SimState, e: number, mx: number, mz: number, buttons: number): boolean {
  const x = s.tf.cols.x[e], y0 = s.tf.cols.y[e], z = s.tf.cols.z[e], boton = (buttons & BTN_TREPAR) !== 0;
  if (!boton && mx === 0 && mz === 0) return false;
  const cerca = buscarCara(s, x, y0, z, y0 - 1);
  if (!cerca && !boton) return false;
  const g = groundHeight(x, z, s, y0), b = s.solids;
  if (boton && y0 === g && asomar(s, e, x, y0, z, mx, mz)) return true;
  if (!cerca) return false;
  const min = asidero(y0, g), en = (sx: number, sz: number, m = 0): Cara | null => buscarCara(s, x, y0, z, min, { sx, sz }, m);
  let cara = buscarCara(s, x, y0, z, min);
  if (!cara) return false;
  const hacia = (c: Cara): number => mx * c.sx + mz * c.sz; // the stick's part along the way into the face
  const { sx, sz } = cara, manda = (a: number, b: number): boolean => boton && Math.abs(a) >= MEDIO && Math.abs(a) > Math.abs(b); // the stick is mostly `a`
  // held by a corner, with the stick along another face straight in front (the one just left ends beside it): that one is gone along
  if (y0 > g && manda(hacia(cara), sx ? mz : mx) && !en(sx, sz)) cara = en(sz, sx) ?? en(-sz, -sx) ?? cara;
  const al = cara.sx ? mz : mx, d = manda(al, hacia(cara)) ? Math.sign(al) : 0;
  // the way along runs into another climbable face (an inside corner): that is pushing into it, so it goes up that one
  const rincon = d ? en(cara.sx ? 0 : d, cara.sx ? d : 0, BODY_RADIUS - 1) : null;
  if (rincon) cara = rincon;
  else if (d || (boton && buttons & BTN_REPTAR && Math.abs(hacia(cara)) < MEDIO)) return y0 > g && !blocked(s, x, y0, z) && travesia(s, e, x, y0, z, cara, d, min); // on the floor it just walks
  if (boton && hacia(cara) <= -MEDIO) {
    if (y0 <= g) return false; // already standing: pushing away from a face just walks away
    const y = Math.max(g, y0 - TREPAR_V);
    return !blocked(s, x, y, z) && agarrado(s, e, 1, x, y, z);
  }
  if (!boton && hacia(cara) < MEDIO) return false;
  if (blocked(s, x, y0, z)) return false; // already inside something: it is not climbed out of, the walk puts the body outside
  let y = y0;
  for (; cara && (boton || hacia(cara) >= MEDIO); cara = buscarCara(s, x, y0, z, b[cara.o + 4])) {
    const o = cara.o, cima = b[o + 4];
    if (y0 + TREPAR_V + STEP_UP < cima) { y = y0 + TREPAR_V; break; }
    const tx = sitioArriba(x, cara.sx, b[o], b[o + 3]), tz = sitioArriba(z, cara.sz, b[o + 2], b[o + 5]), nx = acercar(x, tx), nz = acercar(z, tz);
    if (groundHeight(nx, nz, s, cima) !== cima || blocked(s, nx, cima, nz) || !cabeza(s, nx, cima, nz) || !cabeza(s, tx, cima, tz)) continue; // no room on top: on up the next face, if one goes on from here
    if (y0 < cima) { y = Math.min(cima, y0 + TREPAR_IMPULSO); break; }
    agarrado(s, e, 2, nx, cima, nz);
    s.mo.cols.ix[e] = (tx - nx) >> 3; s.mo.cols.iz[e] = (tz - nz) >> 3; // a push loses an eighth per tick: it adds up to the rest of the way
    return true;
  }
  if (y > y0) { // a ceiling stops the climb (the head never goes through it)
    const c = techo(s, x, y0, z, y - y0);
    if (c !== null && y + BODY_HEIGHT > c) y = Math.max(y0, c - BODY_HEIGHT);
  }
  return agarrado(s, e, 1, x, y, z);
}
/** sim 11: the boxes of `solidsFrom` that may be climbed: the flags (1 per box, same order, same SOLIDS_MAX cut) of things with `trepable: true`,
 * or null when climbing is off (the world's switch, the `trepar` feature's state entry `mundo` with `activa: true`, is not on) or no box is
 * flagged. Pure; the server and the page both call it with the same shared state, so they honour the same faces. */
export function trepablesFrom(values: Iterable<[string, Record<string, unknown>]>): Uint8Array | null {
  const todos = [...values];
  const interruptor = todos.find(([k]) => k === CLAVE_TREPAR);
  if (!interruptor || interruptor[1].activa !== true) return null;
  const list = todos.filter(([, v]) => esSolido(v)).sort(byKey).slice(0, SOLIDS_MAX);
  const out = new Uint8Array(list.length);
  list.forEach(([, v], i) => { if (v.trepable === true) out[i] = 1; });
  return out.includes(1) ? out : null;
}
/** The key of the switch in the shared state: the `trepar` feature's entry «mundo» ({ activa }); present = climbing is on. */
export const CLAVE_TREPAR = "trepar:mundo";
/** sim 11: tell the simulation which boxes may be climbed (`trepablesFrom`); null = none. Both sides call it when the shared state changes. */
export function setTrepar(s: SimState, flags: Uint8Array | null): void { s.trepar = flags; }

// postura: crawling and surface swimming: when a body goes low, floats or stands again, how tall it is meanwhile, and the water of the shared state.
import { fx } from "../../core/src/index.ts";
import { BODY_HEIGHT, REPTAR_ALTO, REPTAR_STEP, NADAR_CALADO, NADAR_HACE_PIE, NADAR_STEP, NADAR_RAPIDO_STEP, NADAR_FLOTA_V, NADAR_EMPUJE, Y_BOUND, JUMP_V, BTN_JUMP, BTN_RUN, BTN_REPTAR, PAD_VUELO, PAD_CUENTA, MODO_PIE, MODO_QUIETO, MODO_REPTANDO, MODO_NADANDO } from "./constantes.ts";
import type { SimState, Columnas } from "./estado.ts";
import { blocked } from "./solidos.ts";
import { CLAVE_ENTORNO, groundHeight } from "./suelo.ts";

/** MODO_REPTANDO, MODO_NADANDO or 0: how the body is held, also while it is frozen (ORDER_QUIETO keeps the posture it found). */
export function posturaDe(s: SimState, e: number): number {
  const M = s.mo.cols, m = M.modo[e] === MODO_QUIETO ? M.tras[e] : M.modo[e];
  return m === MODO_REPTANDO || m === MODO_NADANDO ? m : 0;
}
/** How tall body `e` is for walls and ceilings now (Q16.16). A swimmer keeps the standing height, so it always fits when it stands up. */
export const altoDe = (s: SimState, e: number): number => (posturaDe(s, e) === MODO_REPTANDO ? REPTAR_ALTO : BODY_HEIGHT);

/** Can avatar `e` stand up where it is? What keeps a crawling body down under a low ceiling. Pure. */
export const cabeDePie = (s: SimState, e: number): boolean => !blocked(s, s.tf.cols.x[e], s.tf.cols.y[e], s.tf.cols.z[e]);

/** The water surface (Q16.16) over the point (x, z), or null: dry, or outside every swim zone of a world that declares some. Pure, integers. */
export function aguaEn(s: SimState, x: number, z: number): number | null {
  const q = s.aguaZonas;
  if (s.agua === null || q === null) return s.agua;
  for (let i = 0; i < q.length; i += 4) if (x >= q[i] && z >= q[i + 1] && x <= q[i + 2] && z <= q[i + 3]) return s.agua;
  return null;
}

/** One applied input's change of posture, before it moves the body. Returns the buttons left for the rest of the step: a low or floating
 * body does not jump, except out of the water, which this does itself. Only bodies on their feet, low, floating or frozen get here. */
export function cambiarPostura(s: SimState, c: Columnas, e: number, buttons: number): number {
  const { X, Y, Z, VY, AIR, BUF, MODO, CY, PAD, TRAS } = c;
  const helado = MODO[e] === MODO_QUIETO, agua = aguaEn(s, X[e], Z[e]), antes = posturaDe(s, e);
  const quiere = !helado && (buttons & BTN_REPTAR) !== 0;
  if (antes === 0 && agua === null && !quiere) return buttons; // the usual body: nothing is looked at
  const y = Y[e], fondo = groundHeight(X[e], Z[e], s, y), prof = agua === null ? -1 : agua - y; // how far the feet are under the surface
  let p = antes;
  if (p === MODO_NADANDO) {
    if (agua === null || agua - fondo <= NADAR_HACE_PIE || prof < NADAR_CALADO >> 1) p = 0; // its feet reach the floor, it left the swim zone, or the water went away
    else if (!helado && buttons & BTN_JUMP && VY[e] >= 0 && prof <= NADAR_CALADO + (NADAR_CALADO >> 2)) { // a leap out of the water, whole whether the key is held or not (a pad's throw)
      MODO[e] = MODO_PIE; VY[e] = JUMP_V; AIR[e] = 0; BUF[e] = 0; CY[e] = 0; PAD[e] |= PAD_VUELO;
      return buttons & ~BTN_JUMP;
    }
  } else if (prof >= NADAR_CALADO && VY[e] <= 0 && agua! - fondo >= NADAR_CALADO && (p === 0 || cabeDePie(s, e))) {
    p = MODO_NADANDO; AIR[e] = 0; BUF[e] = 0; CY[e] = 0; PAD[e] &= PAD_CUENTA;
  } else if (p === MODO_REPTANDO) {
    if (!helado && (!quiere || prof > REPTAR_ALTO) && cabeDePie(s, e)) p = 0;
  } else if (quiere && prof <= REPTAR_ALTO && VY[e] === 0 && y === fondo) { p = MODO_REPTANDO; BUF[e] = 0; }
  if (p !== antes) { if (helado) TRAS[e] = p; else MODO[e] = p; }
  return p === 0 ? buttons : buttons & ~BTN_JUMP;
}

/** The horizontal pace (m/tick at full stick) of a crawling or swimming body. */
export function pasoPostura(s: SimState, p: number, buttons: number): number {
  if (p === MODO_REPTANDO) return Math.min(s.paso, REPTAR_STEP);
  return buttons & BTN_RUN ? Math.min(s.pasoCorrer, NADAR_RAPIDO_STEP) : Math.min(s.paso, NADAR_STEP);
}

/** The vertical half of a swimmer's input: its speed goes toward what takes the feet to NADAR_CALADO under the surface and stops exactly there. */
export function flotar(s: SimState, c: Columnas, e: number): void {
  const { X, Y, Z, VY } = c, falta = s.agua! - NADAR_CALADO - Y[e];
  const meta = Math.max(-NADAR_FLOTA_V, Math.min(NADAR_FLOTA_V, falta));
  let vy = VY[e];
  if (vy < -NADAR_FLOTA_V) vy = Math.trunc(vy / 2); // a dive from a height is braked by the water
  if (Math.abs(meta - vy) <= NADAR_EMPUJE) vy = meta; else vy += meta > vy ? NADAR_EMPUJE : -NADAR_EMPUJE;
  let y = Y[e] + vy;
  const fondo = groundHeight(X[e], Z[e], s, Y[e]);
  if (vy > 0 && blocked(s, X[e], y, Z[e])) { y = Y[e]; vy = 0; } // something over the head: it waits under it
  if (y <= fondo) { y = fondo; vy = 0; }
  Y[e] = Math.max(-Y_BOUND, Math.min(Y_BOUND, y)); VY[e] = y === s.agua! - NADAR_CALADO ? 0 : vy;
}

/** Tell the simulation where the world's water surface is (metres), or null = no water. `zonas`: the rectangles it is limited to, or null = the whole world.
 * Both sides call it with `aguaDelEstado` and `zonasAguaDelEstado`. */
export function setAgua(s: SimState, nivelM: number | null, zonas: Int32Array | null = null): void { s.agua = nivelM === null ? null : fx(nivelM); s.aguaZonas = zonas; }
/** The water level (m) the shared state «entorno:zona» asks for (`agua: true`, `aguaNivel`), or null: no world has water unless its file says so. */
export function aguaDelEstado(objetos: Iterable<[string, Record<string, unknown>]>): number | null {
  for (const [k, v] of objetos) if (k === CLAVE_ENTORNO) return !!v && v.agua === true && Number.isFinite(Number(v.aguaNivel)) ? Math.round(Number(v.aguaNivel) * 100) / 100 : null; // in the state's own steps, so the server's raw value and the page's received one give the same integer
  return null;
}
/** The swim zones the shared state «entorno:zona» declares (`aguaZonas`: "x,z,width,depth;…" in metres, centred like the `agua` element), as the flat
 * rectangles `setAgua` takes; null = none declared, the water is everywhere. A piece that cannot be read is no water there, never a flooded world. */
export function zonasAguaDelEstado(objetos: Iterable<[string, Record<string, unknown>]>): Int32Array | null {
  for (const [k, v] of objetos) if (k === CLAVE_ENTORNO) {
    if (!v || typeof v.aguaZonas !== "string" || v.aguaZonas === "") return null;
    const q: number[] = [];
    for (const t of v.aguaZonas.split(";")) {
      const n = t.split(",").map(Number);
      if (n.length !== 4 || !n.every(Number.isFinite)) continue;
      const [x, z, a, l] = n.map(fx), a2 = a >> 1, l2 = l >> 1;
      q.push(x - a2, z - l2, x + a2, z + l2);
    }
    return Int32Array.from(q);
  }
  return null;
}

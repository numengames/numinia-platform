// suelo: what holds a body up (the flat floor or disc, box tops, the world mesh) and what the shared state says about it.
import { fx, FX_ONE } from "../../core/src/index.ts";
import { rayBvh, triNormal } from "./bvh.ts";
import type { Bvh } from "./bvh.ts";
import { BODY_RADIUS, STEP_UP, Y_BOUND } from "./constantes.ts";
import { hasGeometry } from "./estado.ts";
import type { SimState } from "./estado.ts";
import { cellOf, cellKey, solidGrid } from "./rejilla.ts";

/** True when the avatar stands on its floor (vertical speed 0, feet at the ground under it). */
export function onFloor(s: SimState, e: number): boolean {
  const y = s.tf.cols.y[e];
  return s.mo.cols.vy[e] === 0 && y === (hasGeometry(s) ? groundHeight(s.tf.cols.x[e], s.tf.cols.z[e], s, y) : 0);
}

/** Height of the ground under the body standing at (x, z), Q16.16. A flat plaza, plus (U10) the tops of solid things
 * the body's footprint (the square BODY_RADIUS around (x, z), the same square that collides) stands over: the highest
 * top not more than STEP_UP over your feet `y`; plus (M6) the world mesh when `s` has one: a ray straight down from
 * STEP_UP over the feet (so a step up to STEP_UP counts as ground) to the bottom of the world — only when the hit
 * triangle is walkable (h6: a wall or a ceiling under your feet is not floor, even if the ray reaches it first) — and
 * one more from each corner of the footprint, which only counts a FLAT triangle (a stair tread, a landing; never a
 * slope, so a body on a hill stands on the hill under its centre). Ground under the whole footprint, not its centre
 * point, is what lets a body climb stairs whose treads are shallower than it is wide: its front stands on the next
 * step before it touches the one after. Without solids and without a mesh nothing is looked at (the reference
 * fingerprint never sees them). When testing a transfer off a deck, probe just the centre without that box. */
export function groundHeight(x: number, z: number, s?: SimState, y = 0, excludeDeck = -1): number {
  if (!s) return 0;
  const radius = excludeDeck < 0 ? BODY_RADIUS : 0;
  let g = s.piso; // 0 (the flat plaza) unless a terrain mesh replaced it (N5: hills and a pond bed lie under y = 0)
  if (s.disco > 0 && fueraDelDisco(s.disco, x, z)) g = PISO_SIN_SUELO; // a disc world: past its edge the flat floor is gone (solids and the mesh still count)
  const lim = y + STEP_UP;
  const grid = solidGrid(s);
  if (grid) {
    const b = s.solids;
    const cx0 = cellOf(x - radius), cx1 = cellOf(x + radius), cz0 = cellOf(z - radius), cz1 = cellOf(z + radius);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = cellKey(cx, cz);
        for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
          const o = grid.boxes[p];
          if (o === excludeDeck || x + radius <= b[o] || x - radius >= b[o + 3] || z + radius <= b[o + 2] || z - radius >= b[o + 5]) continue;
          const top = b[o + 4];
          if (top > g && top <= lim) g = top;
        }
      }
    }
  }
  const m = s.mesh;
  if (m) {
    const h = rayBvh(m, x, lim, z, 0, -FX_ONE, 0, lim + MESH_FLOOR);
    let plano = true; // the flat plaza and the boxes are level
    if (h && h.y > g) { const ny = triNormal(m, h.tri).ny; if (ny >= MAX_SLOPE_COS) { g = h.y; plano = ny >= FLAT_COS; } }
    const centro = g;
    // the footprint's corners, only when the centre stands on something level (a tread, a floor; never a hill or a
    // ramp, which keep the feet on the ground under the centre) and only for a step above it, so the ray stops there
    for (let k = 0; radius && plano && k < 4; k++) {
      const c = rayBvh(m, k & 1 ? x + BODY_RADIUS : x - BODY_RADIUS, lim, k & 2 ? z + BODY_RADIUS : z - BODY_RADIUS, 0, -FX_ONE, 0, lim - centro - ESCALON_MIN);
      if (c && c.y > g && triNormal(m, c.tri).ny >= FLAT_COS) g = c.y;
    }
  }
  return g;
}
/** A triangle at least this level (cos 3° in Q16.16) is a tread or a floor: the footprint's corners stand on it. */
export const FLAT_COS = 65446;
/** A corner's floor counts only this far (12 cm) or more above the centre's: a stair step, never the unevenness of the
 * ground (a kink of the terrain next to a flat patch stays under it, so hills keep the feet on the ground under the
 * centre). Stairs with lower risers never needed it: a body only stalls when the step its front touches is more than
 * STEP_UP over its feet, two risers of 0.2 m or more. */
const ESCALON_MIN = fx(0.12);
/** How far under the feet a world mesh is still ground (the `Transform` floor, 500 m). */
const MESH_FLOOR = fx(500);
/** M6 h6: a triangle whose up-facing normal is below this (Rapier's default character-controller slope limit, 50°)
 * is a wall or a ceiling, never a floor or a ramp to walk up. cos(50°) in Q16.16. */
export const MAX_SLOPE_COS = 42126;

/** M6: set (or clear) the world's collision mesh, a tree built with `buildBvh` from the same quantized triangles on
 * both sides. Not part of the state fingerprint. */
export function setMesh(s: SimState, mesh: Bvh | null, piso = 0): void { s.mesh = mesh; s.piso = piso; }
/** N5: `piso` for a world whose mesh IS the whole ground (the seeded terrain): there is no flat floor at y = 0 under it, so where the
 * mesh has no ground (outside its border) a body keeps falling until D-045's void sends it back. Y_BOUND, the lowest `Transform` y. */
export const PISO_SIN_SUELO = -Y_BOUND;
/** A world with no ground (entorno `suelo: "ninguno"`, sky above and below): the shared state «entorno:zona» says so and there is no flat floor at y = 0
 * either, so whoever walks off the geometry falls instead of standing on thin air. Pure; the instance and the page both ask it (`allState()` entries)
 * and hand `PISO_SIN_SUELO` to `setMesh`, as they do for the terrain. A world that never says it keeps `piso` 0 and the same fingerprint. */
export const CLAVE_ENTORNO = "entorno:zona";
export function sinSueloDelEstado(objetos: Iterable<[string, Record<string, unknown>]>): boolean {
  for (const [k, v] of objetos) if (k === CLAVE_ENTORNO) return !!v && v.suelo === "ninguno";
  return false;
}
/** Does the shared state ask for hills at all: «naturaleza:mundo» or «espacio-base:mundo» on? Either one does, whatever order the entries come in
 * (the espacio base can be on while nature is off, which is the Alchemist Towers plateau): the page loads the terrain code only when this is true.
 * It used to stop at the FIRST of the two keys, so a world with nature off and the base on predicted a flat floor and corrected every snapshot uphill. */
export function pideTerrenoElEstado(objetos: Iterable<[string, Record<string, unknown>]>): boolean {
  for (const [k, v] of objetos) if ((k === "naturaleza:mundo" || k === "espacio-base:mundo") && !!v && v.activa !== false && !(k === "naturaleza:mundo" && v.soloFauna === true)) return true; // fauna only asks for no hills
  return false;
}
/** Where the void starts (m) in a world with no ground that gives no `sueloMinimo` (D-045): 100 m under y = 0. Its own `sueloMinimo` wins. */
export const SUELO_MINIMO_SIN_SUELO = -100;
/** A world whose flat floor is a DISC (entorno `suelo.forma: "disco"` + `suelo.radio`, metres): centred on the origin, the flat floor at y = 0
 * exists only within `radio`; past it nobody is held up (a fall, then D-045's void and the return to the spawn point, instance). `disco` in
 * `SimState` is the radius in Q16.16 (0 = no disc: the flat floor is endless, as always; the reference fingerprint never sees it). Integers
 * only: the squares are taken on x, z, R shifted 4 bits (1/4096 m), so they stay exact in a float64 (2000 m → 8.2e6, squared 6.7e13). */
export function setDisco(s: SimState, radioM: number): void { s.disco = radioM > 0 ? fx(radioM) : 0; }
function fueraDelDisco(r: number, x: number, z: number): boolean {
  const a = x >> 4, b = z >> 4, c = r >> 4;
  return a * a + b * b > c * c;
}
/** The disc's radius (m) the shared state «entorno:zona» asks for (`sueloForma: "disco"`, `sueloRadio`), 0 = none. Pure: the instance and the page both ask it. */
export function discoDelEstado(objetos: Iterable<[string, Record<string, unknown>]>): number {
  for (const [k, v] of objetos) if (k === CLAVE_ENTORNO) return !!v && v.sueloForma === "disco" && Number(v.sueloRadio) > 0 ? Number(v.sueloRadio) : 0;
  return 0;
}
/** The void under a disc world that gives no `sueloMinimo` (m): 50 m down, a few seconds of fall. Its own `sueloMinimo` wins. */
export const SUELO_MINIMO_DISCO = -50;

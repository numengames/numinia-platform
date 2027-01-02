// solidos: what a body cannot walk through (boxes, ceilings, steep triangles), the boxes of the shared state and how a body gets out of one.
import { fx, fxMul, FX_ONE, byKey } from "../../core/src/index.ts";
import { triCrossesBox, rayBvh, boxBvh, triNormal, triAabb } from "./bvh.ts";
import { MODO_PIE, MODO_REPTANDO, BOUND, BODY_RADIUS, BODY_HEIGHT, STEP_UP, SOLIDS_MAX, MODO_NADANDO } from "./constantes.ts";
import { columnas, hasGeometry } from "./estado.ts";
import type { SimState } from "./estado.ts";
import { cellOf, cellKey, solidGrid } from "./rejilla.ts";
import { groundHeight, MAX_SLOPE_COS } from "./suelo.ts";
import { altoDe, posturaDe } from "./postura.ts";

/** The underside of the lowest thing over the head of a body at (x, y, z) that a rise of `subida` (Q16.16) could reach,
 * or null: the bottoms of the solid boxes over the footprint at or above the head, and the mesh straight up from the
 * middle of the body at the centre and each corner of the footprint (from the middle, so a head already touching a
 * ceiling still finds it). Only with geometry; never part of the fingerprint's flat-plaza path. */
export function techo(s: SimState, x: number, y: number, z: number, subida: number, alto = BODY_HEIGHT): number | null {
  const cabeza = y + alto;
  let c: number | null = null;
  const grid = solidGrid(s);
  if (grid) {
    const b = s.solids;
    const cx0 = cellOf(x - BODY_RADIUS), cx1 = cellOf(x + BODY_RADIUS), cz0 = cellOf(z - BODY_RADIUS), cz1 = cellOf(z + BODY_RADIUS);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = cellKey(cx, cz);
        for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
          const o = grid.boxes[p];
          if (x + BODY_RADIUS <= b[o] || x - BODY_RADIUS >= b[o + 3] || z + BODY_RADIUS <= b[o + 2] || z - BODY_RADIUS >= b[o + 5]) continue;
          const bajo = b[o + 1];
          if (bajo >= cabeza && bajo < cabeza + subida && (c === null || bajo < c)) c = bajo;
        }
      }
    }
  }
  const m = s.mesh;
  if (m) {
    const medio = y + (alto >> 1), alcance = cabeza + subida - medio;
    for (let k = 0; k < 5; k++) {
      const px = k === 0 ? x : k & 1 ? x + BODY_RADIUS : x - BODY_RADIUS, pz = k === 0 ? z : k & 2 ? z + BODY_RADIUS : z - BODY_RADIUS;
      const h = rayBvh(m, px, medio, pz, 0, FX_ONE, 0, alcance);
      if (h && h.y >= cabeza - FX_STEP_TECHO && (c === null || h.y < c)) c = h.y < cabeza ? cabeza : h.y;
    }
  }
  return c;
}
/** A mesh ceiling found this little under the head (1/64 m, the mesh's own grain) still counts as the ceiling the head touches. */
const FX_STEP_TECHO = 1024;
/** Does a body standing at (x, y, z) overlap a box it cannot step onto? `alto` (sim 13): how tall it is, less while it crawls. */
export function blockedBoxes(s: SimState, x: number, y: number, z: number, alto = BODY_HEIGHT): boolean {
  return overlapsBoxes(s, x, y, z, alto, STEP_UP, NINGUNA);
}
const NINGUNA: readonly number[] = [];
function overlapsBoxes(s: SimState, x: number, y: number, z: number, alto: number, step: number, ignore: readonly number[]): boolean {
  const grid = solidGrid(s);
  if (!grid) return false;
  const b = s.solids;
  const cx0 = cellOf(x - BODY_RADIUS), cx1 = cellOf(x + BODY_RADIUS), cz0 = cellOf(z - BODY_RADIUS), cz1 = cellOf(z + BODY_RADIUS);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const k = cellKey(cx, cz);
      for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
        const o = grid.boxes[p];
        if (x + BODY_RADIUS <= b[o] || x - BODY_RADIUS >= b[o + 3] || z + BODY_RADIUS <= b[o + 2] || z - BODY_RADIUS >= b[o + 5]) continue;
        if (y + alto <= b[o + 1]) continue;      // the box is above your head
        if (b[o + 4] <= y + step || ignore.includes(o)) continue;
        return true;
      }
    }
  }
  return false;
}
/** M6 h5-h6: does a body standing at (x, y, z) overlap a mesh triangle too steep to stand on (a wall or a ceiling)?
 * Walkable triangles (slope within MAX_SLOPE_COS) never block: groundHeight's ray already stands you on them. */
export function blockedMesh(s: SimState, x: number, y: number, z: number, tapan?: number[], alto = BODY_HEIGHT): boolean {
  const m = s.mesh;
  if (!m) return false;
  const x0 = x - BODY_RADIUS, x1 = x + BODY_RADIUS, z0 = z - BODY_RADIUS, z1 = z + BODY_RADIUS;
  for (const tri of boxBvh(m, x0, y, z0, x1, y + alto, z1)) {
    if (triNormal(m, tri).ny >= MAX_SLOPE_COS) continue; // a floor or a walkable ramp, not a wall
    const t = triAabb(m, tri);
    if (y + alto <= t.y0) continue; // triangle above the head
    if (t.y1 <= y + STEP_UP) continue;      // low enough to step onto
    // QA Simposio 2026-11-11: the triangle itself must cross the part of the body that cannot step over it (from STEP_UP
    // to the head), not just its AABB: a long slanted triangle's AABB is mostly air and was an invisible wall.
    if (!triCrossesBox(m, tri, x0, y + STEP_UP, z0, x1, y + alto, z1)) continue;
    if (tapan) { tapan.push(triNormal(m, tri).ny); continue; } // porque.ts: how steep is each thing in the way
    return true;
  }
  return !!tapan && tapan.length > 0;
}
/** Does a body standing at (x, y, z) overlap anything (box or mesh triangle) it cannot stand on or step onto? */
export function blocked(s: SimState, x: number, y: number, z: number, alto = BODY_HEIGHT): boolean {
  return blockedBoxes(s, x, y, z, alto) || blockedMesh(s, x, y, z, undefined, alto);
}
/** Is avatar `e` standing inside something it cannot stand on or step onto (a solid box or a too-steep triangle)? Pure; what the
 * unstick rule of `step` and the tests ask. Always false in a world with no geometry. */
export function dentroDeSolido(s: SimState, e: number): boolean {
  return hasGeometry(s) && blocked(s, s.tf.cols.x[e], s.tf.cols.y[e], s.tf.cols.z[e], altoDe(s, e));
}
/** sim 11 (the «stuck inside a block» fix): the rings (m) `sitioLibre` tries, nearest first, to put a body found inside a solid outside it. */
const LIBERAR_RADIOS: readonly number[] = [0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1, 1.5, 2, 3, 4, 6];
/** sim 11: put avatar `e`, found inside a solid, at the nearest free spot (`sitioLibre`); its horizontal speed is spent, and it lands if it stands.
 * False when there is no free spot within reach (the body stays; the walking rules below still apply). Records the move in `s.liberados`. */
export function sacar(s: SimState, e: number): boolean {
  const X = s.tf.cols.x, Y = s.tf.cols.y, Z = s.tf.cols.z, M = s.mo.cols;
  const nada = posturaDe(s, e) === MODO_NADANDO; // a swimmer is put beside the thing at the height it floats, not on the bed
  const p = sitioLibre(s, X[e], Y[e], Z[e], LIBERAR_RADIOS, 0, 8, altoDe(s, e), nada ? Y[e] : -Infinity);
  if (!p) return false;
  s.liberados.push(e, X[e], Y[e], Z[e], p.x, p.y, p.z);
  X[e] = p.x; Y[e] = p.y; Z[e] = p.z; M.vx[e] = 0; M.vz[e] = 0; M.ix[e] = 0; M.iz[e] = 0;
  if (p.y === groundHeight(p.x, p.z, s, p.y)) { M.vy[e] = 0; M.air[e] = 0; }
  return true;
}
/** N16 (teletransporte): a free spot to put a body near (x, z), Q16.16, or null. `radios` (metres) are the rings tried
 * in order (0 = the point itself), eight headings each (45° apart) starting at heading `rumbo` (0-7, 0 = +z, 2 = +x) so
 * you land on the side you came from. A spot counts when it is inside the world (1 m from the edge), its floor (the
 * highest top up to STEP_UP over `y`) is at most `caida` metres under `y`, and a body standing there overlaps no solid.
 * Integers only, like the rest of the sim; never called inside `step`: the instance asks it when it moves someone on
 * purpose (the reference fingerprint never sees it). `alto`: the body's height; `minimo`: a height it is never put under (a swimmer's). */
const D45 = 46341; // sin 45° in Q16.16
const RUMBOS: readonly (readonly [number, number])[] = [[0, FX_ONE], [D45, D45], [FX_ONE, 0], [D45, -D45], [0, -FX_ONE], [-D45, -D45], [-FX_ONE, 0], [-D45, D45]];
export function sitioLibre(s: SimState, x: number, y: number, z: number, radios: readonly number[], rumbo = 0, caida = 1, alto = BODY_HEIGHT, minimo = -Infinity): { x: number; y: number; z: number } | null {
  const lim = BOUND - FX_ONE, bajo = fx(caida);
  for (const r of radios) {
    const R = fx(r);
    for (let k = 0; k < (R > 0 ? 8 : 1); k++) {
      const [dx, dz] = RUMBOS[(((rumbo + k) % 8) + 8) % 8];
      const px = x + fxMul(R, dx), pz = z + fxMul(R, dz);
      if (px < -lim || px > lim || pz < -lim || pz > lim) continue;
      const g = Math.max(minimo, groundHeight(px, pz, s, y));
      if (y - g > bajo || (hasGeometry(s) && blocked(s, px, g, pz, alto))) continue;
      return { x: px, y: g, z: pz };
    }
  }
  return null;
}
/** Replace the solid boxes (both the server and the page call it when the shared state of things changes). */
export function setSolids(s: SimState, boxes: Int32Array): void { s.solids = boxes; }
/** Does this value count as a solid box? (`solido: true`, not `colision: "malla"` — its own triangles collide, so its box
 * would only be an invisible wall around stairs, ramps and ledges — and a world box with some width and depth.) The one rule `solidsFrom` and the counters share. */
export const esSolido = (v: Record<string, unknown>): boolean => v.solido === true && v.colision !== "malla" && Number(v.bx1) > Number(v.bx0) && Number(v.bz1) > Number(v.bz0);
/** How many solid things the shared state holds, however many the simulation honours (`solidsFrom` keeps at most SOLIDS_MAX). Pure; counts, never decides. */
export function contarSolidos(values: Iterable<[string, Record<string, unknown>]>): number {
  let n = 0;
  for (const [, v] of values) if (esSolido(v)) n++;
  return n;
}
/** How many solid things are beyond the SOLIDS_MAX the simulation honours (0 = all of them count): they are still drawn and saved, but people walk through them. */
export function solidosFueraDeTope(values: Iterable<[string, Record<string, unknown>]>): number {
  return Math.max(0, contarSolidos(values) - SOLIDS_MAX);
}
/** The boxes of every value with `solido: true` and its world box (bx0…bz1, metres), at most SOLIDS_MAX, in key order. */
export function solidsFrom(values: Iterable<[string, Record<string, unknown>]>, plataformas?: { clave: string; offset: number }[]): Int32Array {
  const list = [...values].filter(([, v]) => esSolido(v))
    .sort(byKey).slice(0, SOLIDS_MAX);
  const out = new Int32Array(list.length * 6);
  list.forEach(([clave, v], i) => {
    if (clave.startsWith("movedores:")) plataformas?.push({ clave, offset: i * 6 });
    ["bx0", "by0", "bz0", "bx1", "by1", "bz1"].forEach((k, j) => { out[i * 6 + j] = fx(Number(v[k])); }); });
  return out;
}

/** Does the platform at offset `a` of `boxes` (the boxes `s` holds now) hold body `e` up? */
export function rider(s: SimState, e: number, boxes: Int32Array, a: number): boolean {
  const { x, y, z } = s.tf.cols, { modo, vy } = s.mo.cols;
  if (vy[e] || (modo[e] !== MODO_PIE && modo[e] !== MODO_REPTANDO) || y[e] !== boxes[a+4] ||
      x[e]+BODY_RADIUS <= boxes[a] || x[e]-BODY_RADIUS >= boxes[a+3] ||
      z[e]+BODY_RADIUS <= boxes[a+2] || z[e]-BODY_RADIUS >= boxes[a+5]) return false;
  // Keep the normal footprint over a drop. At a flush seam the centre decides
  // which surface carries the body, even if the trailing foot still overlaps.
  const aboard = x[e] >= boxes[a] && x[e] <= boxes[a+3] && z[e] >= boxes[a+2] && z[e] <= boxes[a+5];
  return aboard || groundHeight(x[e], z[e], s, y[e], a) !== y[e];
}

/** Transport is not walking: no step allowance, and the boxes in `decks` (the one that carries the body, or all that may move) do not count. */
export function obstructed(s: SimState, x: number, y: number, z: number, height: number, decks: readonly number[]): boolean {
  return Math.abs(x) > BOUND || Math.abs(z) > BOUND || y < s.piso ||
    overlapsBoxes(s, x, y, z, height, 0, decks) || blockedMesh(s, x, y, z, undefined, height);
}

/** Carry a standing body once per published change, never once per local replayed input. Who carries whom is read from the boxes BEFORE the
 * change (all the platforms of a tick move at once), like the server's preflight (plataformas.ts): the first in key order that holds the body up. */
export function actualizarSolidos(s: SimState, values: Iterable<[string, Record<string, unknown>]>) {
  const prev = s.plataformas, antes = s.solids;
  const ahora: { clave: string; offset: number }[] = [];
  const cajas = solidsFrom(values, ahora);
  const { X, Y, Z } = columnas(s);
  const viajes: { e: number; deck: number; dx: number; dy: number; dz: number }[] = [];
  for (const { clave, offset: b } of prev?.length ? ahora : []) {
    const a = prev!.find(v => v.clave === clave)?.offset;
    if (a === undefined) continue;
    const dx = cajas[b] - antes[a], dy = cajas[b+4] - antes[a+4], dz = cajas[b+2] - antes[a+2];
    if (!(dx || dy || dz) || Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz)) > FX_ONE ||
        dx*dx + dy*dy + dz*dz > FX_ONE*FX_ONE) continue;
    for (let e = 0; e < X.length; e++) if (s.world.alive[e] && s.tf.has[e] && s.mo.has[e] && rider(s, e, antes, a)) viajes.push({ e, deck: b, dx, dy, dz });
  }
  setSolids(s, cajas); s.plataformas = ahora;
  const llevados: number[] = [];
  for (const { e, deck, dx, dy, dz } of viajes) {
    const x = X[e]+dx, y = Y[e]+dy, z = Z[e]+dz;
    if (llevados.includes(e) || obstructed(s, x, y, z, altoDe(s,e), [deck])) continue;
    X[e] = x; Y[e] = y; Z[e] = z; llevados.push(e);
  }
}

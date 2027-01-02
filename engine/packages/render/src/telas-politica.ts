// telas-politica (TEX1): the numbers and the maths of fabrics on things, as plain code (no three.js), so the tests see exactly
// what telas.ts paints. A thing's `tela` names a fabric of features/objetos/telas.json; the page loads its texture only when a
// thing wears it (telas-vista.ts fetches telas.ts with the first one) and drops it when the last thing stops wearing it.
//  - Texture density comes from METRES, not from the model's own UVs: each vertex is projected along the axis its normal
//    points to (a box face gets a flat tile; a model with no UV at all still gets a fabric) and scaled by the thing's scale, so
//    a big banner and a small cushion show the same weave size. The tile is `metros` wide at scale 1.
//  - Phones stay cool (AGENTS.md principle 2): every tier draws the colour map (512 px, 1.4 MB of video memory with its mips);
//    only tier A (a desktop) also loads the relief map and the velvet's sheen. A tier holds at most TELAS_MAX different fabrics
//    at once; a thing asking for one more keeps its own material (never an error, never a missing thing).
import type { Nivel } from "./calidad.ts";

/** A fabric as the page reads it (features/objetos/telas.json; the catalogue arrives by `createView` option `telas`). */
export type Tela = { color: string; normal: string; metros: number; rugosidad: number; brillo?: number };

/** Side (px) of every fabric texture on disk (tools/bajar-telas.mjs). */
export const TELA_PX = 512;

/** Different fabrics held in video memory at once, by tier (each also counts its relief on tier A). Chosen so that all of them
 * together stay under 5 % of the tier's `texture_memory` cap in limits.json (test/telas.test.ts checks it). */
export const TELAS_MAX: Record<Nivel, number> = { A: 16, B: 8, C: 8, D: 4 };

/** Does this tier load the relief (normal) map? Only a desktop: on a phone it is one more texture to sample on every pixel. */
export const conRelieve = (n: Nivel): boolean => n === "A";
/** Does this tier draw the velvet's sheen (a physical material)? Only a desktop. */
export const conLustre = (n: Nivel): boolean => n === "A";
/** Anisotropic filtering of a fabric, by tier. */
export const anisotropia = (n: Nivel): number => (n === "A" ? 4 : 1);

/** Video memory of one RGBA8 texture of `px` × `px` with its mip chain (×4/3), in bytes. */
export const bytesTextura = (px: number): number => Math.round(px * px * 4 * (4 / 3));
/** Video memory of `n` different fabrics resident on a tier, in bytes (colour always; relief only where the tier loads it). */
export const bytesTelas = (n: number, nivel: Nivel, px: number = TELA_PX): number => Math.max(0, n | 0) * bytesTextura(px) * (conRelieve(nivel) ? 2 : 1);

/** Which axis (0 x · 1 y · 2 z) a normal points along the most (ties go to y, then x). */
export function ejeDominante(nx: number, ny: number, nz: number): 0 | 1 | 2 {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ay >= ax && ay >= az) return 1;
  return ax >= az ? 0 : 2;
}

/**
 * Texture coordinates in metres: for each vertex, its place in the thing (`pos`, xyz per vertex, in the thing's own axes; `rel` = a
 * column-major 4×4 that takes the mesh's points there, or null) times the thing's scale, projected flat along the axis its normal
 * points to (x faces use z,y · y faces use x,z · z faces use x,y), divided by the tile size. Returns [u, v] per vertex.
 */
export function uvEnMundo(pos: ArrayLike<number>, nor: ArrayLike<number>, esc: readonly [number, number, number], metros: number, rel: ArrayLike<number> | null = null): Float32Array {
  const n = Math.floor(pos.length / 3), out = new Float32Array(n * 2);
  const m = Math.max(1e-3, metros), ex = Math.abs(esc[0]), ey = Math.abs(esc[1]), ez = Math.abs(esc[2]);
  const r = rel ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let i = 0; i < n; i++) {
    const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2], qx = nor[i * 3] ?? 0, qy = nor[i * 3 + 1] ?? 1, qz = nor[i * 3 + 2] ?? 0;
    const x = (r[0] * px + r[4] * py + r[8] * pz + r[12]) * ex, y = (r[1] * px + r[5] * py + r[9] * pz + r[13]) * ey, z = (r[2] * px + r[6] * py + r[10] * pz + r[14]) * ez;
    const gx = r[0] * qx + r[4] * qy + r[8] * qz, gy = r[1] * qx + r[5] * qy + r[9] * qz, gz = r[2] * qx + r[6] * qy + r[10] * qz;
    const eje = ejeDominante(gx, gy, gz);
    out[i * 2] = (eje === 0 ? z : x) / m;
    out[i * 2 + 1] = (eje === 1 ? z : y) / m;
  }
  return out;
}

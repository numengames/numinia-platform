// objetos — the maths of the server part: the wire's rounding, a thing's world box, and the ground it stands on.
import { transformarPuntos } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { PASO } from "./feature.ts";

/** Round to the wire's step and drop float noise, so what is saved is what every page receives. */
export const q = (v: unknown, paso: number) => Number((Math.round(Number(v) / paso) * paso).toFixed(paso < 0.1 ? 2 : 1));
export const girado = (g: number) => q(((((g + 180) % 360) + 360) % 360) - 180, PASO.grados);
/** EDI1: does the message leave the thing at the same x, y, z (to the wire's step)? A pinned thing only accepts those. */
export const sitioIgual = (o: Msg, m: Msg) => (["x", "y", "z"] as const).every((k) => q(m[k], PASO.pos) === Number(o[k]));
export type Caja = [number, number, number, number, number, number]; // x0 y0 z0 x1 y1 z1

/** U10: the world box (axis-aligned) of a thing's own box after its scale, turn (YXZ, degrees) and position: what
 * `solido` collides with. Computed here once, so every page and the server's simulation get the same numbers.
 * M6 h8: the rotation itself is `transformarPuntos` (packages/feature), shared with the server wiring that turns a
 * `malla` thing's .glb triangles into world space (R-1: one piece of maths, not two). */
export function cajaEnMundo(o: Msg, c: Caja): Record<"bx0" | "by0" | "bz0" | "bx1" | "by1" | "bz1", number> {
  const esquinas = new Float64Array(24);
  for (let i = 0; i < 8; i++) { esquinas[i * 3] = i & 1 ? c[3] : c[0]; esquinas[i * 3 + 1] = i & 2 ? c[4] : c[1]; esquinas[i * 3 + 2] = i & 4 ? c[5] : c[2]; }
  const p = transformarPuntos(esquinas, o);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i * 3 + k]); max[k] = Math.max(max[k], p[i * 3 + k]); }
  const r = (v: number) => q(Math.max(-2000, Math.min(2000, v)), PASO.pos);
  return { bx0: r(min[0]), by0: r(min[1]), bz0: r(min[2]), bx1: r(max[0]), by1: r(max[1]), bz1: r(max[2]) };
}

export { sueloDe, sueloDeClave } from "../suelo-mundo.ts";
export type { Suelo } from "../suelo-mundo.ts";

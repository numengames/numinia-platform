// lucha/marca (EFX2) — where a blow's hit mark goes. Pure and presentation only. The server does not say WHERE on the creature a blow
// landed (it decides reach, not geometry), so the page puts the mark on the creature's box at the point nearest to whoever is looking
// (my own blow: where I stand; someone else's: the side facing me), at chest height. The view draws it a little in front of that
// point (`view.efectos.marcaGolpe`, docs/extender/efectos.md).
import type { Msg } from "../../packages/feature/src/index.ts";

/** How high on the creature the mark sits, as a share of its box's height (chest, not the feet). */
export const ALTURA_MARCA = 0.65;
const num = (n: unknown, otro = 0): number => (Number.isFinite(Number(n)) ? Number(n) : otro);
const entre = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** The point of a creature's box (its `bx0 by0 bz0 bx1 by1 bz1`) a blow from `desde` lands on: the box's nearest point sideways, at
 * chest height. Without a `desde` (the page does not know where it stands) it is the middle of the box at chest height. */
export function puntoDeGolpe(v: Msg, desde: { x: number; z: number } | null): { x: number; y: number; z: number } {
  const x0 = num(v.bx0, num(v.x)), x1 = num(v.bx1, x0), z0 = num(v.bz0, num(v.z)), z1 = num(v.bz1, z0);
  const y0 = num(v.by0, num(v.y)), y1 = num(v.by1, y0), y = y0 + (y1 - y0) * ALTURA_MARCA;
  if (!desde) return { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 };
  return { x: entre(desde.x, x0, x1), y, z: entre(desde.z, z0, z1) };
}
/** The strength of a blow's mark: a plain blow is normal; an ability and a critical are strong (longer mark, a small shake of my view). */
export const fuerzaDeGolpe = (habilidad: boolean, critico = false): "normal" | "fuerte" => (habilidad || critico ? "fuerte" : "normal");

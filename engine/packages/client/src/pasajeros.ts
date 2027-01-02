// client: a person riding a platform is drawn on it. Others are drawn in the past, a platform where the server last said it is: a rider's
// sample is therefore kept relative to its deck and put back on the deck as it is now. Only what is drawn: no simulation, no wire format.
import { FX_ONE } from "../../core/src/index.ts";
import type { SimState } from "../../sim/src/index.ts";

/** Where the rider stands, measured from the deck's corner (x0, top, z0), Q16.16. */
export type Cubierta = { clave: string; x: number; y: number; z: number };
/** The snapshot rounds positions: feet this close to a deck's top are on it. */
const HOLGURA = FX_ONE / 16;

/** The deck under a body at (x, y, z), read from the platforms `s` holds now (they arrive before the snapshot of their tick). */
export function cubiertaDe(s: SimState, x: number, y: number, z: number): Cubierta | undefined {
  const b = s.solids;
  for (const { clave, offset: a } of s.plataformas ?? []) {
    if (Math.abs(y - b[a + 4]) <= HOLGURA && x >= b[a] && x <= b[a + 3] && z >= b[a + 2] && z <= b[a + 5]) return { clave, x: x - b[a], y: y - b[a + 4], z: z - b[a + 2] };
  }
  return undefined;
}

/** A sample where its deck is now; itself when it rode nothing or the deck is gone. */
export function enCubierta<T extends { x: number; y: number; z: number; cubierta?: Cubierta }>(s: SimState, m: T): { x: number; y: number; z: number } {
  const c = m.cubierta, a = c && s.plataformas?.find((p) => p.clave === c.clave)?.offset;
  return c && a !== undefined ? { x: s.solids[a] + c.x, y: s.solids[a + 4] + c.y, z: s.solids[a + 2] + c.z } : m;
}

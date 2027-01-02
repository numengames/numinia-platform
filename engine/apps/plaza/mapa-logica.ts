// Pure arithmetic of the big map: what the screen shows, whether the painted window still serves, what is under a point.
import { proyectar } from "../../packages/client/src/mapa.ts";
import type { Vista, Marcador } from "../../packages/client/src/mapa.ts";

export type Rect = { x0: number; z0: number; x1: number; z1: number };

/** The world rectangle a north-up view shows. */
export function ventanaVisible(v: Vista): Rect {
  return { x0: v.cx - v.ancho / 2 / v.escala, z0: v.cz - v.alto / 2 / v.escala, x1: v.cx + v.ancho / 2 / v.escala, z1: v.cz + v.alto / 2 / v.escala };
}

/** The painted window covers the view and is not much smaller/bigger than the screen needs. */
export function capaCubre(capa: Rect & { escala: number }, v: Vista): boolean {
  const { x0, z0, x1, z1 } = ventanaVisible(v), r = capa.escala / v.escala;
  return x0 >= capa.x0 && x1 <= capa.x1 && z0 >= capa.z0 && z1 <= capa.z1 && r > 0.6 && r < 1.7;
}

/** The nearest marker that `sirve`s within `radio` pixels of a point of the view (the first one on a tie); null = none. */
export function marcadorBajo(ms: readonly Marcador[], v: Vista, p: { px: number; py: number }, radio: number, sirve: (m: Marcador) => boolean): Marcador | null {
  let mejor: Marcador | null = null, d2 = radio * radio;
  for (const m of ms) {
    if (!sirve(m)) continue;
    const q = proyectar(v, m.x, m.z), d = (q.px - p.px) ** 2 + (q.py - p.py) ** 2;
    if (d < d2) { d2 = d; mejor = m; }
  }
  return mejor;
}

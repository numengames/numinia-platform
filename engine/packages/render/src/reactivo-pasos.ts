import { ANIMAR_MITAD_DESDE_M } from "./avatares-politica.ts";
import type { Nivel } from "./calidad.ts";

// Share the existing ring budget and the full-rate avatar animation radius.
export const TOPE_ONDAS: Record<Nivel, number> = { A: 10, B: 6, C: 6, D: 0 };
export const PASO_ONDA_M = 0.8, SALTO_M = 3;
export type Feet = { x: number; z: number; y?: number };
export type Neighbor = Feet & { id: number; sinDatos?: boolean };
type Anchor = { id: number; x: number; z: number };

/** Only called on placement changes. Keep two small reusable sets of anchors, never the AOI history. */
export function crearPasosCercanos() {
  const nearest: Neighbor[] = [], distances: number[] = [];
  let previous: Anchor[] = [], next: Anchor[] = [], count = 0;
  const steps: Feet[] = [];
  return {
    steps,
    clear() { count = steps.length = 0; },
    sample(me: Feet, list: readonly Neighbor[], tier: Nivel, probe?: (x: number, z: number) => boolean): boolean {
      const cap = TOPE_ONDAS[tier] - 1; // leave room for the observer's own step
      nearest.length = steps.length = 0;
      if (cap <= 0) { count = 0; return false; }
      for (const p of list) {
        if (p.sinDatos) continue;
        const d = (p.x - me.x) ** 2 + (p.z - me.z) ** 2 + ((p.y ?? 0) - (me.y ?? 0)) ** 2;
        if (!(d <= ANIMAR_MITAD_DESDE_M ** 2)) continue;
        let i = nearest.length;
        while (i && (distances[i - 1] > d || (distances[i - 1] === d && nearest[i - 1].id > p.id))) {
          if (i < cap) { nearest[i] = nearest[i - 1]; distances[i] = distances[i - 1]; }
          i--;
        }
        if (i < cap) { nearest[i] = p; distances[i] = d; }
      }
      let surface = false;
      for (let i = 0; i < nearest.length; i++) {
        const p = nearest[i];
        let j = 0;
        while (j < count && previous[j].id !== p.id) j++;
        const a = next[i] ??= { id: p.id, x: 0, z: 0 };
        a.id = p.id;
        if (j < count) {
          const old = previous[j], d = (p.x - old.x) ** 2 + (p.z - old.z) ** 2;
          if (d < PASO_ONDA_M ** 2) { a.x = old.x; a.z = old.z; continue; }
          if (d < SALTO_M ** 2) steps.push(p);
        }
        a.x = p.x; a.z = p.z;
        if (probe && !surface) surface = probe(p.x, p.z);
      }
      count = nearest.length; nearest.length = 0;
      const swap = previous; previous = next; next = swap;
      return surface;
    },
  };
}

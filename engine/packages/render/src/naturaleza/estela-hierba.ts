// the grass wake (mov114): where the local player has just walked the grass stays down and springs back. It only feeds the
// mover slots the grass shader already has (hierba.ts: 4), so it costs no draw call, triangle or shader work.
import type { Nivel } from "../calidad.ts";
import type { Mover } from "./hierba.ts";

/** Footprints kept behind the player on each tier (the player takes one of the 4 slots); 0 = no wake. */
export const HUELLAS_HIERBA: Record<Nivel, number> = { A: 3, B: 2, C: 2, D: 0 };
/** Metres between footprints, seconds to spring back, push radius (m) when fresh. */
export const PASO_HUELLA_M = 0.6, VIDA_HUELLA_S = 1.4, RADIO_HUELLA_M = 0.7;
type Huella = { x: number; y: number; z: number; r: number; edad: number };

export function crearEstelaHierba() {
  const huellas: Huella[] = [], empujan: Mover[] = [];
  let ax = NaN, ay = 0, az = 0;
  function reset(): void { ax = NaN; huellas.length = empujan.length = 0; }
  return {
    reset,
    /** The movers of this frame: the player first, then the footprints. `dt` 0 («reduce motion») = no wake. */
    movers(yo: Mover | null, dt: number, nivel: Nivel): readonly Mover[] {
      const max = dt > 0 ? HUELLAS_HIERBA[nivel] : 0;
      if (!yo || !max) {
        reset();
        if (yo) empujan.push(yo);
        return empujan;
      }
      if (!huellas.length && empujan[0] === yo && yo.x === ax && yo.z === az) return empujan;
      empujan.length = 0;
      while (huellas.length > max) huellas.shift();
      for (let i = huellas.length - 1; i >= 0; i--) {
        const h = huellas[i];
        h.edad += dt; h.r = RADIO_HUELLA_M * (1 - h.edad / VIDA_HUELLA_S);
        if (h.edad >= VIDA_HUELLA_S) huellas.splice(i, 1);
      }
      empujan.push(yo);
      const dx = yo.x - ax, dz = yo.z - az, d2 = dx * dx + dz * dz;
      if (!(d2 < 9)) { huellas.length = 0; ax = yo.x; ay = yo.y; az = yo.z; } // first frame or teleport
      else if (d2 >= PASO_HUELLA_M * PASO_HUELLA_M) {
        const h = huellas.length >= max ? huellas.shift()! : ({} as Huella);
        h.x = ax; h.y = ay; h.z = az; h.r = RADIO_HUELLA_M; h.edad = 0;
        huellas.push(h);
        ax = yo.x; ay = yo.y; az = yo.z;
      }
      for (const h of huellas) empujan.push(h);
      return empujan;
    },
    /** A footprint is still springing back. */
    ocupado: (): boolean => huellas.length > 0,
  };
}

// MIS-046: getting over an edge, and down from it: how low the hips stay, how far the chest leans and what still holds. Pure numbers (no
// three.js); postura-apoyos.ts puts them on the bones. Read from the place of the body alone, never from a clock: up and down are the same
// movement both ways, and a page that joins half way draws the same.
const suave = (t: number): number => { const k = t < 0 ? 0 : t > 1 ? 1 : t; return k * k * (3 - 2 * k); };

/** From this far under the edge (m, a 0.9 m hip) the chest starts to lean over it. */
export const ASOMA_M = 0.9;
/** The most the chest leans over the edge (rad). */
export const INCLINA_RAD = 1;
/** Past the edge by this much (m) the hands let go: less than where the simulation leaves a body that stops on top (its radius + 0.1). */
export const SUELTA_M = 0.3;
/** Past the edge by this much (m) it would stand on its own. */
const DE_PIE_M = 0.9;
/** Share of the arm that the push uses: the elbows are never locked. */
const EMPUJE = 0.85;

/** Sizes of the body (m): heights over its feet, standing. */
export type Talla = { hombro: number; cadera: number; brazo: number; /** the ankle bone over the sole */ pie: number };
export type Remate = { /** how far under their standing height the hips go (m) */ baja: number; /** forward lean of the trunk (rad) */ inclina: number; /** 0..1: how much each foot (left, right) is still on the face */ pies: [number, number] };

/** `falta` = metres from the feet up to the edge; `dentro` = how far the body's centre is past the plane of the face (negative = still
 * outside), `cara` = that distance while it climbs. */
export function rematar(falta: number, dentro: number, cara: number, t: Talla): Remate {
  const k = t.cadera / 0.9, sube = suave(1 - falta / (ASOMA_M * k)), pasa = 1 - suave((dentro + 0.05) / (DE_PIE_M + 0.05));
  const inclina = INCLINA_RAD * sube * pasa;
  // as low as it takes for the hands to push on the edge with the elbows a little bent
  const hombro = t.cadera + (t.hombro - t.cadera) * Math.cos(inclina);
  const baja = Math.min(0.8 * t.cadera, Math.max(0, hombro - Math.max(0, falta) - EMPUJE * t.brazo)) * pasa;
  const pie = (desde: number) => 1 - suave((dentro + cara - desde) / 0.3); // one foot after the other comes up from the face onto the top
  return { baja, inclina, pies: [pie(0), pie(0.15)] };
}

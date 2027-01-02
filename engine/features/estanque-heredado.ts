// estanque-heredado: where the nature's pond was, so a water element can take its place (features/elementos).
import { estanqueDe, NIVEL_AGUA } from "../packages/relieve/src/relieve.ts";
import { alturaBase } from "../packages/relieve/src/espacio-base.ts";

/** B9 (D-086): where and how big the nature's pond was for this world (its seed and size), so a migrated world can put a water element (`elementos` → `aguaHeredada`)
 * at the same place: centre (x, z), water level `y` (NIVEL_AGUA) and `ancho` = `largo` = 2·radius. null = the world has no pond (`estanque` false or no data). Pure. */
export function estanqueHeredado(datos: { semilla?: unknown; tamano?: unknown; estanque?: unknown; base?: unknown } | null | undefined): { x: number; z: number; y: number; ancho: number; largo: number } | null {
  if (!datos || datos.estanque !== true || typeof datos.semilla !== "number" || typeof datos.tamano !== "number") return null;
  const e = estanqueDe(datos.semilla, datos.tamano), d = 2 * e.radio;
  // on the espacio base there is no basin: the water surface sits a hand above the base's relief at the pond's centre (D-086)
  const y = typeof datos.base === "number" && datos.base >= 0 ? alturaBase(datos.base, e.x, e.z) + 0.2 : NIVEL_AGUA;
  return { x: e.x, z: e.z, y, ancho: d, largo: d };
}

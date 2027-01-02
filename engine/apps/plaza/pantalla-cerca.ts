// pantalla-cerca: which video screen of the world is near enough to take your shared screen (no DOM; pantalla-logica.ts re-exports it).
export type Punto = { x: number; y?: number; z: number };
export type Pantalla = { key: string; x: number; y: number; z: number };

/** Farther than this, a screen is not «near»: your share goes to a floating window instead. */
export const PANTALLA_CERCA_M = 30;

/** The nearest screen to `yo` within `max` metres (horizontal distance, like the voice bubble), or null. Ties keep the first. */
export function pantallaMasCercana(yo: Punto, pantallas: readonly Pantalla[], max = PANTALLA_CERCA_M): Pantalla | null {
  let mejor: Pantalla | null = null, mejorD = Infinity;
  for (const p of pantallas) {
    const d = Math.hypot(p.x - yo.x, p.z - yo.z);
    if (d <= max && d < mejorD) { mejor = p; mejorD = d; }
  }
  return mejor;
}

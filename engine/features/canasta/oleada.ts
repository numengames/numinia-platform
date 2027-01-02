// canasta — pure wave rules (server and tests use these). No Math.random, no Date: everything is
// deterministic given the tick, the thrower and the shot number. The server decides where the ball
// lands; this module scores once the trajectory is resolved.
import { LIMPIA, REBOTE, ZONA_FUERZA, desvioFuerza } from "./feature.ts";

/** Server tick rate (Hz). */
export const HZ = 20;

/** Hoop geometry in metres (a real basketball rim: 45.7 cm = 18 in diameter). */
export const ARO = { R: 0.21, y: 2.2, zDesdeTablero: 0.27 } as const;
/** Backboard geometry (a standard backboard is 1.8 m × 1.05 m; we use 1.1 m × 0.77 m). */
export const TABLERO = { ancho: 1.1, alto: 0.77, yBase: 1.95 } as const;
/** Ball radius (a size 7 ball is ~12 cm radius; arcade balls are smaller, ~9 cm). */
export const BOLA_R = 0.09;

/** The hand tremor's radius (m) on a throw inside the strength window: aiming at the centre with a
 * straight throw has a small chance of missing the hoop entirely. */
export const TEMBLOR = 0.08;
/** Per unit of strength BEYOND the window: how far a throw drops under FUERZA_IDEAL, and climbs over it (m). */
export const CAIDA = 1.0, SUBIDA = 0.5;
/** Extra scatter per unit of strength beyond the window (m). */
export const ABRE = 0.6;

/** Two numbers in [0, 1) from integers, no state (a 32-bit integer hash; the same inputs always give the same pair).
 * Used for the hand tremor — the same throw on the same tick lands on the same spot. */
export function azarDe(...n: number[]): [number, number] {
  let h = 0x9e3779b9;
  for (const v of n) { h = Math.imul(h ^ (v | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  const a = (h >>> 0) / 4294967296;
  let g = Math.imul(h ^ 0x27d4eb2f, 0x165667b1); g ^= g >>> 15; g = Math.imul(g, 0x85ebca6b); g ^= g >>> 13;
  return [a, (g >>> 0) / 4294967296];
}

/** Where a ball aimed at the hoop with strength `fuerza` and lateral `giro` lands (deviation from
 * the centre, in metres); `u` = the tremor's two numbers (azarDe); `zona` = the half-width of the
 * straight window. INSIDE the window: no drop and no extra scatter, only the tremor. Outside, only
 * the part beyond it counts (`e`): it drops (under) or climbs (over) and scatters more. Pure. */
export function aterrizaje(fuerza: number, giro: number, u: [number, number], zona: number = ZONA_FUERZA.raton): { dx: number; dy: number } {
  const d = desvioFuerza(fuerza), e = Math.max(0, Math.round((Math.abs(d) - zona) * 1e6) / 1e6);
  const vertical = e === 0 ? 0 : d < 0 ? -e * CAIDA : e * SUBIDA;
  const abre = TEMBLOR + e * ABRE;
  const ang = u[0] * Math.PI * 2, mag = abre * Math.sqrt(u[1]); // uniform over the disc
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  // giro is multiplied by the hoop width to become a lateral deviation
  const lateral = giro * ARO.R * 2 + Math.cos(ang) * mag;
  return { dx: r3(lateral), dy: r3(vertical + Math.sin(ang) * mag) };
}

/** Check if a ball with the given deviation (dx, dy) from the hoop centre enters the hoop.
 * Returns whether it enters and whether it touched something first. */
export function entra(dx: number, dy: number): { canasta: boolean; limpia: boolean; tocaAro: boolean; tocaTablero: boolean } {
  const r = Math.hypot(dx, dy);
  const margen = ARO.R - BOLA_R * 0.9; // ball must fit through with some margin
  
  // Check backboard hit: if dx is high enough and dy puts it in the backboard zone
  const tocaTablero = Math.abs(dx) > margen * 0.6 && dy > -0.1 && dy < TABLERO.alto * 0.5;
  
  // Check rim hit: ball is near the edge of the hoop
  const tocaAro = r > margen * 0.7 && r <= margen * 1.3;
  
  // Ball enters if it's within the hoop radius (with some tolerance for rim bounces)
  const canasta = r <= margen * 1.15;
  
  // Clean shot: entered without touching anything
  const limpia = canasta && !tocaAro && !tocaTablero;
  
  return { canasta, limpia, tocaAro, tocaTablero };
}

/** Score a shot: 3 for clean, 2 for rim/backboard, 0 for miss. */
export function puntuar(canasta: boolean, limpia: boolean): number {
  if (!canasta) return 0;
  return limpia ? LIMPIA : REBOTE;
}

/** What a person reads when the ball lands. */
export function textoDe(canasta: boolean, limpia: boolean, puntos: number, oleada: number): string {
  if (!canasta) return "Fuera";
  if (limpia) return `¡Limpia! +${puntos} · ${oleada}`;
  return `Rebote +${puntos} · ${oleada}`;
}

/** A hoop without its own rumbo faces the plaza's centre (the origin). Degrees. */
export const rumboHaciaElCentro = (x: number, z: number): number =>
  Math.hypot(x, z) < 1 ? 0 : Math.round((Math.atan2(-x, -z) * 180) / Math.PI * 10) / 10;

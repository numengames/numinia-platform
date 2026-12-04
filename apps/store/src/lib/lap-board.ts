/**
 * The LAP's game board («Las Puertas de Numinia», 2026-12-03) — its pure
 * part: where each threshold sits on the round table.
 */

/** A point on the board, in percent of its side (0–100, centre at 50). */
export interface BoardSpot {
  readonly x: number;
  readonly y: number;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** Spot `index` of `count` evenly spaced on a ring of `radius` % around the centre. */
export function ringSpot(index: number, count: number, radius: number, startDeg = -45): BoardSpot {
  const angle = ((startDeg + (360 / count) * index) * Math.PI) / 180;
  return { x: round(50 + radius * Math.cos(angle)), y: round(50 + radius * Math.sin(angle)) };
}

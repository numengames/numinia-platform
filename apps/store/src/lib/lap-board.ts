/**
 * The LAP's game board («Las Puertas de Numinia», 2026-12-03) — its pure
 * parts. Where each threshold sits on the round table, and how the season
 * ruler splits its length: each adventure's stretch is as long as the
 * minutes it takes, so the ruler reads as time to play, not as a count.
 */

import type { Adventure } from '@numinia/domain';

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

/** One adventure's stretch of the season ruler, in percent of the season's minutes. */
export interface RulerStop {
  readonly id: string;
  readonly order: number;
  readonly minutes: number;
  readonly start: number;
  readonly width: number;
}

type Timed = Pick<Adventure, 'id' | 'order' | 'durationMinutes'>;

/** Every adventure's stretch, in play order; a season without minutes draws nothing. */
export function rulerStops(adventures: readonly Timed[]): readonly RulerStop[] {
  const sorted = [...adventures].sort((a, b) => a.order - b.order);
  const total = sorted.reduce((sum, adventure) => sum + adventure.durationMinutes, 0);
  if (total === 0) return [];
  let elapsed = 0;
  return sorted.map((adventure) => {
    const start = (elapsed / total) * 100;
    elapsed += adventure.durationMinutes;
    return {
      id: adventure.id,
      order: adventure.order,
      minutes: adventure.durationMinutes,
      start: round(start),
      width: round((adventure.durationMinutes / total) * 100),
    };
  });
}

/** How far the crossed doors reach along the ruler, in percent (the «done» stretches). */
export function rulerDone(
  stops: readonly RulerStop[],
  states: Readonly<Record<string, string>>,
): number {
  const done = stops.reduce((sum, stop) => sum + (states[stop.id] === 'done' ? stop.width : 0), 0);
  return Math.min(100, round(done));
}

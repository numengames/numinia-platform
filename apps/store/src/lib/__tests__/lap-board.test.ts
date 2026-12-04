import { describe, expect, it } from 'vitest';
import { SEASON_ONE, seasonMinutes } from '@numinia/domain';
import { ringSpot, rulerDone, rulerStops } from '../lap-board';

describe('ringSpot', () => {
  it('spaces the spots evenly on the ring, the first one at -45°', () => {
    expect(ringSpot(0, 4, 44)).toEqual({ x: 81.11, y: 18.89 });
    expect(ringSpot(1, 4, 44)).toEqual({ x: 81.11, y: 81.11 });
    expect(ringSpot(2, 4, 44)).toEqual({ x: 18.89, y: 81.11 });
    expect(ringSpot(3, 4, 44)).toEqual({ x: 18.89, y: 18.89 });
  });

  it('takes another starting angle', () => {
    expect(ringSpot(0, 4, 10, 0)).toEqual({ x: 60, y: 50 });
  });
});

describe('rulerStops', () => {
  const adventures = [
    { id: 'b', order: 2, durationMinutes: 30 },
    { id: 'a', order: 1, durationMinutes: 10 },
    { id: 'c', order: 3, durationMinutes: 60 },
  ];

  it('orders by play order and makes each stretch as long as its minutes', () => {
    expect(rulerStops(adventures)).toEqual([
      { id: 'a', order: 1, minutes: 10, start: 0, width: 10 },
      { id: 'b', order: 2, minutes: 30, start: 10, width: 30 },
      { id: 'c', order: 3, minutes: 60, start: 40, width: 60 },
    ]);
  });

  it('draws nothing for a season without minutes', () => {
    expect(rulerStops([{ id: 'a', order: 1, durationMinutes: 0 }])).toEqual([]);
    expect(rulerStops([])).toEqual([]);
  });

  it('covers the whole of Season I, eight stops ending at 100 %', () => {
    const stops = rulerStops(SEASON_ONE.adventures);
    expect(stops).toHaveLength(8);
    expect(stops.reduce((sum, stop) => sum + stop.minutes, 0)).toBe(seasonMinutes(SEASON_ONE));
    const last = stops[stops.length - 1];
    expect(last && Math.round(last.start + last.width)).toBe(100);
  });
});

describe('rulerDone', () => {
  const stops = rulerStops([
    { id: 'a', order: 1, durationMinutes: 10 },
    { id: 'b', order: 2, durationMinutes: 30 },
    { id: 'c', order: 3, durationMinutes: 60 },
  ]);

  it('adds the stretches of the crossed doors only', () => {
    expect(rulerDone(stops, { a: 'done', b: 'done', c: 'current' })).toBe(40);
    expect(rulerDone(stops, { a: 'done', b: 'fog', c: 'locked' })).toBe(10);
  });

  it('is nothing for a newcomer and never past the end', () => {
    expect(rulerDone(stops, {})).toBe(0);
    expect(rulerDone(stops, { a: 'done', b: 'done', c: 'done' })).toBe(100);
  });
});

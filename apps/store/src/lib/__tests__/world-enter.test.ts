import { describe, expect, it } from 'vitest';
import {
  clipCircle,
  coverRadius,
  entryStep,
  IDLE,
  slowDue,
  SLOW_MS,
  startCircle,
  type Entry,
  type EntryEvent,
} from '../world-enter';

describe('startCircle', () => {
  it('is the round element: its centre and half its shorter side', () => {
    expect(startCircle({ left: 100, top: 40, width: 200, height: 200 })).toEqual({
      x: 200,
      y: 140,
      r: 100,
    });
    expect(startCircle({ left: 0, top: 0, width: 120, height: 100 }).r).toBe(50);
  });
});

describe('coverRadius', () => {
  it('reaches the farthest corner of the viewport', () => {
    const from = { x: 100, y: 100, r: 50 };
    expect(coverRadius(from, 1000, 800)).toBe(Math.ceil(Math.hypot(900, 700)));
  });
  it('reads the other side when the circle sits right and low', () => {
    const from = { x: 900, y: 700, r: 50 };
    expect(coverRadius(from, 1000, 800)).toBe(Math.ceil(Math.hypot(900, 700)));
  });
});

describe('clipCircle', () => {
  it('writes a clip-path circle at the start centre', () => {
    expect(clipCircle({ x: 10, y: 20, r: 5 }, 300)).toBe('circle(300px at 10px 20px)');
  });
});

const run = (events: readonly EntryEvent[], from: Entry = IDLE) => {
  let entry = from;
  const steps = events.map((event) => {
    const step = entryStep(entry, event);
    entry = step.entry;
    return step;
  });
  return { entry, steps, last: steps[steps.length - 1] };
};

describe('entryStep', () => {
  it('a tap starts an entry; other events do nothing while idle', () => {
    expect(run([{ kind: 'tap' }]).entry).toEqual({
      phase: 'opening',
      grown: false,
      address: undefined,
    });
    for (const kind of ['grown', 'cancel'] as const) {
      expect(run([{ kind }]).last?.entry).toBe(IDLE);
    }
    expect(run([{ kind: 'pass', address: 'https://w.example/' }]).last?.entry).toBe(IDLE);
  });

  it('goes when the disc has grown and the pass has come, in either order', () => {
    const a = run([
      { kind: 'tap' },
      { kind: 'grown' },
      { kind: 'pass', address: 'https://w.example/#p' },
    ]);
    expect(a.last?.go).toBe('https://w.example/#p');
    expect(a.entry.phase).toBe('leaving');
    const b = run([
      { kind: 'tap' },
      { kind: 'pass', address: 'https://w.example/#p' },
      { kind: 'grown' },
    ]);
    expect(b.steps[1]?.go).toBeUndefined();
    expect(b.last?.go).toBe('https://w.example/#p');
  });

  it('waits for the other half', () => {
    expect(run([{ kind: 'tap' }, { kind: 'grown' }]).last?.go).toBeUndefined();
    expect(run([{ kind: 'tap' }, { kind: 'grown' }]).entry.phase).toBe('opening');
  });

  it('a pass that is not there fails once the disc has grown', () => {
    const done = run([{ kind: 'tap' }, { kind: 'pass', address: null }, { kind: 'grown' }]);
    expect(done.last).toEqual({ entry: IDLE, failed: true });
  });

  it('a second tap or a cancel restores the page', () => {
    for (const kind of ['tap', 'cancel'] as const) {
      const done = run([{ kind: 'tap' }, { kind }]);
      expect(done.last).toEqual({ entry: IDLE, restore: true });
    }
  });

  it('nothing cancels once the tab is leaving', () => {
    const leaving = run([
      { kind: 'tap' },
      { kind: 'grown' },
      { kind: 'pass', address: 'https://w.example/' },
    ]).entry;
    for (const kind of ['tap', 'cancel', 'grown'] as const) {
      expect(entryStep(leaving, { kind })).toEqual({ entry: leaving });
    }
  });
});

describe('slowDue', () => {
  it('waits 8 s and speaks only while the entry can still be cancelled', () => {
    expect(SLOW_MS).toBe(8000);
    const opening = entryStep(IDLE, { kind: 'tap' }).entry;
    expect(slowDue(opening)).toBe(true);
    expect(slowDue(IDLE)).toBe(false);
    const leaving = entryStep(entryStep(opening, { kind: 'grown' }).entry, {
      kind: 'pass',
      address: '/w',
    }).entry;
    expect(leaving.phase).toBe('leaving');
    expect(slowDue(leaving)).toBe(false);
  });
});

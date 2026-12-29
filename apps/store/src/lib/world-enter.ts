/**
 * The sphere that opens into a world (2026-12-04): the pure part. A tap on a
 * world page's sphere grows a disc from the sphere's own circle until it
 * covers the viewport, while the pass is fetched in parallel; the tab goes
 * to the world when both are done. The island that draws it is
 * components/mundos/world-enter-island.ts; this file holds the geometry and
 * the small state machine, so both are tested without a browser.
 */

/** A circle on the viewport, in CSS pixels: its centre and radius. */
export interface Circle {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** The part of a DOMRect the geometry reads. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The circle a round element draws: the one the overlay starts from. */
export function startCircle(box: Box): Circle {
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    r: Math.min(box.width, box.height) / 2,
  };
}

/** The radius that, from `from`'s centre, reaches the viewport's farthest corner. */
export function coverRadius(from: Circle, width: number, height: number): number {
  const dx = Math.max(from.x, width - from.x);
  const dy = Math.max(from.y, height - from.y);
  return Math.ceil(Math.hypot(dx, dy));
}

/** A `clip-path` circle at the given radius around the start circle's centre. */
export function clipCircle(from: Circle, radius: number): string {
  return `circle(${radius}px at ${from.x}px ${from.y}px)`;
}

/**
 * Where an entry stands. `idle`: nothing started. `opening`: the disc grows
 * (or has grown) and the pass is being fetched. `leaving`: both are done and
 * the tab has been sent; nothing cancels from here.
 */
export interface Entry {
  readonly phase: 'idle' | 'opening' | 'leaving';
  /** The disc has covered the viewport (at once under reduced motion). */
  readonly grown: boolean;
  /** `undefined` while the pass is pending, `null` when there is none. */
  readonly address: string | null | undefined;
}

export type EntryEvent =
  | { readonly kind: 'tap' }
  | { readonly kind: 'grown' }
  | { readonly kind: 'pass'; readonly address: string | null }
  | { readonly kind: 'cancel' };

/** What the island must do after an event. */
export interface EntryStep {
  readonly entry: Entry;
  /** Send the tab here now. */
  readonly go?: string;
  /** Take the overlay away and say the world did not open. */
  readonly failed?: true;
  /** Take the overlay away: nothing else to say. */
  readonly restore?: true;
}

export const IDLE: Entry = { phase: 'idle', grown: false, address: undefined };

function settle(entry: Entry): EntryStep {
  if (entry.phase !== 'opening' || !entry.grown || entry.address === undefined) return { entry };
  if (entry.address === null) return { entry: IDLE, failed: true };
  return { entry: { ...entry, phase: 'leaving' }, go: entry.address };
}

/**
 * One event in, the next entry and what to do out. A tap starts an entry; a
 * second tap before the tab leaves is a cancel, as is Esc. Events that reach
 * an idle or a leaving entry change nothing (a late answer of a cancelled run).
 */
export function entryStep(entry: Entry, event: EntryEvent): EntryStep {
  if (entry.phase === 'idle') {
    return event.kind === 'tap'
      ? { entry: { phase: 'opening', grown: false, address: undefined } }
      : { entry };
  }
  if (entry.phase === 'leaving') return { entry };
  switch (event.kind) {
    case 'tap':
    case 'cancel':
      return { entry: IDLE, restore: true };
    case 'grown':
      return settle({ ...entry, grown: true });
    case 'pass':
      return settle({ ...entry, address: event.address });
  }
}

/** How long the entry may run before the loading screen says it is slow and how to go back (catalogue: 8 s). */
export const SLOW_MS = 8000;

/**
 * Whether the «it is slow» note may be shown: only while the entry can still be cancelled. Once the tab
 * has been sent (`leaving`) the page that loads is the world's, and a tap here no longer goes back.
 */
export function slowDue(entry: Entry): boolean {
  return entry.phase === 'opening';
}

/**
 * An adventure of the season seen as a world (the Oracle, 2026-12-04: «cuando
 * clicas en cada una de esas aventuras en realidad es como un mundo»): its own
 * page at /lap/seasons/<id>/, reached from the season's map of doors. This
 * says where each door's page is, which doors stand on either side of it, and
 * which door «Jugar» leads to. No IO.
 */

import type { Adventure, Season } from '@numinia/domain';
import type { DoorState } from './season-progress';

/** The season's doors in the order they are crossed. */
export function doorsInOrder(season: Season): readonly Adventure[] {
  return [...season.adventures].sort((a, b) => a.order - b.order);
}

/** The path of a door's page, without the locale prefix. */
export function adventurePath(id: string): string {
  return `/lap/seasons/${id}/`;
}

export interface AdventurePlace {
  readonly door: Adventure;
  /** 0-based position in the season. */
  readonly index: number;
  readonly previous: Adventure | null;
  readonly next: Adventure | null;
}

/** A door and its neighbours, or null when the season has no door with that id. */
export function adventurePlace(season: Season, id: string): AdventurePlace | null {
  const doors = doorsInOrder(season);
  const index = doors.findIndex((door) => door.id === id);
  if (index === -1) return null;
  return {
    door: doors[index] as Adventure,
    index,
    previous: doors[index - 1] ?? null,
    next: doors[index + 1] ?? null,
  };
}

/**
 * The door «Jugar» opens: the first one still to cross that is open and whose
 * world answers, or — all crossed, or none playable — the first door of the
 * season.
 */
export function playDoor(
  doors: readonly Adventure[],
  states: readonly DoorState[],
): Adventure | null {
  const open = doors.find((door, index) => states[index] === 'current' && !isPreparing(door));
  return open ?? doors[0] ?? null;
}

/** A door as the page draws it: the progress states, plus a world that does not answer yet. */
export type DoorView = DoorState | 'preparing';

/** A door whose world does not answer yet: the page says so instead of offering «Entrar». */
export function isPreparing(door: Adventure): boolean {
  return door.inPreparation === true;
}

/** What the page draws for a door: an open door (to cross, or crossed) whose world does not answer is «preparing»; a closed one stays as it is. */
export function viewOfDoor(door: Adventure, state: DoorState): DoorView {
  return isPreparing(door) && (state === 'current' || state === 'done') ? 'preparing' : state;
}

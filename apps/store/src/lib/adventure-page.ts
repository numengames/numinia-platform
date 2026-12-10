/**
 * An adventure of the season seen as a world (the Oracle, 2026-12-04: «cuando
 * clicas en cada una de esas aventuras en realidad es como un mundo»): its own
 * page at /lap/seasons/<id>/, reached from the season's map of doors. This
 * says where each door's page is, which doors stand on either side of it, and
 * which door «Jugar» leads to. No IO.
 */

import { SEASONS, type Adventure, type Season } from '@numinia/domain';
import type { DoorState } from './season-progress';

/** The season's doors in the order they are crossed. */
export function doorsInOrder(season: Season): readonly Adventure[] {
  return [...season.adventures].sort((a, b) => a.order - b.order);
}

/** The path of a door's page, without the locale prefix. */
export function adventurePath(id: string): string {
  return `/lap/seasons/${id}/`;
}

/** The path of a world's page, without the locale prefix. */
export function worldPath(worldId: string): string {
  return `/mundos/${worldId}/`;
}

/**
 * Where a door's card on the season map leads: its world's page when the city has one for it,
 * otherwise the door's own page (which stays reachable either way).
 */
export function doorPath(door: Adventure): string {
  return door.worldId === undefined ? adventurePath(door.id) : worldPath(door.worldId);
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

/** A door as the page draws it: the progress states, plus a world nobody can enter yet. */
export type DoorView = DoorState | 'preparing';

/**
 * A door nobody can enter yet: its world does not answer at its address
 * (`inPreparation`, checked by hand), or it is public and has no address at
 * all. The page says so («In preparation») instead of showing a button that
 * leads nowhere. The pass's door has no address in the page by design (the API
 * hands it to pass holders), so having none does not make it «preparing».
 */
export function isPreparing(door: Adventure): boolean {
  return door.inPreparation === true || (door.worldUrl === null && !door.requiresPass);
}

/** What the page draws for a door: an open door (to cross, or crossed) that is in preparation stays «preparing»; a closed one stays as it is. */
export function viewOfDoor(door: Adventure, state: DoorState): DoorView {
  return isPreparing(door) && (state === 'current' || state === 'done') ? 'preparing' : state;
}

/** Every adventure of every season, for the static pages of each locale. */
export function allAdventureIds(): readonly string[] {
  return SEASONS.flatMap((season) => season.adventures.map((door) => door.id));
}

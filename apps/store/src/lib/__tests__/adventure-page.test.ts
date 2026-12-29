import { describe, expect, it } from 'vitest';
import { SEASON_ONE, SEASON_ZERO, type Adventure, type Season } from '@numinia/domain';
import {
  adventurePath,
  adventurePlace,
  allAdventureIds,
  doorPath,
  doorsInOrder,
  isPreparing,
  playDoor,
  viewOfDoor,
  worldPath,
} from '../adventure-page';

describe('adventure-page', () => {
  const doors = doorsInOrder(SEASON_ONE);

  it('puts the doors in the order they are crossed', () => {
    const shuffled: Season = { ...SEASON_ONE, adventures: [...SEASON_ONE.adventures].reverse() };
    expect(doorsInOrder(shuffled).map((door) => door.order)).toEqual(
      doors.map((door) => door.order),
    );
    expect(doors[0]?.order).toBe(1);
  });

  it('gives each door its own page under the video game', () => {
    expect(adventurePath('adv-001')).toBe('/lap/seasons/adv-001/');
  });

  it('sends every door to its own page, also the one whose world has a page', () => {
    expect(worldPath('threshold-of-thought')).toBe('/mundos/threshold-of-thought/');
    const thought = SEASON_ZERO.adventures.find((door) => door.id === 's0-thought');
    // Its world has a page, but a private one answers 404: the card never leads there.
    expect(thought && doorPath(thought)).toBe('/lap/seasons/s0-thought/');
    // The other three thresholds and Season I's doors have no world page yet.
    expect(doorPath(doorsInOrder(SEASON_ZERO)[1] as (typeof SEASON_ZERO.adventures)[0])).toBe(
      '/lap/seasons/s0-transformation/',
    );
    expect(doorPath(doors[0] as (typeof SEASON_ONE.adventures)[0])).toBe('/lap/seasons/adv-001/');
    // The old page of the door stays: its path is the same function as ever.
    expect(adventurePath('s0-thought')).toBe('/lap/seasons/s0-thought/');
  });

  it('places a door between its neighbours', () => {
    const first = adventurePlace(SEASON_ONE, 'adv-001');
    expect(first?.index).toBe(0);
    expect(first?.previous).toBeNull();
    expect(first?.next?.id).toBe('adv-002');
    const middle = adventurePlace(SEASON_ONE, 'adv-004');
    expect(middle?.previous?.id).toBe('adv-003');
    expect(middle?.next?.id).toBe('adv-005');
    const last = adventurePlace(SEASON_ONE, 'adv-008');
    expect(last?.next).toBeNull();
    expect(last?.door.requiresPass).toBe(true);
  });

  it('knows no door the season does not have', () => {
    expect(adventurePlace(SEASON_ONE, 'adv-999')).toBeNull();
  });

  it('plays the first open door still to cross', () => {
    expect(playDoor(doors, ['done', 'done', 'current', 'fog'])?.id).toBe('adv-003');
    expect(
      playDoor(
        doors,
        doors.map(() => 'current'),
      )?.id,
    ).toBe('adv-001');
  });

  it('falls back to the first door when none is open, and to nothing without doors', () => {
    expect(
      playDoor(
        doors,
        doors.map(() => 'done'),
      )?.id,
    ).toBe('adv-001');
    expect(playDoor([], [])).toBeNull();
  });

  it('skips a door whose world does not answer yet when choosing where to play', () => {
    // Door 1 crossed, door 2 open but in preparation: the next playable is door 3.
    expect(playDoor(doors, ['done', 'current', 'current', 'current'])?.id).toBe('adv-003');
  });

  it('calls «preparing» an open door whose world does not answer, and leaves the rest', () => {
    const [umbral, mirror, , , , , , veil] = doors;
    expect(viewOfDoor(umbral as Adventure, 'current')).toBe('current');
    expect(viewOfDoor(umbral as Adventure, 'done')).toBe('done');
    expect(viewOfDoor(mirror as Adventure, 'current')).toBe('preparing');
    expect(viewOfDoor(mirror as Adventure, 'done')).toBe('preparing');
    // A door in the fog or behind the pass says so, whatever its world does.
    expect(viewOfDoor(mirror as Adventure, 'fog')).toBe('fog');
    expect(viewOfDoor(veil as Adventure, 'locked')).toBe('locked');
  });
});

describe('adventure-page — Session Zero', () => {
  const rooms = doorsInOrder(SEASON_ZERO);

  it('has a page for every room of every season, with unique ids', () => {
    const ids = allAdventureIds();
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
    expect(ids).toContain('s0-valor');
  });

  it('knows its rooms’ neighbours inside their own season', () => {
    expect(adventurePlace(SEASON_ZERO, 's0-thought')?.previous).toBeNull();
    expect(adventurePlace(SEASON_ZERO, 's0-justice')?.next?.id).toBe('s0-valor');
    expect(adventurePlace(SEASON_ONE, 's0-thought')).toBeNull();
  });

  it('says «in preparation» for a public room with no address, and only for it', () => {
    const open = { ...rooms[0]!, worldUrl: 'https://example.org/room' };
    expect(isPreparing(rooms[0]!)).toBe(rooms[0]!.worldUrl === null);
    expect(viewOfDoor({ ...rooms[0]!, worldUrl: null }, 'current')).toBe('preparing');
    expect(viewOfDoor({ ...rooms[0]!, worldUrl: null }, 'done')).toBe('preparing');
    expect(viewOfDoor(open, 'current')).toBe('current');
    expect(viewOfDoor(open, 'done')).toBe('done');
    // The pass's door has no address in the page by design, but the API gives it to pass holders…
    const gated = SEASON_ONE.adventures.find((door) => door.requiresPass)!;
    expect(isPreparing({ ...gated, inPreparation: false })).toBe(false);
    expect(viewOfDoor({ ...gated, inPreparation: false }, 'locked')).toBe('locked');
    // …and while the address it hands out does not answer, it says «in preparation» once open.
    expect(isPreparing(gated)).toBe(true);
    expect(viewOfDoor(gated, 'current')).toBe('preparing');
  });
});

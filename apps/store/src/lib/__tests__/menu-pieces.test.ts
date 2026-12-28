import { describe, expect, it } from 'vitest';
import { HOME_ROOM_LINES, SWITCHED_LINES, homeRoomIds, isHomeRoom, linesOff } from '../menu-pieces';

describe('the lines of a community menu its settings switch', () => {
  it("turns a piece into its line: the worlds are the panel's «venues», the members its «gente»", () => {
    expect(linesOff(['venues', 'gente', 'members'])).toEqual(['worlds', 'members']);
    expect(linesOff(['software', 'plans'])).toEqual(['software', 'plans']);
    expect(linesOff(['pets', 'vehicles'])).toEqual(['pets', 'vehicles']);
  });

  it('leaves the menu whole for a piece with no line, and for none', () => {
    expect(linesOff(['roles', 'login', 'nothing'])).toEqual([]);
    expect(linesOff([])).toEqual([]);
  });

  it('never switches the cover, the encounters, the rules, the summary or the settings', () => {
    for (const fixed of ['cover', 'encounters', 'terms', 'summary', 'settings']) {
      expect(SWITCHED_LINES).not.toContain(fixed);
    }
    expect(SWITCHED_LINES).toHaveLength(11);
  });
});

describe('the rooms only a home has', () => {
  it('names six lines, never the archive, and every one is a switched line', () => {
    expect(HOME_ROOM_LINES).toEqual(['software', 'hardware', 'keys', 'plans', 'pets', 'vehicles']);
    expect(HOME_ROOM_LINES).not.toContain('archive');
    for (const line of HOME_ROOM_LINES) expect(SWITCHED_LINES).toContain(line);
    expect(isHomeRoom('pets')).toBe(true);
    expect(isHomeRoom('archive')).toBe(false);
  });

  it('takes them out of a community that is not a home, once, with whatever its settings turned off', () => {
    expect(linesOff([], false)).toEqual([...HOME_ROOM_LINES]);
    expect(linesOff(['pets', 'agents'], false)).toEqual([
      'pets',
      'agents',
      'software',
      'hardware',
      'keys',
      'plans',
      'vehicles',
    ]);
    expect(linesOff(['pets'], true)).toEqual(['pets']);
  });

  it('lists as homes the communities whose form is home and the homes on this machine', () => {
    const register = [
      { id: 'a', form: 'home' },
      { id: 'b', form: 'group' },
      { id: 'c' },
      { id: 'd', form: undefined },
      { id: 'tessera', form: 'group' },
    ];
    expect(homeRoomIds(register, ['tessera'])).toEqual(['a', 'tessera']);
    expect(homeRoomIds(register, [])).toEqual(['a']);
  });
});

import { describe, expect, it } from 'vitest';
import { SWITCHED_LINES, linesOff } from '../menu-pieces';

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

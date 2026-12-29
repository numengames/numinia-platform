/**
 * A control's spoken name carries the text it shows (WCAG 2.5.3): the
 * initials of a community's square and the number of a calendar day.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { spokenName } from '../spoken-name';

const read = (path: string): Promise<string> =>
  readFile(join(process.cwd(), 'src/components', path), 'utf8');

describe('spokenName', () => {
  it('leaves a name that already says the visible word', () => {
    expect(spokenName('1', 'Tuesday, December 1')).toBe('Tuesday, December 1');
    expect(spokenName('1', 'martes, 1 de diciembre')).toBe('martes, 1 de diciembre');
    expect(spokenName('1', '12月1日火曜日')).toBe('12月1日火曜日');
    expect(spokenName('mt', 'MT Campus')).toBe('MT Campus');
  });

  it('puts the visible text first when the name lacks it as a word', () => {
    expect(spokenName('1', '12월 1일 화요일')).toBe('1, 12월 1일 화요일');
    expect(spokenName('1', 'December 11')).toBe('1, December 11');
    expect(spokenName('MT', 'Mad Tech Campus')).toBe('MT, Mad Tech Campus');
    expect(spokenName('AD', 'Adigital')).toBe('AD, Adigital');
  });

  it('takes the visible text literally and ignores an empty one', () => {
    expect(spokenName('(A', 'Aula')).toBe('(A, Aula');
    expect(spokenName('  ', 'Aula')).toBe('Aula');
  });

  it('names the calendar’s days', async () => {
    expect(await read('encuentros/calendar-focus.ts')).toContain(
      "button.setAttribute('aria-label', spokenName(button.textContent ?? '', fmt.format(date(cell))))",
    );
  });
});

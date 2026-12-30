/**
 * Encounters that come back every year: a ritual filed once with
 * `every: year` keeps each past edition as held and offers the next one,
 * each edition with its own id, so its own page and its own calendar entry.
 */
import { describe, expect, it } from 'vitest';
import {
  editionId,
  held,
  icsFeed,
  parseCommunity,
  parseRitual,
  settle,
  upcoming,
} from '../communities';

const BASE = {
  community: 'fixture-guild',
  title: 'Fixture Day',
  start: '2026-10-31',
  end: '2026-11-03',
  where: { en: 'The commons', es: 'El común' },
};

const GUILD = parseCommunity('fixture-guild', {
  name: 'Fixture Guild',
  kind: { en: 'Guild', es: 'Gremio' },
  places: ['online'],
  summary: { en: 'A fixture.', es: 'Un ejemplo.' },
  links: [],
});

const FEED = { name: 'Fixture', site: 'https://example.test', locale: 'en', stamp: 0 };

function shape(list: readonly { id: string; status: string; start: string; end: string }[]) {
  return list.map(({ id, status, start, end }) => `${id} ${status} ${start}…${end}`);
}

describe('the yearly field', () => {
  it('reads `every: year` and leaves it out when absent', () => {
    expect(parseRitual('fixture-day', { ...BASE, every: 'year' }).every).toBe('year');
    expect('every' in parseRitual('fixture-day', BASE)).toBe(false);
  });

  it('refuses any other rhythm, naming the file', () => {
    expect(() => parseRitual('fixture-day', { ...BASE, every: 'month' })).toThrow(
      'rituals/fixture-day.md',
    );
  });

  it('refuses a yearly ritual that starts on 29 February', () => {
    expect(() =>
      parseRitual('fixture-leap', {
        ...BASE,
        start: '2028-02-29',
        end: '2028-03-01',
        every: 'year',
      }),
    ).toThrow('rituals/fixture-leap.md: a yearly ritual cannot start on 29 February');
    expect(() =>
      parseRitual('fixture-leap', {
        ...BASE,
        start: '2028-02-29T10:00:00Z',
        end: '2028-02-29T12:00:00Z',
        every: 'year',
      }),
    ).toThrow('a yearly ritual cannot start on 29 February');
    expect(
      parseRitual('fixture-leap', { ...BASE, start: '2028-02-29', end: '2028-02-29' }).start,
    ).toBe('2028-02-29');
  });

  it('names an edition by its year', () => {
    expect(editionId('numinia-anniversary-2026', '2027')).toBe('numinia-anniversary-2027');
    expect(editionId('fixture-day', '2027')).toBe('fixture-day-2027');
  });
});

describe('settle: a yearly ritual keeps its past and offers its next edition', () => {
  it('an anniversary: 2026 held, 2027 ahead', () => {
    const anniversary = parseRitual('numinia-anniversary-2026', { ...BASE, every: 'year' });
    const settled = settle([anniversary], new Date('2026-12-21T09:00:00Z'));
    expect(shape(settled)).toEqual([
      'numinia-anniversary-2026 held 2026-10-31…2026-11-03',
      'numinia-anniversary-2027 upcoming 2027-10-31…2027-11-03',
    ]);
    expect(upcoming(settled).map(({ id }) => id)).toEqual(['numinia-anniversary-2027']);
    expect(held(settled).map(({ id }) => id)).toEqual(['numinia-anniversary-2026']);
  });

  it('nothing moves before the filed edition ends', () => {
    const day = parseRitual('fixture-day', { ...BASE, every: 'year' });
    expect(settle([day], new Date('2026-11-03T23:59:59Z'))[0]).toBe(day);
  });

  it('the edition under way stays the next one until its last day is over', () => {
    const day = parseRitual('fixture-day', { ...BASE, every: 'year' });
    expect(shape(settle([day], new Date('2027-11-02T12:00:00Z')))).toEqual([
      'fixture-day held 2026-10-31…2026-11-03',
      'fixture-day-2027 upcoming 2027-10-31…2027-11-03',
    ]);
    expect(shape(settle([day], new Date('2027-11-04T00:00:00Z')))).toEqual([
      'fixture-day held 2026-10-31…2026-11-03',
      'fixture-day-2027 held 2027-10-31…2027-11-03',
      'fixture-day-2028 upcoming 2028-10-31…2028-11-03',
    ]);
  });

  it('rolls a timed yearly ritual by whole years, keeping its hours', () => {
    const timed = parseRitual('fixture-night', {
      ...BASE,
      start: '2026-11-02T19:00:00Z',
      end: '2026-11-02T22:00:00Z',
      every: 'year',
    });
    const next = upcoming(settle([timed], new Date('2029-01-15T00:00:00Z')));
    expect(shape(next)).toEqual([
      'fixture-night-2029 upcoming 2029-11-02T19:00:00Z…2029-11-02T22:00:00Z',
    ]);
  });

  it('a yearly ritual spanning New Year keeps its span', () => {
    const turn = parseRitual('fixture-turn', {
      ...BASE,
      start: '2026-12-31',
      end: '2027-01-01',
      every: 'year',
    });
    const next = upcoming(settle([turn], new Date('2027-01-02T00:00:00Z')));
    expect(shape(next)).toEqual(['fixture-turn-2027 upcoming 2027-12-31…2028-01-01']);
  });

  it('negative: an edition filed by hand keeps its own file, never a twin', () => {
    const first = parseRitual('fixture-day-2026', { ...BASE, every: 'year' });
    const filed = parseRitual('fixture-day-2027', {
      ...BASE,
      title: 'Fixture Day, filed',
      start: '2027-10-30',
      end: '2027-11-03',
      every: 'year',
    });
    const settled = settle([first, filed], new Date('2026-12-21T09:00:00Z'));
    expect(shape(settled)).toEqual([
      'fixture-day-2026 held 2026-10-31…2026-11-03',
      'fixture-day-2027 upcoming 2027-10-30…2027-11-03',
    ]);
    const later = settle([first, filed], new Date('2028-01-01T00:00:00Z'));
    expect(later.filter(({ id }) => id === 'fixture-day-2028')).toHaveLength(1);
  });

  it('negative: a ritual without the field only counts as held once over', () => {
    const once = parseRitual('fixture-once', BASE);
    expect(shape(settle([once], new Date('2026-12-21T09:00:00Z')))).toEqual([
      'fixture-once held 2026-10-31…2026-11-03',
    ]);
  });

  it('negative: a yearly ritual the house marked held stays held, with no next edition', () => {
    const closed = parseRitual('fixture-closed', { ...BASE, every: 'year', status: 'held' });
    const settled = settle([closed], new Date('2026-12-21T09:00:00Z'));
    expect(settled).toHaveLength(1);
    expect(settled[0]).toBe(closed);
  });
});

describe('the calendar feed', () => {
  it('each edition is its own event, with no repeat rule to duplicate it', () => {
    const yearly = parseRitual('fixture-day', { ...BASE, every: 'year' });
    const feed = icsFeed(settle([yearly], new Date('2026-12-21T09:00:00Z')), [GUILD], FEED);
    expect(feed.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(feed).toContain('UID:fixture-day@numinia.com');
    expect(feed).toContain('UID:fixture-day-2027@numinia.com');
    expect(feed).toContain('DTSTART;VALUE=DATE:20271031');
    expect(feed).toContain('URL:https://example.test/rituals/fixture-day-2027/');
    expect(feed).not.toContain('RRULE');
  });
});

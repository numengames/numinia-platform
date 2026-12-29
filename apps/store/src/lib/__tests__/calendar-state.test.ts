import { describe, expect, it } from 'vitest';
import { carryCalendarState, readCalendarState, writeCalendarState } from '../calendar-state';

const TODAY = '2026-12-22';

describe('the calendar’s state in the address', () => {
  it('reads the day and the period, and ignores anything else', () => {
    expect(readCalendarState('?dia=2027-01-05&periodo=week')).toEqual({
      day: '2027-01-05',
      period: 'week',
    });
    expect(readCalendarState('?periodo=agenda')).toEqual({ day: undefined, period: 'agenda' });
    for (const bad of ['', '?dia=2027-02-31&periodo=year', '?dia=tomorrow&periodo=']) {
      expect(readCalendarState(bad)).toEqual({ day: undefined, period: 'month' });
    }
  });

  it('writes the choice and keeps a first visit clean', () => {
    expect(writeCalendarState('', { day: TODAY, period: 'month' }, TODAY)).toBe('');
    expect(writeCalendarState('?view=month', { day: '2027-01-05', period: 'day' }, TODAY)).toBe(
      '?view=month&dia=2027-01-05&periodo=day',
    );
    expect(
      writeCalendarState('?dia=2027-01-05&periodo=day', { day: TODAY, period: 'month' }, TODAY),
    ).toBe('');
  });

  it('keeps today written while a search or a filter is on, so a return does not jump', () => {
    for (const search of ['?q=qa', '?filter=online']) {
      expect(writeCalendarState(search, { day: TODAY, period: 'month' }, TODAY)).toBe(
        `${search}&dia=${TODAY}`,
      );
    }
  });

  const from =
    'https://x.test/es/calendar/?view=month&dia=2027-01-05&periodo=week&filter=online&q=a&other=1';

  it('carries month, view and filters to the other calendars, in any locale', () => {
    for (const path of [
      '/es/agenda/',
      '/calendar/',
      '/ja/communities/casa-qa/calendario/',
      '/pt-br/agenda/',
    ]) {
      expect(carryCalendarState(from, path)).toBe(
        `${path}?dia=2027-01-05&periodo=week&view=month&q=a&filter=online`,
      );
    }
  });

  it('leaves other links alone: other pages, the same page, feeds, other sites', () => {
    for (const href of [
      '/es/rituals/x/',
      '/es/calendar/',
      '/calendar.ics',
      'https://elsewhere.test/es/agenda/',
      'http://[bad',
    ]) {
      expect(carryCalendarState(from, href)).toBeNull();
    }
    expect(carryCalendarState('https://x.test/es/calendar/', '/es/agenda/')).toBeNull();
  });

  it('never overrides what the link already says', () => {
    expect(carryCalendarState(from, '/es/agenda/?periodo=day#x')).toBe(
      '/es/agenda/?periodo=day&dia=2027-01-05&view=month&q=a&filter=online#x',
    );
  });
});

/**
 * What «Encuentros», «Tu agenda» and a home's calendar remember in the address
 * (2026-12-22): the chosen day (`dia`, which also fixes the month) and the
 * period (`periodo`). The view, the search and the filters are the list's own
 * parameters; a link from one calendar to another carries all of them. Nothing
 * about an account, a community choice or an opened file goes in the address.
 */
export type CalendarPeriod = 'month' | 'week' | 'day' | 'agenda';

export interface CalendarState {
  readonly day: string | undefined;
  readonly period: CalendarPeriod;
}

const DAY = 'dia';
const PERIOD = 'periodo';
/** The parameters that narrow the list: with one on, today is written too. */
const NARROWING = ['q', 'filter'];
const CARRIED = [DAY, PERIOD, 'view', 'vista', 'q', 'sort', 'filter'];
const CALENDAR_PATH =
  /^(?:\/(?:es|ja|ko|pt-br))?\/(?:calendar|agenda|communities\/[^/]+\/(?:calendario|encuentros))\/$/;

function isDay(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readCalendarState(search: string): CalendarState {
  const params = new URLSearchParams(search);
  const day = params.get(DAY) ?? '';
  const period = params.get(PERIOD);
  return {
    day: isDay(day) ? day : undefined,
    period: period === 'week' || period === 'day' || period === 'agenda' ? period : 'month',
  };
}

/** The search string for a choice; `home` is the day a first visit opens. */
export function writeCalendarState(
  search: string,
  state: { readonly day: string; readonly period: CalendarPeriod },
  home: string,
): string {
  const params = new URLSearchParams(search);
  params.delete(DAY);
  params.delete(PERIOD);
  const narrowed = NARROWING.some((key) => params.has(key));
  if (state.day !== home || state.period !== 'month' || narrowed) params.set(DAY, state.day);
  if (state.period !== 'month') params.set(PERIOD, state.period);
  const written = params.toString();
  return written ? `?${written}` : '';
}

/** A link to another calendar with this one's choice added; null when nothing changes. */
export function carryCalendarState(from: string, href: string): string | null {
  const here = new URL(from);
  let there: URL;
  try {
    there = new URL(href, here);
  } catch {
    return null;
  }
  if (there.origin !== here.origin || there.pathname === here.pathname) return null;
  if (!CALENDAR_PATH.test(there.pathname)) return null;
  const said = new Set(there.searchParams.keys());
  let added = false;
  for (const key of CARRIED) {
    if (said.has(key)) continue;
    for (const value of here.searchParams.getAll(key)) {
      there.searchParams.append(key, value);
      added = true;
    }
  }
  return added ? `${there.pathname}${there.search}${there.hash}` : null;
}

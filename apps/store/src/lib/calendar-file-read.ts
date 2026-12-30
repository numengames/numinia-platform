/**
 * Reads an opened calendar file (.ics) into the days of the month grid it
 * touches. Pure and synchronous: the worker only calls it, so the rules (zone,
 * whole-day events, multi-day spans, recurrence limits) are tested here.
 *
 * A timed event lands on the day, and shows the hour, of the reader's zone
 * (`zone`, the one the browser reports). The file's own `TZID`/`VTIMEZONE`
 * only decide the instant. A whole-day event has no instant: it keeps its
 * calendar days whatever the zone.
 */

import ICAL from 'ical.js';

/** One chip on the grid. */
export interface FileDay {
  readonly day: string;
  readonly title: string;
  readonly id: string;
}

/** What the worker is asked: the file's text, the grid's first and last day, the zone. */
export interface FileRequest {
  readonly source: string;
  readonly first: string;
  readonly last: string;
  readonly zone?: string | undefined;
}

/** A calendar day (YYYY-MM-DD) and a time of day (HH:MM), both as read in one zone. */
export interface ClockReading {
  readonly day: string;
  readonly time: string;
}

const DAY_MS = 86_400_000;
const MAX_EVENTS = 3000;
const MAX_OCCURRENCES = 25_000;
const MAX_CHIPS = 5000;
const MAX_TITLE = 512;

const ymd = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The zone itself when the runtime knows it, else UTC (a bad name never breaks the read). */
export function usableZone(zone: string | undefined): string {
  if (zone === undefined || zone === '') return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

/** An instant as the wall clock of `zone` shows it (daylight saving included). */
export function clockIn(zone: string | undefined): (ms: number) => ClockReading {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: usableZone(zone),
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (ms) => {
    const part: Record<string, string> = {};
    for (const { type, value } of format.formatToParts(ms)) part[type] = value;
    return {
      day: `${part['year']}-${part['month']}-${part['day']}`,
      time: `${part['hour']}:${part['minute']}`,
    };
  };
}

/**
 * The days an event covers, first to last (both included): whole-day events by
 * their own dates (the end is exclusive), timed ones by the zone's wall clock
 * (an end at exactly midnight does not spill onto the next day).
 */
export function eventDays(
  startMs: number,
  endMs: number,
  allDay: boolean,
  clock: (ms: number) => ClockReading,
): { readonly from: string; readonly to: string; readonly time: string | null } {
  if (allDay) {
    return { from: ymd(startMs), to: ymd(Math.max(endMs, startMs + 1) - 1), time: null };
  }
  const from = clock(startMs);
  return { from: from.day, to: clock(Math.max(endMs - 1, startMs)).day, time: from.time };
}

/** The grid days from `from` to `to`, kept inside `first`…`last`. */
function* span(from: string, to: string, first: string, last: string): Generator<string> {
  const stop = to < last ? to : last;
  for (let t = Date.parse(from < first ? first : from); ymd(t) <= stop; t += DAY_MS) yield ymd(t);
}

/**
 * Reads the file; throws on anything that is not a calendar, on a date the
 * runtime cannot place (a RangeError from the zone clock) and on every limit.
 */
export function readCalendarFile({ source, first, last, zone }: FileRequest): FileDay[] {
  const cal = new ICAL.Component(ICAL.parse(source));
  // Reset timezone registrations between files, including on a failed parse.
  ICAL.TimezoneService.reset();
  if (cal.name !== 'vcalendar') throw new Error('calendar');
  for (const own of cal.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(own);
  const events = cal.getAllSubcomponents('vevent');
  if (events.length > MAX_EVENTS) throw new Error('events');
  const clock = clockIn(zone);
  const result: FileDay[] = [];
  let budget = MAX_OCCURRENCES;
  for (const component of events) {
    const event = new ICAL.Event(component);
    if (event.isRecurrenceException() || component.getFirstPropertyValue('status') === 'CANCELLED')
      continue;
    const iterator = event.iterator();
    for (let occurrence = iterator.next(); occurrence; occurrence = iterator.next()) {
      if (--budget < 0) throw new Error('limit');
      const { startDate, endDate, item } = event.getOccurrenceDetails(occurrence);
      if (item.component.getFirstPropertyValue('status') === 'CANCELLED') continue;
      const allDay = startDate.isDate;
      const start = allDay ? Date.parse(startDate.toString()) : startDate.toJSDate().getTime();
      const end = endDate.isDate ? Date.parse(endDate.toString()) : endDate.toJSDate().getTime();
      const days = eventDays(start, end, allDay, clock);
      if (days.from > last && occurrence.toString().slice(0, 10) > last) break;
      const summary = item.summary || '—';
      for (const day of span(days.from, days.to, first, last)) {
        if (result.length >= MAX_CHIPS) throw new Error('limit');
        const timed = days.time !== null && day === days.from;
        const title = timed ? `${days.time} · ${summary}` : summary;
        result.push({ day, title: title.slice(0, MAX_TITLE), id: String(budget) });
      }
    }
  }
  return result;
}

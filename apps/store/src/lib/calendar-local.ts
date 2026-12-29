/**
 * The day and hour of an instant where the reader is (the zone of the browser,
 * daylight saving included): what the month, week and day grids are drawn by,
 * as the encounter's own page already says its hour. Lists and cards keep UTC
 * and say so.
 */

const two = (n: number): string => String(n).padStart(2, '0');

/** YYYY-MM-DD of an instant, where the reader is. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The local days a timed encounter touches, and the local hour (HH:MM) it starts. */
export function localSpan(start: string, end: string): { days: string[]; at: string } {
  const from = new Date(start);
  // An end at midnight sharp belongs to the day before it.
  const last = localDay(new Date(Math.max(from.getTime(), Date.parse(end) - 1)));
  const days: string[] = [];
  for (let i = 0; ; i += 1) {
    const day = localDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12));
    days.push(day);
    if (day >= last) break;
  }
  return { days, at: `${two(from.getHours())}:${two(from.getMinutes())}` };
}

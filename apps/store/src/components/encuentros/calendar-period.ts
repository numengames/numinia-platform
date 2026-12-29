import {
  readCalendarState,
  writeCalendarState,
  type CalendarPeriod,
} from '../../lib/calendar-state';

export function bindPeriod(root: HTMLElement, redraw: () => void) {
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-period]');
  const list = document.createElement('div');
  list.className = 'cal-period-list';
  root.querySelector('[data-month-controls]')?.after(list);
  let active: CalendarPeriod = readCalendarState(location.search).period;
  buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['period'] === active)));
  for (const button of buttons)
    button.addEventListener('click', () => {
      active = button.dataset['period'] as CalendarPeriod;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      redraw();
    });
  const fmt = new Intl.DateTimeFormat(document.documentElement.lang || 'en', {
    dateStyle: 'full',
    timeZone: 'UTC',
  });
  // How far previous and next move in days; a month and the agenda turn whole months.
  const step = (): number => (active === 'week' ? 7 : active === 'day' ? 1 : 0);
  return {
    step,
    agenda: (): boolean => active === 'agenda',
    draw(
      day: string,
      entries: (key: string) => HTMLElement[] | undefined,
      empty: string,
      home: string,
    ): void {
      root.toggleAttribute('data-short-period', active !== 'month');
      // The day lives in the history entry; the address keeps the period. What a link
      // to another calendar takes with it is left on the element.
      const full = writeCalendarState(location.search, { day, period: active }, home);
      root.dataset['calendarAt'] = full;
      const params = new URLSearchParams(full);
      params.delete('dia');
      const search = params.size ? `?${params}` : '';
      if (search !== location.search || history.state?.calendarDay !== day) {
        try {
          const entry = { ...history.state, calendarDay: day };
          history.replaceState(entry, '', `${location.pathname}${search}${location.hash}`);
        } catch {
          /* Rapid arrow navigation can exceed a browser's history rate limit. */
        }
      }
      list.hidden = active === 'month';
      list.replaceChildren();
      if (active === 'month') return;
      if (active !== 'agenda' && root.hasAttribute('data-hours')) {
        list.append(hourGrid(day, active === 'week' ? 7 : 1, entries));
        return;
      }
      const start = new Date(day + 'T00:00:00Z');
      if (active === 'week') start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      if (active === 'agenda') start.setUTCDate(1);
      const length =
        active === 'agenda'
          ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
          : step();
      for (let i = 0; i < length; i++) {
        const date = new Date(start.getTime() + i * 86400000);
        const key = date.toISOString().slice(0, 10);
        const items = entries(key);
        // The agenda names only the days that hold something.
        if (!items || (active === 'agenda' && !items.length)) continue;
        const heading = document.createElement('h3');
        heading.textContent = fmt.format(date);
        if (key === day) heading.dataset['focusDate'] = '';
        list.append(heading);
        if (!items.length) list.append(empty);
        else list.append(...items);
      }
      if (!list.childElementCount) list.append(empty);
    },
  };
}

/** Week or day by the hour (the reader's, calendar-focus.ts); whole days go first. */
function hourGrid(
  day: string,
  length: number,
  entries: (key: string) => HTMLElement[] | undefined,
): HTMLElement {
  const lang = document.documentElement.lang || 'en';
  const short = new Intl.DateTimeFormat(lang, { weekday: 'narrow', timeZone: 'UTC' });
  const long = new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' });
  const start = new Date(day + 'T00:00:00Z');
  if (length === 7) start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const columns = Array.from({ length }, (_, i) => {
    const date = new Date(start.getTime() + i * 86400000);
    const key = date.toISOString().slice(0, 10);
    return { date, key, items: entries(key) ?? [] };
  });
  const hourOf = (item: HTMLElement): number | undefined =>
    item.dataset['at'] ? Number(item.dataset['at'].slice(0, 2)) : undefined;
  const taken = columns.flatMap((c) => c.items.map(hourOf)).filter((n) => n !== undefined);
  const first = Math.min(9, ...taken);
  const last = Math.max(14, ...taken);
  const table = document.createElement('table');
  table.className = 'cal-horas';
  table.dataset['days'] = String(length);
  const head = table.createTHead().insertRow();
  head.append(document.createElement('td'));
  for (const { date, key } of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = `${(length === 7 ? short : long).format(date)}${length === 7 ? ' ' : ' · '}${date.getUTCDate()}`;
    if (key === day) th.dataset['focusDate'] = '';
    head.append(th);
  }
  const body = table.createTBody();
  const whole = columns.some((c) => c.items.some((item) => hourOf(item) === undefined));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  for (const hour of [...(whole ? [undefined] : []), ...hours]) {
    const row = body.insertRow();
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = hour === undefined ? '' : `${hour}:00`;
    row.append(th);
    for (const column of columns) {
      const cell = row.insertCell();
      for (const item of column.items.filter((entry) => hourOf(entry) === hour)) {
        item.title = item.textContent ?? '';
        cell.append(item);
      }
    }
  }
  return table;
}

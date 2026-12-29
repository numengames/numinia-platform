import { narrowList } from '../../lib/list-toolbar';

interface Render {
  rows: readonly HTMLElement[];
  query: string;
  filters: readonly string[];
  view: string;
  sort: string;
}

function hideEmptyMonths(body: HTMLElement): void {
  for (const month of body.querySelectorAll<HTMLElement>('.mes-lista')) {
    month.hidden = !month.querySelector('[data-enc-row]:not([hidden], [data-over])');
  }
}

/** Keep each row's original home even while a non-date order mixes months. */
function groupedList(body: HTMLElement) {
  const mixed = body.querySelector<HTMLElement>('[data-enc-mixed]');
  const months = [...body.querySelectorAll<HTMLElement>('.mes-lista[aria-labelledby]')];
  const entries = new Map(
    [...body.querySelectorAll<HTMLElement>('[data-enc-row]')].map((row) => [
      row.dataset.encRow,
      { row, home: row.parentElement },
    ]),
  );
  let lastOrder: readonly HTMLElement[] = [];
  let lastSort: string | undefined;
  return ({ rows, sort }: Render): void => {
    const byDate = !sort || sort === 'date' || sort === '-date';
    const reorder = lastSort !== sort || rows.some((row, i) => row !== lastOrder[i]);
    for (const card of rows) {
      const entry = entries.get(card.dataset.encRow);
      if (!entry) continue;
      entry.row.hidden = card.hidden;
      if (reorder) (byDate ? entry.home : mixed)?.append(entry.row);
    }
    if (reorder) {
      if (byDate) body.prepend(...(sort === '-date' ? [...months].reverse() : months));
      lastOrder = [...rows];
      lastSort = sort;
    }
    hideEmptyMonths(body);
  };
}

/** Past RSVPs and the live slot are separate from the upcoming card count. */
function narrowExtra(rows: HTMLElement[], { query, filters }: Render): void {
  const items = rows.map((row) => ({
    text: row.textContent ?? '',
    filters: [row.dataset.encRowMode ?? ''],
  }));
  const { matches } = narrowList(items, [filters], query, filters);
  rows.forEach((row, i) => {
    row.hidden = !matches[i];
  });
}

/** A multi-day encounter appears on every covered day but counts only where it starts. */
function syncCalendar(calendar: HTMLElement, rows: readonly HTMLElement[]): void {
  const visible = new Set<string>();
  const counts = new Map<string, number>();
  for (const row of rows) {
    const id = row.dataset.encRow ?? row.dataset.ritualsLiveRow;
    if (!id || row.hidden || visible.has(id)) continue;
    visible.add(id);
    const start = Number(row.dataset.sortDate);
    if (!Number.isFinite(start)) continue;
    const month = new Date(start).toISOString().slice(0, 7);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  for (const link of calendar.querySelectorAll<HTMLElement>('[data-enc-event], [data-enc-live]')) {
    link.hidden = !visible.has(link.dataset.encEvent ?? link.dataset.encLive ?? '');
  }
  for (const count of calendar.querySelectorAll<HTMLElement>('[data-month-count]')) {
    const n = counts.get(count.dataset.monthCount ?? '') ?? 0;
    count.dataset.n = String(n);
    count.textContent =
      n === 1
        ? (calendar.dataset.one ?? '')
        : (calendar.dataset.many ?? '').replace('{n}', String(n));
  }
}

export function mountEncounterPanels(cards: HTMLElement): void {
  const panels = document.querySelectorAll<HTMLElement>('[data-enc-panel]');
  const calendar = document.querySelector<HTMLElement>('[data-enc-grid]');
  const body = document.querySelector<HTMLElement>('[data-list-rows="mes"]');
  const syncList = body && groupedList(body);
  const past = document.querySelector<HTMLElement>('[data-agenda="past"]');
  const live = document.querySelector<HTMLElement>('[data-rituals-live]');
  const empty = document.querySelector<HTMLElement>('[data-enc-empty]');
  const none = document.querySelector<HTMLElement>('[data-enc-none]');

  function render(state: Render): void {
    for (const panel of panels) {
      panel.hidden = !panel.dataset.encPanel?.split(' ').includes(state.view);
    }
    syncList?.(state);
    if (past) {
      narrowExtra([...past.querySelectorAll<HTMLElement>('[data-enc-row]')], state);
      hideEmptyMonths(past);
    }
    const extra = [...(live?.querySelectorAll<HTMLElement>('[data-rituals-live-row]') ?? [])];
    if (live && extra.length) {
      narrowExtra(extra, state);
      live.hidden = extra.every((row) => row.hidden);
      if (empty) empty.hidden = true;
      if (none) none.hidden = !live.hidden || state.rows.some((row) => !row.hidden);
    }
    if (calendar) syncCalendar(calendar, [...state.rows, ...extra]);
  }

  let current: Render | undefined;
  cards.addEventListener('list:render', (event) => {
    current = (event as CustomEvent<Render>).detail;
    render(current);
  });
  // Wait for both the live slot and its calendar links to be in the DOM.
  if (live) {
    document.addEventListener('numinia:rituals-live', () => {
      queueMicrotask(() => {
        if (current) render(current);
      });
    });
  }
  past?.querySelector('[data-list-head]')?.addEventListener('click', () => {
    queueMicrotask(() => hideEmptyMonths(past));
  });
  cards.dispatchEvent(new Event('list:refresh'));
}

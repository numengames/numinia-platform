import { narrowList } from '../../lib/list-toolbar';
import { keepListReturn } from '../../scripts/list-return';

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

/** The till's live rows are listed with the cards, so the toolbar counts them with the cards. */
function recountWithLive(
  listId: string,
  rows: readonly HTMLElement[],
  live: readonly HTMLElement[],
): void {
  const summary = document.querySelector<HTMLElement>(
    `[data-list-toolbar="${CSS.escape(listId)}"] [data-recount]`,
  );
  if (!summary) return;
  const all = [...rows, ...live];
  summary.textContent = (summary.dataset.recount ?? '')
    .replace('{n}', String(all.filter((row) => !row.hidden).length))
    .replace('{total}', String(all.length));
}

/** Use the same matches in every view. The calendar counts distinct visible entries. */
function syncCalendar(calendar: HTMLElement, rows: readonly HTMLElement[], move: boolean): void {
  const visible = new Set<string>();
  for (const row of rows) {
    const id = row.dataset.encRow ?? row.dataset.ritualsLiveRow;
    if (id && !row.hidden) visible.add(id);
  }
  for (const link of calendar.querySelectorAll<HTMLElement>('[data-enc-event], [data-enc-live]')) {
    link.hidden = !visible.has(link.dataset.encEvent ?? link.dataset.encLive ?? '');
  }
  calendar.dispatchEvent(new CustomEvent('calendar:matches', { detail: move }));
}

/** The same encounter hangs in several views and days: an entry is its address and its turn. */
const entriesTo = (href: string): NodeListOf<HTMLElement> =>
  document.querySelectorAll<HTMLElement>(`a[href="${CSS.escape(href)}"]`);
const cardName = (href: string): string =>
  `[data-enc-carta][data-enc-href="${CSS.escape(href)}"] .bj-anverso .bj-nombre`;

function keepEncounterReturn(): void {
  keepListReturn(document, {
    idOf: (target) => {
      // A card's name is a button that opens the encounter (RitualCartaV1).
      const name = target.closest('[data-enc-carta] [data-cat-abrir]');
      const card = name?.closest<HTMLElement>('[data-enc-carta]');
      if (card?.dataset.encHref) return `name ${card.dataset.encHref}`;
      const link = target.closest('a[href*="/rituals/"]:not([href$=".ics"])');
      const href = link?.getAttribute('href');
      if (!link || !href) return null;
      return `${[...entriesTo(href)].indexOf(link as HTMLElement)} ${href}`;
    },
    find: (id) => {
      const [turn = '', href = ''] = id.split(' ');
      return turn === 'name'
        ? document.querySelector<HTMLElement>(cardName(href))
        : entriesTo(href)[Number(turn)];
    },
    changes: ['numinia:rituals-live'],
  });
}

export function mountEncounterPanels(cards: HTMLElement): void {
  const panels = document.querySelectorAll<HTMLElement>('[data-enc-panel]');
  const calendar = document.querySelector<HTMLElement>('[data-enc-grid]');
  const body = document.querySelector<HTMLElement>('[data-list-rows="mes"]');
  const syncList = body && groupedList(body);
  const past = document.querySelector<HTMLElement>('[data-agenda="past"]');
  const overlay = document.querySelector<HTMLElement>('[data-agenda="overlay"]');
  const live = document.querySelector<HTMLElement>('[data-rituals-live]');
  const empty = document.querySelector<HTMLElement>('[data-enc-empty]');
  const none = document.querySelector<HTMLElement>('[data-enc-none]');

  let lastFilter: string | undefined;
  // A day that came in the address is kept: only a later search or filter moves it.
  const opened = performance.getEntriesByType('navigation')[0]?.name ?? location.href;
  const dayAsked =
    new URL(opened).searchParams.has('dia') || history.state?.calendarDay !== undefined;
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
      recountWithLive(cards.id, state.rows, extra);
      live.hidden = extra.every((row) => row.hidden);
      if (empty) empty.hidden = true;
      if (none) none.hidden = !live.hidden || state.rows.some((row) => !row.hidden);
    }
    // A selected community's dates are not RSVPs. Keep their own group and
    // count, but apply the same search and mode filter on the shared month.
    if (overlay) {
      const selected = [...overlay.querySelectorAll<HTMLElement>('[data-enc-row]')];
      narrowExtra(selected, state);
      hideEmptyMonths(overlay);
      overlay.hidden = selected.every((row) => row.hidden);
      if (none && !overlay.hidden) none.hidden = true;
      extra.push(...selected);
    }
    if (calendar) {
      const filter = JSON.stringify([state.query, state.filters]);
      syncCalendar(
        calendar,
        [...state.rows, ...extra],
        filter !== lastFilter &&
          (lastFilter !== undefined || !dayAsked) &&
          !!(state.query || state.filters.length),
      );
      lastFilter = filter;
    }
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
  keepEncounterReturn();
}

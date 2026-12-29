/** The month view and «coming up» follow the list: same search, same filters. */
import { narrowList } from '../../lib/list-toolbar';

interface Render {
  readonly rows: readonly HTMLElement[];
  readonly query: string;
  readonly filters: readonly string[];
  readonly view: string;
  readonly sort: string;
}

const WHEN = ['coming', 'past'];
const NEXT_SHOWN = 3;

export function mountCalendar(): void {
  const list = document.getElementById('encuentros');
  const root = document.querySelector<HTMLElement>('.cal-encuadre');
  const grid = root?.querySelector<HTMLElement>('[data-enc-grid]');
  const toolbar = root?.querySelector<HTMLElement>('[data-list-toolbar="encuentros"]');
  if (!list || !root || !grid || !toolbar) return;
  const original = [...list.children] as HTMLElement[];
  const empty = root.querySelector<HTMLElement>('[data-month-empty]');
  const after = root.querySelector<HTMLButtonElement>('[data-month-after]');
  const next = root.querySelector<HTMLElement>('[data-proximos]');
  next?.querySelector('[hidden].lista-cabecera')?.removeAttribute('hidden');
  let last: string | undefined;

  grid.addEventListener('calendar:drawn', () => {
    const page = grid.querySelector<HTMLElement>('[data-month-page]:not([hidden])');
    const none = page?.querySelector<HTMLElement>('[data-month-count]')?.dataset['n'] === '0';
    if (empty) empty.hidden = !none;
    if (after)
      after.hidden = !!grid.querySelector<HTMLButtonElement>('[data-month-next]')?.disabled;
  });
  after?.addEventListener('click', () =>
    grid.querySelector<HTMLButtonElement>('[data-month-next]')?.click(),
  );

  list.addEventListener('list:render', (event) => {
    const { query, filters, view, sort } = (event as CustomEvent<Render>).detail;
    root.dataset['shown'] = view;
    // Without a chosen order the list goes by date, yours or not.
    if (!sort && original.some((row, at) => list.children[at] !== row)) list.append(...original);
    // The grid is laid out by date, so «when» does not narrow it.
    const narrowing = filters.filter((id) => !WHEN.includes(id));
    const mine = new URLSearchParams(location.search).get('tuyas') === '1';
    const out = document.documentElement.dataset['session'] === 'out';
    const groups = [...toolbar.querySelectorAll('fieldset')].map((group) =>
      [...group.querySelectorAll('input')].map((input) => input.value),
    );
    const { matches } = narrowList(
      original.map((row) => ({
        text: row.dataset['searchText'] ?? '',
        filters: (row.dataset['filters'] ?? '').split(' '),
      })),
      groups,
      query,
      narrowing,
    );
    const visible = new Set(
      original
        .filter((row, at) => matches[at] && (!mine || (!out && row.hasAttribute('data-mine'))))
        .map((row) => row.dataset['id']),
    );
    root.toggleAttribute('data-grid', visible.size > 0);
    for (const link of grid.querySelectorAll<HTMLElement>('[data-enc-event]'))
      link.hidden = !visible.has(link.dataset['encEvent']);
    const asked = JSON.stringify([query, narrowing]);
    const move = last !== undefined && asked !== last && !!(query || narrowing.length);
    last = asked;
    grid.dispatchEvent(new CustomEvent('calendar:matches', { detail: move }));
    if (next) {
      let shown = 0;
      for (const row of next.querySelectorAll<HTMLElement>('.pz-lista > [data-id]')) {
        const on = visible.has(row.dataset['id']) && shown < NEXT_SHOWN;
        row.hidden = !on;
        if (on) shown += 1;
      }
      next.hidden = shown === 0;
    }
  });
  queueMicrotask(() => list.dispatchEvent(new Event('list:refresh')));
  window.addEventListener('load', () => list.dispatchEvent(new Event('list:refresh')));
  // The session is known after the first paint.
  new MutationObserver(() => list.dispatchEvent(new Event('list:refresh'))).observe(
    document.documentElement,
    { attributes: true, attributeFilter: ['data-session'] },
  );
}

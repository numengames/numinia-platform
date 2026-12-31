import { inOrder } from '../lib/list-order';
import { viewFromSearch, withChoice } from '../lib/view-state';
import { narrowList, readList, writeList } from '../lib/list-toolbar';
import { paintHead, valueOf } from './list-head';

/**
 * The element API: setQuery and sortBy act as the visitor would. The getters
 * report applied values, not the phone's unconfirmed checkbox draft.
 */
export interface ListToolbarElement extends HTMLElement {
  listToolbar: {
    setQuery(text: string): void;
    sortBy(key: string): void;
    readonly query: string;
    readonly filters: readonly string[];
  };
}

function name(button: HTMLElement, label: string): void {
  button.setAttribute('aria-label', label);
  button.dataset.railTip = label;
}

export function mountListToolbar(root: HTMLElement): void {
  const listId = root.dataset.listToolbar as string;
  const body = document.getElementById(listId);
  const head = document.querySelector<HTMLElement>(`[data-list-head="#${CSS.escape(listId)}"]`);
  const empty = document.querySelector<HTMLElement>(`[data-list-empty="${CSS.escape(listId)}"]`);
  // Re-index on explicit data changes, never on sorting or input. Preserve the
  // initial ranking for existing rows even when a refresh follows a URL sort.
  const original = new WeakMap<HTMLElement, number>();
  let next = 0;
  let rows: HTMLElement[] = [];
  let items: { text: string; filters: string[] }[] = [];
  function index(): void {
    rows = [...(body?.children ?? [])].filter(
      (row): row is HTMLElement =>
        row instanceof HTMLElement && !row.matches('script, style, template, [data-list-exclude]'),
    );
    for (const row of rows) if (!original.has(row)) original.set(row, next++);
    rows.sort((a, b) => original.get(a)! - original.get(b)!);
    items = rows.map((row) => ({
      text:
        row.dataset.searchText ??
        [...row.querySelectorAll(root.dataset.searchIn as string)]
          .map((part) => part.textContent)
          .join(' '),
      filters: (row.dataset.filters ?? '').split(' '),
    }));
  }
  index();
  const find = (selector: string): HTMLElement => root.querySelector(selector) as HTMLElement;
  const buttons = (selector: string): HTMLButtonElement[] => [
    ...root.querySelectorAll<HTMLButtonElement>(selector),
  ];
  const figures = [
    ...document.querySelectorAll<HTMLButtonElement>(
      `[data-figures-for="${CSS.escape(listId)}"] [data-figure-filter]`,
    ),
  ];
  const box = root.querySelector('input[type="search"]') as HTMLInputElement;
  const filter = root.querySelector<HTMLButtonElement>('[data-filter-open]');
  const dialog = root.querySelector('dialog');
  const options = [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  const groups = [...root.querySelectorAll('fieldset')].map((group) =>
    [...group.querySelectorAll('input')].map((input) => input.value),
  );
  const summary = find('[data-recount]');
  const chips = buttons('[data-remove]');
  const clear = find('[data-clear]');
  const sort = find('[data-sort-open]');
  const menu = find('.lt-orders');
  const orders = buttons('[data-order]');
  const keys = orders
    .map((button) => button.dataset.order as string)
    .filter((key) => key && !key.startsWith('-'));
  // A page whose search names people keeps it out of the address and the history.
  const privateQuery = body?.hasAttribute('data-private-query') ?? false;
  const params = new URLSearchParams(location.search);
  if (privateQuery) params.delete('q');
  const state = readList(params, groups, keys);
  // «All | Yours» on the page itself, and the views drawn apart from the rows (a calendar, charts).
  const scopes = buttons('[data-scope]');
  let mine = scopes.length > 0 && params.get('tuyas') === '1';
  const inScope = (row: HTMLElement): boolean =>
    scopes.length === 0 || row.hasAttribute(mine ? 'data-mine' : 'data-mine-only') === mine;
  const listFor = (name: string): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>(`[data-list-${name}="${CSS.escape(listId)}"]`),
  ];
  const panels = listFor('panel');
  const states = listFor('state');
  const signedOut = (): boolean => document.documentElement.dataset.session === 'out';
  const picks = document.querySelector<HTMLElement>(`[data-pick-bar="${CSS.escape(listId)}"]`);
  box.value = state.query;
  const phone = matchMedia('(max-width: 767px)');
  const placeholder = box.placeholder;
  const fitSearch = (): void => {
    box.placeholder = phone.matches ? (box.getAttribute('aria-label') ?? placeholder) : placeholder;
  };
  fitSearch();
  phone.addEventListener('change', fitSearch);

  function save(): void {
    const url = new URL(location.href);
    writeList(url.searchParams, privateQuery ? { ...state, query: '' } : state);
    if (mine) url.searchParams.set('tuyas', '1');
    else if (scopes.length > 0) url.searchParams.delete('tuyas');
    if (calendar) {
      url.searchParams.delete('view');
      url.search = withChoice(url.search, { view }, '');
      // Where the month opens first, the cards are a choice like any other: a reload keeps them.
      if (view === 'grid' && root.dataset.viewDefault !== 'grid')
        url.searchParams.set('view', view);
    } else if (view === 'grid') url.searchParams.delete('view');
    else url.searchParams.set('view', view);
    try {
      history.replaceState(history.state, '', url);
    } catch {
      /* History writes may be rate limited. */
    }
    notify();
  }

  function render(filters: readonly string[], preview = false): void {
    const pool = rows.flatMap((row, at) => (inScope(row) ? [at] : []));
    const result = narrowList(
      pool.map((at) => items[at]!),
      groups,
      state.query,
      filters,
      root.hasAttribute('data-words'),
    );
    const shown = new Set(pool.filter((_, at) => result.matches[at]));
    for (const input of options) {
      const count = result.counts.get(input.value);
      input.checked = filters.includes(input.value);
      input.disabled = count === 0 && !input.checked;
      if (input.nextElementSibling) input.nextElementSibling.textContent = String(count);
    }
    if (filter) {
      const apply = find('[data-apply]');
      apply.textContent =
        result.shown === 1
          ? (apply.dataset.one as string)
          : (apply.dataset.many as string).replace('{n}', String(result.shown));
    }
    if (preview) return;
    state.filters = filters;
    rows.forEach((row, index) => {
      row.hidden = !shown.has(index);
    });
    if (empty) empty.hidden = rows.length === 0 || result.shown > 0;
    for (const button of scopes)
      button.setAttribute('aria-pressed', String((button.dataset.scope === 'mine') === mine));
    // Your own rows may still be on their way: say nothing until they are here.
    const pending = mine && (body?.hasAttribute('data-mine-pending') ?? false);
    const drawn = (name: string): boolean => states.some((box) => box.dataset.when === name);
    let when = 'results';
    if (mine && signedOut() && drawn('door')) when = 'door';
    else if (result.shown > 0 || pending) when = '';
    else if (rows.length === 0 && drawn('none')) when = 'none';
    else if (pool.length === 0) when = 'mine';
    for (const state of states) state.hidden = state.dataset.when !== when;
    summary.textContent = (summary.dataset.recount as string)
      .replace('{n}', String(result.shown))
      .replace('{total}', String(pool.length));
    if (filter) {
      const suffix = result.active ? ` · ${result.active}` : '';
      find('[data-active]').textContent = suffix;
      name(filter, `${filter.dataset.label}${suffix}`);
      filter.toggleAttribute('data-on', result.active > 0);
    }
    for (const chip of chips) chip.hidden = !filters.includes(chip.dataset.remove as string);
    clear.hidden = !result.active && !state.query;
    for (const figure of figures) {
      const id = figure.dataset.figureFilter;
      figure.setAttribute('aria-pressed', String(id ? filters.includes(id) : !filters.length));
      figure.disabled = options.some((input) => input.value === id && input.disabled);
    }
  }

  function applyFilters(filters: readonly string[]): void {
    state.query = box.value;
    render(filters);
    save();
  }
  box.addEventListener('input', () => applyFilters(state.filters));
  (root as ListToolbarElement).listToolbar = {
    sortBy(key) {
      if (key && !keys.includes(key)) return;
      order(key && state.sort === key ? `-${key}` : key);
      save();
    },
    setQuery(text) {
      box.value = text;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    },
    get query() {
      return state.query;
    },
    get filters() {
      return [...state.filters];
    },
  };
  function wipe(): void {
    box.value = '';
    applyFilters([]);
    box.focus();
  }
  function setScope(next: boolean): void {
    mine = next;
    render(state.filters);
    save();
  }
  clear.addEventListener('click', wipe);
  for (const button of scopes)
    button.addEventListener('click', () => setScope(button.dataset.scope === 'mine'));
  for (const box of states) {
    box.querySelector('[data-list-clear]')?.addEventListener('click', wipe);
    box.querySelector('[data-list-all]')?.addEventListener('click', () => setScope(false));
  }
  if (scopes.length > 0)
    new MutationObserver(() => render(state.filters)).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-session'],
    });
  for (const chip of chips)
    chip.addEventListener('click', () => {
      applyFilters(state.filters.filter((id) => id !== chip.dataset.remove));
      filter?.focus();
    });
  for (const figure of figures)
    figure.addEventListener('click', () => {
      const id = figure.dataset.figureFilter;
      if (!id) applyFilters([]);
      else options.find((input) => input.value === id)?.click();
    });

  function showMenu(open: boolean): void {
    menu.hidden = !open;
    sort.setAttribute('aria-expanded', String(open));
    if (open) {
      const rect = sort.getBoundingClientRect();
      menu.toggleAttribute(
        'data-above',
        rect.top > menu.offsetHeight + 64 && rect.bottom + menu.offsetHeight > innerHeight - 80,
      );
    }
  }
  function order(key: string): void {
    const chosen = orders.find((button) => button.dataset.order === key);
    if (!chosen) return;
    state.sort = key;
    const down = key.startsWith('-');
    const column = key.replace(/^-/, '');
    if (head) paintHead(head, column, down);
    for (const button of orders) button.setAttribute('aria-pressed', String(button === chosen));
    const short = chosen.dataset.short as string;
    find('[data-sort-open] .lt-word').textContent = short;
    name(sort, `${sort.dataset.label}: ${short}`);
    const ordered = key
      ? inOrder(rows, valueOf(column, chosen.hasAttribute('data-numeric')), down)
      : inOrder(rows, (row) => Number(!row.hasAttribute('data-mine')));
    body?.append(...ordered);
  }
  sort.addEventListener('click', () => {
    dialog?.close();
    showMenu(Boolean(menu.hidden));
  });
  for (const button of orders)
    button.addEventListener('click', () => {
      order(button.dataset.order as string);
      save();
      showMenu(false);
      sort.focus();
    });
  if (head) {
    head.hidden = false;
    for (const button of head.querySelectorAll<HTMLElement>('[data-sort]'))
      button.addEventListener('click', () => {
        const key = button.dataset.sort as string;
        order(state.sort === key ? `-${key}` : key);
        save();
      });
  }
  // Late account data changes the default ranking, never an explicit order.
  body?.addEventListener('list:rank', () => {
    if (scopes.length > 0) render(state.filters);
    if (!state.sort) order('');
  });
  const layouts = buttons('[data-layout]');
  const calendar = layouts.some((button) => button.dataset.layout === 'month');
  const requested =
    (calendar
      ? viewFromSearch(
          location.search,
          layouts.map((button) => button.dataset.layout ?? ''),
        )
      : undefined) ?? new URLSearchParams(location.search).get('view');
  let view =
    layouts.find((button) => button.dataset.layout === requested)?.dataset.layout ??
    (panels.length > 0 ? root.dataset.viewDefault : undefined) ??
    'grid';
  function layout(): void {
    if (body) body.dataset.view = view;
    const own = panels.some((panel) => panel.dataset.view === view);
    for (const panel of panels) panel.hidden = panel.dataset.view !== view;
    if (body && panels.length > 0) body.hidden = own;
    if (head && panels.length > 0) head.hidden = own;
    for (const button of layouts)
      button.setAttribute('aria-pressed', String(button.dataset.layout === view));
  }
  // Secondary representations (calendar, grouped lists and tables) mirror the
  // primary rows. A refresh also handles data loaded after the initial render.
  function notify(): void {
    body?.dispatchEvent(
      new CustomEvent('list:render', {
        detail: {
          ...state,
          view,
          rows: [...body.children].filter(
            (row) => !row.matches('script, style, template, [data-list-exclude]'),
          ),
        },
      }),
    );
  }
  for (const button of layouts)
    button.addEventListener('click', () => {
      view = button.dataset.layout as string;
      layout();
      save();
    });
  body?.addEventListener('list:refresh', () => {
    index();
    render(state.filters);
    order(state.sort);
    notify();
  });

  /* Choosing several: only what is in sight can be chosen, and the bar says how many. */
  function pick(): void {
    if (!body || !picks) return;
    const ids: string[] = [];
    for (const row of rows) {
      const input = row.querySelector<HTMLInputElement>('input[data-pick]');
      if (!input) continue;
      if (row.hidden) input.checked = false;
      row.toggleAttribute('data-picked', input.checked);
      if (input.checked) ids.push(input.value);
    }
    picks.hidden = ids.length === 0;
    const count = picks.querySelector<HTMLElement>('[data-pick-count]');
    if (count)
      count.textContent = (
        (ids.length === 1 ? count.dataset.one : count.dataset.many) ?? ''
      ).replace('{n}', String(ids.length));
    body.dispatchEvent(new CustomEvent<string[]>('list:pick', { bubbles: true, detail: ids }));
  }
  if (picks) {
    body?.addEventListener('change', (event) => {
      if (event.target instanceof Element && event.target.matches('[data-pick]')) pick();
    });
    body?.addEventListener('list:render', pick);
    picks.querySelector('[data-pick-none]')?.addEventListener('click', () => {
      for (const input of body?.querySelectorAll<HTMLInputElement>('input[data-pick]') ?? [])
        input.checked = false;
      pick();
    });
  }

  const plus = root.querySelector<HTMLButtonElement>('[data-create-open]');
  const doors = root.querySelector<HTMLElement>('[data-create-menu]');
  function showDoors(open: boolean): void {
    if (!plus || !doors) return;
    doors.hidden = !open;
    plus.setAttribute('aria-expanded', String(open));
  }
  plus?.addEventListener('click', () => {
    dialog?.close();
    showMenu(false);
    showDoors(Boolean(doors?.hidden));
  });

  if (dialog && filter) {
    const checked = (): string[] =>
      options.filter((input) => input.checked).map((input) => input.value);
    const choose = (ids: string[]): void => {
      if (phone.matches && dialog.open) render(ids, true);
      else applyFilters(ids);
    };
    filter.addEventListener('click', () => {
      showMenu(false);
      if (dialog.open) {
        dialog.close();
        return;
      }
      if (phone.matches) dialog.showModal();
      else dialog.show();
      filter.setAttribute('aria-expanded', 'true');
    });
    dialog.addEventListener('change', () => choose(checked()));
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top)
        dialog.close();
    });
    find('[data-reset]').addEventListener('click', () => choose([]));
    find('[data-apply]').addEventListener('click', () => {
      applyFilters(checked());
      dialog.close();
    });
    find('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      filter.setAttribute('aria-expanded', 'false');
      render(state.filters, true);
    });
    phone.addEventListener('change', () => dialog.close());
  }
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Node)) return;
    if (!plus?.contains(event.target) && !doors?.contains(event.target)) showDoors(false);
    if (!sort.contains(event.target) && !menu.contains(event.target)) showMenu(false);
    if (dialog?.open && !filter?.contains(event.target) && !dialog.contains(event.target))
      dialog.close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (doors && !doors.hidden) {
      showDoors(false);
      plus?.focus();
    }
    if (!menu.hidden) {
      showMenu(false);
      sort.focus();
    }
    if (dialog?.open) {
      dialog.close();
      filter?.focus();
    }
  });
  layout();
  render(state.filters);
  order(state.sort);
  notify();
  root.hidden = false;
  if (location.hash === `#${box.id}`) box.focus();
}

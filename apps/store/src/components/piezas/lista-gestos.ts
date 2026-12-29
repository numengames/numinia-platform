/** The presses on a card or a row of a shared list, and the column names a filter changes. */

/** The columns that are called something else while one filter alone is on (`Column.names`). */
function nameColumns(frame: HTMLElement): void {
  const list = frame.querySelector<HTMLElement>(':scope > .pz-lista');
  const head = frame.querySelector<HTMLElement>(':scope > .lista-cabecera');
  if (!list || !head) return;
  const columns = JSON.parse(frame.dataset.columnNames ?? '[]') as {
    at: number;
    label: string;
    names: Record<string, string>;
  }[];
  const paint = (filters: readonly string[]): void => {
    const only = filters.length === 1 ? filters[0] : undefined;
    for (const { at, label, names } of columns) {
      const cell = head.children[at];
      if (!(cell instanceof HTMLElement)) continue;
      const name = (only === undefined ? undefined : names[only]) ?? label;
      cell.textContent = name;
      if (cell.dataset.ayuda)
        cell.dataset.ayuda = (frame.dataset.sortBy ?? '').replace('{c}', () => name.toLowerCase());
    }
  };
  list.addEventListener('list:render', (event) =>
    paint((event as CustomEvent<{ filters: readonly string[] }>).detail.filters),
  );
  // The engine may have drawn the list before this ran: the address says the same.
  paint(new URLSearchParams(location.search).getAll('filter'));
}

function press(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  const action = target?.closest<HTMLElement>('[data-action-id]');
  const row = action?.closest<HTMLElement>('.pz-item');
  if (action && row)
    row.dispatchEvent(
      new CustomEvent('list:action', {
        bubbles: true,
        detail: { action: action.dataset.actionId, id: row.dataset.id },
      }),
    );
  const name = target?.closest<HTMLElement>('[data-cat-abrir]');
  const card = name?.closest<HTMLElement>('[data-pz-carta]');
  if (!name || !card || target?.closest('[data-bj-girar]')) return;
  event.preventDefault();
  const href = card.dataset.href;
  if (!href)
    name.closest('[data-bj-lado]')?.querySelector<HTMLElement>('[data-bj-esquina="sd"]')?.click();
  else if (event.metaKey || event.ctrlKey || event.shiftKey || /^https?:/.test(href))
    window.open(href, '_blank', 'noopener');
  else location.assign(href);
}

// Islands reach this file too, and an island's module also loads on the server: no page there.
if (typeof document !== 'undefined') {
  for (const frame of document.querySelectorAll<HTMLElement>('.pz-marco[data-column-names]'))
    nameColumns(frame);
  document.addEventListener('click', press);
}

export {};

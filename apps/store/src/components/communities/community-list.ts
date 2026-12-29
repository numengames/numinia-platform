/** Re-index late community overlays and role wrappers without replacing the
 * toolbar's URL state, sort or current view. Scope before counting facets. */
export function mountCommunityList(): void {
  const grid = document.getElementById('communities');
  const bar = document.querySelector<HTMLElement>('[data-list-toolbar="communities"]');
  if (!grid || !bar) return;
  const own = grid.dataset.own === 'mine';
  const empty = document.querySelector<HTMLElement>('[data-own-empty]');
  const none = document.getElementById('none');
  const text = none?.querySelector('[data-none-text]');
  const coming = JSON.parse(
    document.querySelector('[data-own-coming]')?.textContent ?? '{}',
  ) as Record<string, number>;
  const put = (key: string, n: number): void => {
    const figure = document.querySelector(`[data-figure="${key}"]`);
    if (figure) figure.textContent = String(n);
  };
  grid.addEventListener('list:render', (event) => {
    const { rows, query } = (event as CustomEvent<{ rows: HTMLElement[]; query: string }>).detail;
    if (none && text) {
      none.hidden = !query.trim() || !rows.length || rows.some((row) => !row.hidden);
      if (!none.hidden)
        text.textContent = (none.dataset.template ?? '').replace('{q}', () => query.trim());
    }
  });
  const refresh = (): void => {
    const ids: string[] = [];
    const places = new Set<string>();
    for (const card of grid.querySelectorAll<HTMLElement>('[data-community]')) {
      const wrapper = card.closest<HTMLElement>('.celda-tuya');
      const row = wrapper ?? card;
      if (wrapper) card.hidden = false;
      row.toggleAttribute('data-list-exclude', own && !wrapper);
      if (own && !wrapper) continue;
      ids.push(card.dataset.community ?? '');
      const tokens = (card.dataset.places ?? '').split(' ').filter(Boolean);
      for (const place of tokens) places.add(place);
      if (wrapper?.dataset.mine) tokens.push(wrapper.dataset.mine);
      row.dataset.filters = tokens.join(' ');
      row.dataset.searchText = card.dataset.search ?? '';
    }
    const ready = !own || grid.hasAttribute('data-own-ready');
    if (empty) empty.hidden = !ready || ids.length !== 0;
    if (ready) {
      put('communities', ids.length);
      put('places', [...places].filter((place) => place !== 'tba').length);
      if (own) {
        put(
          'coming',
          ids.reduce((n, id) => n + (coming[id] ?? 0), 0),
        );
        document.dispatchEvent(new CustomEvent('discover:only', { detail: { ids } }));
      }
    }
    // The overlay can introduce places not present in the static register.
    for (const opt of bar.querySelectorAll<HTMLInputElement>(
      'fieldset:not([data-session-in]) input',
    )) {
      if (opt.parentElement) opt.parentElement.hidden = !places.has(opt.value);
    }
    grid.dispatchEvent(new Event('list:refresh'));
  };
  document.addEventListener('communities:changed', refresh);
  refresh();
}

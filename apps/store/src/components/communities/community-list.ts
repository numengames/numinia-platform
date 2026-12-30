import { keepListReturn } from '../../scripts/list-return';

/** Re-index late community overlays and role wrappers without replacing the
 * toolbar's URL state, sort or current view. */
export function mountCommunityList(): void {
  const grid = document.getElementById('communities');
  const bar = document.querySelector<HTMLElement>('[data-list-toolbar="communities"]');
  if (!grid || !bar) return;
  // The search shortcut (#q) otherwise takes focus again on Back.
  keepListReturn(grid, {
    idOf: (target) => {
      const link = target.closest('[data-cat-abrir], [data-com-fila]');
      const card = link?.closest<HTMLElement>('[data-com-carta]');
      if (!card?.dataset.community || !card.dataset.comHref?.startsWith('/')) return null;
      return card.dataset.community;
    },
    find: (id) =>
      grid
        .querySelector(`[data-com-carta][data-community="${CSS.escape(id)}"]`)
        ?.querySelector<HTMLElement>(
          grid.dataset.view === 'list' ? '[data-com-fila]' : '.bj-anverso .bj-nombre',
        ),
    // Membership and the register can arrive after pageshow and move cards.
    changes: ['communities:changed'],
  });
  const access = document.querySelector<HTMLTemplateElement>('[data-access-icon]')?.content;
  const refresh = (): void => {
    const places = new Set<string>();
    for (const card of grid.querySelectorAll<HTMLElement>('[data-community]')) {
      const tokens = (card.dataset.places ?? '').split(' ').filter(Boolean);
      for (const place of tokens) places.add(place);
      if (card.dataset.mine) tokens.push(card.dataset.mine);
      // The Oracle's late register overrides the build's publication flag.
      const privateCard =
        card.dataset.state === 'prepared' ||
        (card.dataset.state !== 'published' && card.dataset.visibility === 'house');
      // One of yours the city does not list says nothing of its access.
      const known = card.dataset.accessPublic !== undefined;
      if (known) tokens.push(privateCard ? 'prepared' : 'published');
      const word = privateCard ? card.dataset.accessHouse : card.dataset.accessPublic;
      const cell = card.querySelector('[data-f="access"]');
      if (cell && word) {
        cell.textContent = word;
        card.dataset.sortAccess = word;
      }
      const seal = card.querySelector('.bj-anverso .bj-pie .bj-sello');
      const icon = access?.querySelector(`[data-privacy="${privateCard ? 'private' : 'public'}"]`);
      if (seal && icon && known) {
        seal.removeAttribute('aria-hidden');
        if (
          seal.firstElementChild?.getAttribute('data-privacy') !== icon.getAttribute('data-privacy')
        ) {
          const focused = seal.contains(document.activeElement);
          seal.replaceChildren(icon.cloneNode(true));
          if (focused)
            seal.querySelector<HTMLElement>('[data-privacy]')?.focus({ preventScroll: true });
        }
      }
      card.dataset.filters = tokens.join(' ');
      card.dataset.searchText = card.dataset.search ?? '';
    }
    // The overlay can introduce places not present in the static register.
    for (const opt of bar.querySelectorAll<HTMLInputElement>(
      'fieldset:not([data-session-in], [data-session-ranks]) input',
    )) {
      if (opt.parentElement) opt.parentElement.hidden = !places.has(opt.value);
    }
    grid.dispatchEvent(new Event('list:refresh'));
  };
  document.addEventListener('communities:changed', refresh);
  refresh();
}

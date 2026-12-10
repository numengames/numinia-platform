/**
 * The name a community wears in the site's own chrome — the menu's heading and
 * the path above the page — follows a rename at once, without a build: the
 * overlay (overlay-client.ts) sets it from the till's card on load, and the
 * cover's editor (face-edit-client.ts) sets it the moment a save comes back.
 * Only a menu that belongs to that community is touched: the one a cover carries,
 * and the panel's (its settings are the community's own).
 */
export function renameMenu(community: string, name: string): void {
  const own = [...document.querySelectorAll<HTMLElement>('[data-place-menu]')].some(
    (menu) => menu.dataset['community'] === community || menu.hasAttribute('data-managing'),
  );
  if (!own) return;
  for (const slot of document.querySelectorAll<HTMLElement>(
    '[data-menu-name], [data-miga-place]',
  )) {
    slot.textContent = name;
  }
}

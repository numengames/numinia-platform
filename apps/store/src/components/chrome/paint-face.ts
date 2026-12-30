import { formatBalance, loadFace, panelLink } from '../../lib/face-menu';

/** The face menu already has its links. Enrich them only on first opening. */
export async function paintFace(menu: HTMLElement): Promise<void> {
  const all = (selector: string): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>(selector),
  ];
  const face = await loadFace((input, init) => fetch(input, init));
  if (face.name) {
    all('[data-face-name]').forEach((name) => {
      // The published name replaces the short wallet (and the session reader stops repainting it).
      name.removeAttribute('data-session-short');
      name.classList.remove('mono');
      name.textContent = face.name;
    });
  }
  if (face.face) {
    all('img[data-face-img]').forEach((img) => {
      (img as HTMLImageElement).src = face.face ?? '';
      img.hidden = false;
    });
  }
  if (face.balanceCents !== null) {
    all('[data-face-balance]').forEach((figure) => {
      figure.textContent = formatBalance(face.balanceCents ?? 0, figure.dataset['locale'] ?? 'es');
      figure.hidden = false;
    });
  }
  const door = menu.querySelector<HTMLAnchorElement>('[data-face-panels-door]');
  const row = menu.querySelector<HTMLTemplateElement>('template[data-face-panel]');
  if (!door || !row || face.panels.length === 0) return;
  const base = door.getAttribute('href') ?? '';
  face.panels.forEach((panel) => {
    const link = row.content.cloneNode(true) as DocumentFragment;
    const anchor = link.querySelector('a');
    const label = link.querySelector('span');
    if (!anchor || !label) return;
    anchor.href = panelLink(base, panel.id);
    label.textContent = panel.name;
    door.before(link);
  });
  const heading = menu.querySelector<HTMLElement>('[data-face-panels-label]');
  if (heading) heading.hidden = false;
  door.hidden = true;
}

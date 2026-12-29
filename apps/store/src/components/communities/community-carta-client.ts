/**
 * La Carta V1 de comunidad en el navegador: lo que hace falta para que las cartas dinámicas (la del
 * overlay del casa y las de «Tuyas» que el registro no tiene) usen la MISMA carta que pinta el servidor
 * (CommunityCartaV1.astro): se clona su plantilla y se le escriben los datos reales encima. Sin framework.
 */
import { monogram } from '../../lib/communities';
import { nameCard, typeCard } from '../../lib/deck-words';
import { notaBreve, resumenBreve } from './community-carta-frase';

export interface CartaCampos {
  readonly name?: string | undefined;
  readonly kind?: string | undefined;
  readonly summary?: string | undefined;
  readonly does?: string | undefined;
  readonly places?: string | undefined;
  readonly href?: string | undefined;
  /** An address of the community's own logo; `null` = no logo (initials). `undefined` = leave as is. */
  readonly logo?: string | null | undefined;
}

export const esCarta = (el: Element): el is HTMLElement =>
  el instanceof HTMLElement && el.hasAttribute('data-com-carta');

const text = (root: ParentNode, selector: string, value: string): void => {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(selector))) el.textContent = value;
};

/** Keep the template's fixed era but give each frame its own SVG references. */
export function clonarCarta(template: HTMLTemplateElement, key: string): HTMLElement | null {
  const clone = template.content.firstElementChild?.cloneNode(true);
  if (!(clone instanceof HTMLElement)) return null;
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '');
  for (const el of Array.from(clone.querySelectorAll<Element>('[id^="bj-q-"]'))) {
    const old = el.id;
    const next = `${old}-${safe}`;
    el.id = next;
    for (const use of Array.from(clone.querySelectorAll<Element>('use'))) {
      if (use.getAttribute('href') === `#${old}`) use.setAttribute('href', `#${next}`);
      if (use.getAttribute('xlink:href') === `#${old}`) use.setAttribute('xlink:href', `#${next}`);
    }
  }
  const card = clone.querySelector<HTMLElement>('[data-bj-carta]');
  if (card) card.dataset['bjCarta'] = `com-${safe}`;
  return clone;
}

/** Writes real data over a Carta V1 of a community (its two faces, its row and its link). */
export function pintarCarta(root: HTMLElement, f: CartaCampos): void {
  if (f.name !== undefined) {
    root.dataset['sortName'] = f.name;
    text(root, '.bj-anverso .bj-nombre > span', f.name);
    text(root, '[data-f="name"]', f.name);
    nameCard(root, f.name);
    root.style.setProperty(
      '--com-ini',
      JSON.stringify(monogram(f.name).replace(/[^\p{L}\p{N}·]/gu, '')),
    );
  }
  if (f.kind !== undefined) {
    text(root, '.bj-reverso .bj-nombre > span', f.kind);
    typeCard(root, f.kind);
  }
  // Same short sentence as the server's card; the full text stays where the community is read.
  if (f.summary !== undefined)
    text(root, '.bj-anverso .bj-texto .bj-clamp', resumenBreve(f.summary));
  if (f.does !== undefined) text(root, '.bj-reverso .bj-frase .bj-clamp', notaBreve(f.does));
  if (f.places !== undefined) {
    root.dataset['sortPlace'] = f.places;
    text(root, '[data-f="place"]', f.places || '—');
    const dd = root.querySelector<HTMLElement>('.bj-reverso .bj-datos > div:not(.bj-comunidad) dd');
    if (dd) dd.textContent = f.places;
  }
  if (f.href !== undefined) {
    root.dataset['comHref'] = f.href;
    root.querySelector('[data-com-fila]')?.setAttribute('href', f.href);
  }
  if (f.logo !== undefined) {
    if (f.logo === null) {
      root.style.removeProperty('--com-logo');
      root.setAttribute('data-sin-logo', '');
    } else {
      root.style.setProperty('--com-logo', `url("${f.logo.replace(/["\\\n]/g, '')}")`);
      root.removeAttribute('data-sin-logo');
    }
  }
}

/**
 * The sphere of a community's cover wearing a logo (2026-12-04): the picture
 * a community uploaded, drawn small in the middle of the sphere's dark
 * ground. Shared by the cards' overlay (a page built before the upload) and
 * by the cover's own editor (the preview before saving). No framework.
 */

import { monogram } from '../../lib/communities';

/** Puts `src` in the sphere in place of what it drew; the shading stays. */
export function paintLogo(sphere: HTMLElement, src: string, alt: string): void {
  const picture = document.createElement('img');
  picture.src = src;
  picture.alt = alt;
  picture.width = 256;
  picture.height = 256;
  picture.decoding = 'async';
  clear(sphere);
  sphere.prepend(picture);
  sphere.classList.add('con-logo');
  sphere.classList.remove('logo-claro');
}

/** Draws the sphere without a logo: the community's initials on its dark ground. */
export function paintMonogram(sphere: HTMLElement, name: string): void {
  const initials = document.createElement('b');
  initials.setAttribute('aria-hidden', 'true');
  initials.textContent = monogram(name);
  clear(sphere);
  sphere.prepend(initials);
  sphere.classList.remove('con-logo', 'logo-claro');
}

/** What the sphere draws of itself — picture, scene, initials; its 3D mark and shading are not that. */
export function drawn(sphere: HTMLElement): readonly Element[] {
  return Array.from(sphere.children).filter(
    (child) =>
      child instanceof HTMLImageElement ||
      child.classList.contains('arte') ||
      child.tagName === 'B',
  );
}

/** Puts back what a sphere drew before a logo or the initials took its place. */
export function restore(sphere: HTMLElement, before: readonly Element[], className: string): void {
  clear(sphere);
  sphere.prepend(...before);
  sphere.className = className;
}

function clear(sphere: HTMLElement): void {
  for (const old of drawn(sphere)) old.remove();
}

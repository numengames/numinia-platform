/**
 * The platform's one card (chrome/Card.astro, styles/card.css), built in the
 * browser: the same parts in the same order as a card a page is built with —
 * picture (the state over it), what it is, name, one fact with its icon, text,
 * and the foot (a live fact on the left, one action on the right). A room
 * whose list a script draws uses this, never a card of its own, so a change
 * to the card reaches every list at once. Each part is optional where the
 * card allows it; a kind that needs a new part adds it here, for everyone.
 */

import { monogram } from '../lib/communities';

type Part = string | Node;

export interface CardParts {
  /** The kind's own classes (`srv`, `com`…), after `tarjeta pieza`. */
  readonly classes?: string;
  /** list — the lists' size; short — no text, the name on one line. */
  readonly size?: 'list' | 'short';
  /** The picture: cardCover() or the kind's own drawing. None: the card starts at its body. */
  readonly cover?: Node | null;
  /** The state, laid over the picture. */
  readonly marks?: readonly Node[];
  readonly kind: readonly Part[];
  /** The name: a link stretched over the card (cardLink), or plain words when the card itself is the link. */
  readonly name: Part;
  readonly factIcon: Node;
  readonly fact: Part;
  readonly text?: string | undefined;
  /** The foot's live fact (an icon and its words), on the left. */
  readonly foot?: readonly Part[];
  /** The foot's one action, on the right. */
  readonly act?: Node | null;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** An icon of the house, cloned from a `<template data-card-icon="…">` the page carries: a script draws none of its own. */
export function cardIcon(name: string): Node {
  const mould = document.querySelector<HTMLTemplateElement>(`template[data-card-icon="${name}"]`);
  return mould ? mould.content.cloneNode(true) : document.createTextNode('');
}

/** A card's picture: the image when there is one, else the thing's initials on the house's ground. */
export function cardCover(src: string | null | undefined, name: string): HTMLElement {
  const box = el('div', src ? 'pieza-portada' : 'pieza-portada sin-foto');
  if (src) {
    const img = el('img', '');
    img.src = src;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    box.append(img);
  } else {
    const letters = el('b', '', monogram(name));
    letters.setAttribute('aria-hidden', 'true');
    box.append(letters);
  }
  return box;
}

/** The name as the card's link: stretched over the whole card, so whatever else is pressed sits over it. */
export function cardLink(name: string, href: string, metric: string): HTMLAnchorElement {
  const link = el('a', 'pieza-enlace', name);
  link.href = href;
  link.dataset.metric = metric;
  return link;
}

export function buildCard(p: CardParts): HTMLElement {
  const card = el(
    'article',
    `tarjeta pieza ${p.size === 'short' ? 'corta ' : ''}${p.classes ?? ''}`.trim(),
  );
  if (p.cover) card.append(p.cover);
  if (p.marks && p.marks.length > 0) {
    const marks = el('span', 'fila marcas');
    marks.append(...p.marks);
    card.append(marks);
  }
  const body = el('div', 'cuerpo');
  const kind = el('span', 'tipo');
  kind.append(...p.kind);
  const name = el('h3', 'nombre');
  name.append(p.name);
  const fact = el('span', 'dato');
  const factWords = el('span', '');
  factWords.append(p.fact);
  fact.append(p.factIcon, factWords);
  body.append(kind, name, fact);
  if (p.text !== undefined) body.append(el('p', 'desc', p.text));
  const foot = el('span', 'pie');
  const live = el('span', 'pie-vivo');
  live.append(...(p.foot ?? []));
  foot.append(live);
  if (p.act) foot.append(p.act);
  body.append(foot);
  card.append(body);
  return card;
}

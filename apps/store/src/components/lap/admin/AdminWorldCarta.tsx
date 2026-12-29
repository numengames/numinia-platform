/**
 * The city's world card (CartaBaraja.astro) in the worlds room. The page carries one blank card in a
 * `<template>`; each row gets a copy, filled in the browser with what the gated read said about it, so no
 * world is ever written into the page itself. The copy is made once per world: new facts are written over
 * it and it keeps its turn and its focus.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** What the blank card says where a row has yet to write. */
export const BLANK = '—';

interface Props {
  readonly id: string;
  readonly name: string;
  readonly cover: string | null;
  readonly openLabel: string;
  readonly expanded: boolean;
  readonly owner: string;
  readonly server: string;
  readonly inside: string;
  /** The line of both sides. */
  readonly address: string;
  /** The rows of the back, in the order the blank card has them. */
  readonly facts: readonly string[];
  readonly onOpen: () => void;
  /** Laid over the picture: the state and the door. */
  readonly children: ReactNode;
}

const setText = (node: Element | null | undefined, value: string): void => {
  if (node && node.textContent !== value) node.textContent = value;
};

/** A figure keeps its icon and its label (the blank card's); its value and its tooltip follow the row. */
function setFact(node: HTMLElement | null | undefined, value: string): void {
  if (!node) return;
  node.dataset.label ??= (node.getAttribute('aria-label') ?? '').replace(`: ${BLANK}`, '');
  const said = `${node.dataset.label}: ${value}`;
  setText(node.querySelector('b'), value);
  node.setAttribute('aria-label', said);
  node.setAttribute('data-bj-ayuda', said);
}

/** A copy of the blank card with ids of its own: its frame is drawn by reference. */
function copyOf(template: HTMLTemplateElement, id: string): HTMLElement | null {
  const copy = document.importNode(template.content, true);
  for (const shape of copy.querySelectorAll('[id^="bj-q-"]')) {
    const old = shape.id;
    shape.id = `${old}-${id}`;
    for (const use of copy.querySelectorAll(`use[href="#${CSS.escape(old)}"]`)) {
      use.setAttribute('href', `#${shape.id}`);
    }
  }
  const card = copy.querySelector<HTMLElement>('[data-bj-carta]');
  if (card === null) return null;
  card.dataset.bjCarta = `admin-${id}`;
  // Its era is fixed by its name: a card that is drawn again does not change its border.
  card.dataset.bjMontada = '1';
  card.dataset.bjEra = String(id.length % 3);
  for (const button of card.querySelectorAll('.bj-nombre')) {
    button.removeAttribute('data-cat-abrir');
    button.setAttribute('data-metric', 'worlds-sheet-open');
  }
  return card;
}

export function AdminWorldCarta(props: Props) {
  const { id, name, cover, openLabel, expanded, owner, server, inside, address, facts } = props;
  const root = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const template = document.querySelector<HTMLTemplateElement>('template[data-admin-carta]');
    const card = template === null ? null : copyOf(template, id);
    const host = root.current;
    if (card === null || host === null) return;
    const slot = document.createElement('div');
    slot.className = 'carta-encima';
    card.querySelector('.bj-anverso .bj-arte')?.append(slot);
    host.replaceChildren(card);
    setOver(slot);
    return () => host.replaceChildren();
  }, [id]);

  useLayoutEffect(() => {
    const host = root.current;
    if (host === null) return;
    const front = host.querySelector('.bj-anverso');
    const back = host.querySelector('.bj-reverso');
    front?.setAttribute('aria-label', name);
    back?.setAttribute('aria-label', name);
    for (const button of host.querySelectorAll('.bj-nombre')) {
      button.setAttribute('aria-label', openLabel);
      button.setAttribute('aria-expanded', String(expanded));
    }
    setText(front?.querySelector('.bj-nombre span'), name);
    setFact(front?.querySelector<HTMLElement>('.bj-tira .bj-dato'), owner);
    setFact(front?.querySelector<HTMLElement>('.bj-pie .bj-dato:first-child'), server);
    setFact(front?.querySelector<HTMLElement>('.bj-pie .bj-dato:last-child'), inside);
    setText(front?.querySelector('.bj-clamp'), address);
    setText(back?.querySelector('.bj-clamp'), address);
    const rows = back?.querySelectorAll('.bj-datos dd') ?? [];
    facts.forEach((value, index) => setText(rows[index], value));
  });

  useLayoutEffect(() => {
    const art = root.current?.querySelector('.bj-anverso .bj-arte');
    if (!art || cover === null) return;
    const picture = new Image();
    picture.alt = '';
    picture.loading = 'lazy';
    picture.onerror = () => picture.remove();
    picture.src = cover;
    art.prepend(picture);
    return () => picture.remove();
  }, [cover, id]);

  return (
    <div
      onClick={({ target }) => {
        if (target instanceof Element && target.closest('.bj-nombre')) props.onOpen();
      }}
    >
      <div ref={root} />
      {over !== null && createPortal(props.children, over)}
    </div>
  );
}

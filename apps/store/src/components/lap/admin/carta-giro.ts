/**
 * The behaviour of every Carta V1 (CartaBaraja.astro): its era, its turn and its help. One listener for the whole page.
 * A page that carries the card only inside a `<template>` imports this from a script of its own, outside the
 * template: the card's own script is inert in there, and its cards would never turn.
 */
import './carta-baraja-ayuda.css';
// The help is for a pointer or the keyboard already there: it is fetched apart.
void import('./baraja-ayuda');
/* Only cards without a fixed era need a random draw. */
const ERAS = ['0', '1', '2'] as const;
export const montar = (): void => {
  document.querySelectorAll<HTMLElement>('[data-bj-carta]:not([data-bj-montada])').forEach((c) => {
    c.dataset.bjEra = ERAS[Math.floor(Math.random() * ERAS.length)] ?? '0';
    c.dataset.bjMontada = '1';
  });
};
montar();

const lado = (carta: HTMLElement, cual: 'anverso' | 'reverso'): HTMLElement | null =>
  carta.querySelector<HTMLElement>(`[data-bj-lado="${cual}"]`);

/** Marks the face in sight: the other is inert (no focus, not read) though still in the DOM. */
const poner = (carta: HTMLElement, cara: 'anverso' | 'reverso'): void => {
  carta.dataset.bjCara = cara;
  lado(carta, cara)?.removeAttribute('inert');
  lado(carta, cara === 'anverso' ? 'reverso' : 'anverso')?.setAttribute('inert', '');
};

/* One listener for every card: the turn does not open the detail and the detail does not turn. */
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const boton = t.closest<HTMLElement>('[data-bj-girar]');
  const carta = boton?.closest<HTMLElement>('[data-bj-carta]');
  if (!boton || !carta) return;
  const hacia = carta.dataset.bjCara === 'reverso' ? 'anverso' : 'reverso';
  const y = window.scrollY;
  poner(carta, hacia);
  lado(carta, hacia)
    ?.querySelector<HTMLElement>('[data-bj-esquina="sd"]')
    ?.focus({ preventScroll: true });
  /* Turning never moves the page: if the browser scrolled it when focus changed, it is put back. */
  if (window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });
});

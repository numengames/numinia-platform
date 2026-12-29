/**
 * The skeleton of a list or a sheet for a script (lib/esqueleto.ts,
 * components/chrome/esqueleto.css): `esperar()` drops the grey shape in
 * before a slot the script is about to fill; `fin()` takes it away — at once
 * when the answer came before the shape showed, else when it has been seen for
 * 500 ms — and the script then draws the real thing in the same place.
 *
 *   const espera = esperar(list, { forma: 'tarjetas', tarjeta: 'wide' }, 'Cargando…');
 *   const data = await load();
 *   await espera.fin();
 *   list.replaceChildren(...rows(data));   // a failure or an empty answer: the same, with its message
 */

import { aguantaRestante, esqueletoMarkup, type Opciones } from '../lib/esqueleto';
import { TIEMPOS } from '../lib/tx-tiempos';
import '../styles/card.css';
import '../components/chrome/esqueleto.css';

/** Longer than the last row's turn and its fade (tx-controles.css): then the mark goes. */
const LLEGA_MS = TIEMPOS.lista.marca;

export interface Espera {
  /** Resolves when the skeleton is gone (it stays until it owes nothing). */
  fin(): Promise<void>;
}

/** `lugar`: before the slot (default: the slot is a list a script refills) or inside it. */
export function esperar(
  slot: Element,
  shape: Opciones,
  label: string,
  lugar: 'antes' | 'dentro' = 'antes',
): Espera {
  const desde = performance.now();
  const root = document.createElement('div');
  root.className = `esq esq-${shape.forma}`;
  root.setAttribute('role', 'status');
  root.setAttribute('aria-busy', 'true');
  root.dataset['esqueleto'] = shape.forma;
  const sr = document.createElement('span');
  sr.className = 'esq-sr';
  sr.textContent = label;
  const forma = document.createElement('div');
  forma.className = 'esq-forma';
  forma.setAttribute('aria-hidden', 'true');
  // Fixed classes only (esqueletoMarkup holds no data); the words go in as text.
  forma.innerHTML = esqueletoMarkup(shape);
  const nota = document.createElement('span');
  nota.className = 'esq-nota';
  nota.setAttribute('aria-hidden', 'true');
  nota.textContent = label;
  root.append(sr, forma, nota);
  if (lugar === 'antes') slot.before(root);
  else slot.prepend(root);
  let gone = false;
  return {
    fin: async () => {
      if (gone) return;
      gone = true;
      const resto = aguantaRestante(performance.now() - desde);
      if (resto > 0) await new Promise<void>((done) => setTimeout(done, resto));
      root.remove();
      // The caller draws right after this: what it puts in the slot fades in, row after row.
      // The mark goes away so that a later re-sort of the same rows does not replay it.
      slot.setAttribute('data-llega', '');
      setTimeout(() => slot.removeAttribute('data-llega'), LLEGA_MS);
    },
  };
}

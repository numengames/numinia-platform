/**
 * The skeletons of lists and sheets (catalogue of the workshop tab
 * «Transiciones», cards «Esqueleto de lista» and «Esqueleto de ficha»).
 *
 * One pure description of every shape, drawn by three builders that share it:
 * chrome/Esqueleto.tsx (an island), scripts/esqueleto-dom.ts (a script) and
 * chrome/Esqueleto.astro (a page). The rules of the wait:
 *   - under 300 ms nothing shows (the skeleton is mounted at once, invisible,
 *     so the hole is already reserved and nothing jumps);
 *   - from 300 ms the grey shape fades in and stays at least 500 ms;
 *   - from 3 s the words of the wait («Cargando…») show over it.
 * The markup holds no data of a person: only fixed classes. The words are set
 * apart, as text.
 */

import { TIEMPOS } from './tx-tiempos';

export const ESQ_DELAY_MS = TIEMPOS.espera.umbral;
export const ESQ_MIN_MS = TIEMPOS.espera.minimo;
export const ESQ_NOTE_MS = TIEMPOS.espera.aviso;

/** tarjetas — cards of the list's grid; filas — rows with a face; tabla — a table; ficha — a sheet (sphere, title, lines); bloque — one section of a sheet; panel — figures and a block; texto — a page of text. */
export type Forma = 'tarjetas' | 'filas' | 'tabla' | 'ficha' | 'bloque' | 'panel' | 'texto';
/** The card's picture (card.css data-cover): 16:9, 4:3 or square. */
export type Tarjeta = 'wide' | 'photo' | 'square';

export interface Opciones {
  readonly forma: Forma;
  /** How many cards, rows or lines. */
  readonly n?: number;
  readonly tarjeta?: Tarjeta;
  /** Cards: the short card (card.css `corta`): the picture, no text. */
  readonly corta?: boolean;
  /** Rows: a round face before the lines (people) or none (plain lines). */
  readonly cara?: boolean;
}

/** How many pieces each shape draws when the caller does not say. */
export const POR_DEFECTO: Readonly<Record<Forma, number>> = {
  tarjetas: 6,
  filas: 5,
  tabla: 6,
  ficha: 1,
  bloque: 3,
  panel: 3,
  texto: 6,
};
export const FORMAS = Object.keys(POR_DEFECTO) as readonly Forma[];

const WIDTHS = ['w80', 'w60', 'w90', 'w70', 'w50', 'w85'] as const;
const bar = (i: number, extra = ''): string =>
  `<i class="esq-b ${WIDTHS[i % WIDTHS.length]}${extra}"></i>`;
const repeat = (n: number, make: (i: number) => string): string =>
  Array.from({ length: Math.max(1, Math.floor(n)) }, (_, i) => make(i)).join('');

function tarjeta(shape: Tarjeta, short: boolean, i: number): string {
  const cover = '<div class="pieza-portada esq-b esq-portada"></div>';
  const text = short
    ? ''
    : `<p class="desc">${bar(i + 2)}<br />${bar(i + 4)}<br />${bar(i + 1)}</p>`;
  const data = shape === 'wide' ? '' : ` data-cover="${shape}"`;
  return (
    `<div class="tarjeta pieza esq-tarjeta${short ? ' corta' : ''}"${data}>${cover}` +
    `<div class="cuerpo"><span class="tipo">${bar(4)}</span>` +
    `<h3 class="nombre">${bar(i)}</h3>` +
    `<span class="dato"><i class="esq-b esq-icono"></i><span>${bar(3)}</span></span>${text}` +
    `<span class="pie"><span class="pie-vivo">${bar(1)}</span></span></div></div>`
  );
}

/** The skeleton of one shape, as markup of fixed classes (no data inside). */
export function esqueletoMarkup(o: Opciones): string {
  const n = o.n ?? POR_DEFECTO[o.forma];
  switch (o.forma) {
    case 'tarjetas':
      return `<div class="rejilla esq-rejilla">${repeat(n, (i) => tarjeta(o.tarjeta ?? 'wide', o.corta === true, i))}</div>`;
    case 'filas':
      return `<div class="esq-filas">${repeat(
        n,
        (i) =>
          `<div class="esq-fila">${o.cara === false ? '' : '<i class="esq-b esq-cara"></i>'}<div>${bar(i)}${bar(i + 4, ' esq-corta')}</div></div>`,
      )}</div>`;
    case 'tabla':
      return `<div class="esq-tabla"><div class="esq-fila-tabla esq-cabeza">${bar(0)}${bar(1)}${bar(2)}</div>${repeat(
        n,
        (i) => `<div class="esq-fila-tabla">${bar(i)}${bar(i + 1)}${bar(i + 3)}</div>`,
      )}</div>`;
    case 'ficha':
      return (
        '<div class="esq-ficha"><i class="esq-b esq-esfera"></i><div class="esq-ficha-texto">' +
        `<i class="esq-b esq-titulo w60"></i>${repeat(3, (i) => bar(i, ' esq-linea'))}<i class="esq-b esq-boton"></i></div></div>`
      );
    case 'bloque':
      return `<div class="esq-bloque"><i class="esq-b esq-titulo w40"></i>${repeat(n, (i) => bar(i, ' esq-linea'))}</div>`;
    case 'panel':
      return `<div class="esq-panel"><div class="esq-cifras">${repeat(
        n,
        () =>
          '<div class="esq-cifra"><i class="esq-b esq-numero"></i><i class="esq-b w50 esq-linea"></i></div>',
      )}</div><div class="esq-bloque"><i class="esq-b esq-titulo w40"></i>${repeat(3, (i) => bar(i, ' esq-linea'))}</div></div>`;
    case 'texto':
      return `<div class="esq-texto">${repeat(n, (i) => bar(i, ' esq-linea'))}</div>`;
  }
}

/**
 * How much longer a skeleton that has been waiting `elapsed` ms must stay:
 * nothing if it never showed (under 300 ms) or has had its 500 ms; else the
 * rest. `null`: it was never started.
 */
export function aguantaRestante(elapsed: number | null): number {
  if (elapsed === null || elapsed < ESQ_DELAY_MS) return 0;
  return Math.max(0, ESQ_DELAY_MS + ESQ_MIN_MS - elapsed);
}

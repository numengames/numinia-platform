/**
 * The cards' drawings (220 × 112, cropped with «slice»). They use only the era's variables
 * (--bj-sky, --bj-sun, --bj-ink, --bj-paper) and carry no colour of their own.
 */
const svg = (alt: string, cuerpo: string): string =>
  `<svg class="bj-dibujo" preserveAspectRatio="xMidYMid slice" viewBox="0 0 220 112" role="img" aria-label="${alt}"><rect width="220" height="112" fill="var(--bj-sky)"/>${cuerpo}</svg>`;

const barras = (): string => {
  const alturas = [
    10, 22, 34, 18, 44, 60, 38, 26, 52, 70, 46, 30, 16, 40, 58, 36, 20, 12, 28, 48, 64, 42, 24, 14,
  ];
  return alturas
    .map(
      (h, i) =>
        `<rect x="${14 + i * 8.4}" y="${56 - h / 2}" width="4.6" height="${h}" rx="1.2" fill="${i < 9 ? 'var(--bj-sun)' : 'var(--bj-ink)'}"/>`,
    )
    .join('');
};

import { artePiezas } from './arte-piezas';

export const ARTE: Readonly<Record<string, string>> = {
  ...artePiezas,
  islas: svg(
    'Islas flotantes unidas por puentes',
    '<circle cx="146" cy="40" r="29" fill="var(--bj-sun)"/><g stroke="var(--bj-ink)" fill="none" stroke-width=".65"><path d="M0 25h75m-49-5h22m130 15h42M2 91h51m118 3h49M19 54q29 23 80-10m29 4q28 34 67 22M19 57q29 23 80-10m29 5q28 34 67 22"/><path d="M32 63v6m8-5v7m9-7v6m9-8v6m9-8v5m9-10v6m9-11v6m68 11v6m10-3v6m10-5v6m10-5v5"/></g><g fill="var(--bj-ink)"><path d="M0 54l16-6 27 7-14 8-8 16-6-10L0 66ZM63 46l20-5 16-8 21 5 31 8-26 13-7 12-6-6-9 25-8-16-9-5-5-12ZM166 71l23-8 31 2v12l-13 3-10 14-9-12Z"/><path d="M91 39l7-21h9l5 21zm4-23 8-7 8 7zm-14 25 4-13 4 13zm39 1 4-17 5 19zm10 2 4-12 4 12zM7 51l5-16 5 16zm180 16 5-19 6 18z"/></g><path d="M100 21h5v5h-5zM76 46h65l-45 5zM92 58l10 23 4-23-6 8z" fill="var(--bj-sun)"/>',
  ),
  astrolabio: svg(
    'Detalle del astrolabio del puerto',
    '<g stroke="var(--bj-ink)" fill="none"><circle cx="110" cy="56" r="48"/><circle cx="110" cy="56" r="42" stroke-width="5" stroke-dasharray="1 4.5"/><ellipse cx="110" cy="56" rx="88" ry="20" transform="rotate(-17 110 56)"/><path d="M12 56h196M110 2v108"/><circle cx="110" cy="56" r="31" fill="var(--bj-paper)"/><path fill="var(--bj-sun)" d="M134 25l-15 38-33 24 15-38Z"/><path fill="var(--bj-ink)" d="M134 25l-24 31-24 31 15-38Z"/><circle cx="110" cy="56" r="4" fill="var(--bj-paper)"/></g>',
  ),
  ruta: svg(
    'Camino de montaña hacia un faro con una bandera',
    '<circle cx="164" cy="34" r="22" fill="var(--bj-sun)"/><path d="M0 112V70l34-30 28 24 36-44 40 50 28-22 54 40v24Z" fill="var(--bj-ink)"/><path d="M20 106q50-30 80-8t100-48" stroke="var(--bj-sun)" stroke-width="3" stroke-dasharray="6 5" fill="none"/><path d="M98 20v34M98 20l16 6-16 6" stroke="var(--bj-paper)" stroke-width="2" fill="var(--bj-paper)"/>',
  ),
  diario: svg(
    'Diario abierto con anotaciones',
    '<path d="M24 22q43-12 86 6 43-18 86-6v74q-43-12-86 6-43-18-86-6Z" fill="var(--bj-paper)" stroke="var(--bj-ink)" stroke-width="2"/><path d="M110 28v74" stroke="var(--bj-ink)" stroke-width="2"/><g stroke="var(--bj-ink)" stroke-width="1.4"><path d="M36 42q30-6 62 4M36 54q30-6 62 4M36 66q30-6 62 4M122 46q32-10 62-4M122 58q32-10 62-4"/></g><circle cx="156" cy="74" r="9" fill="var(--bj-sun)"/>',
  ),
  retrato: svg(
    'Silueta de una persona ante un sol',
    '<circle cx="110" cy="56" r="40" fill="var(--bj-sun)"/><circle cx="110" cy="46" r="17" fill="var(--bj-ink)"/><path d="M66 112q4-36 44-36t44 36Z" fill="var(--bj-ink)"/><path d="M40 24h24M156 90h30M30 90h20M164 28h20" stroke="var(--bj-ink)" stroke-width=".8"/>',
  ),
  sello: svg(
    'Sello de miembro con una estrella',
    '<g stroke="var(--bj-ink)" fill="none"><circle cx="110" cy="56" r="46"/><circle cx="110" cy="56" r="40" stroke-width="4" stroke-dasharray="1 4"/><circle cx="110" cy="56" r="30" fill="var(--bj-paper)"/><path d="M110 32l7 17 18 1-14 11 5 18-16-10-16 10 5-18-14-11 18-1Z" fill="var(--bj-sun)"/></g>',
  ),
  linterna: svg(
    'Linterna de cobre con una llama',
    '<path d="M92 40q18-34 36 0" stroke="var(--bj-ink)" stroke-width="3" fill="none"/><path d="M84 40h52l8 16v34H76V56Z" fill="var(--bj-ink)"/><path d="M90 54h40v30H90Z" fill="var(--bj-sun)"/><path d="M110 58q9 10 0 22-9-12 0-22Z" fill="var(--bj-paper)"/><path d="M70 90h80v8H70Z" fill="var(--bj-ink)"/><g stroke="var(--bj-ink)" stroke-width=".8"><path d="M20 30h36M164 30h36M30 100h30M160 100h30"/></g>',
  ),
  plano: svg(
    'Plano de montaje con piezas separadas',
    '<g stroke="var(--bj-ink)" fill="none" stroke-width=".8"><path d="M0 28h220M0 56h220M0 84h220M40 0v112M80 0v112M120 0v112M160 0v112M200 0v112" opacity=".35"/><rect x="82" y="16" width="56" height="16" fill="var(--bj-paper)" stroke-width="1.6"/><rect x="70" y="44" width="80" height="30" fill="var(--bj-paper)" stroke-width="1.6"/><path d="M110 32v12M110 74v14" stroke-dasharray="3 3"/><circle cx="110" cy="96" r="9" fill="var(--bj-sun)" stroke-width="1.6"/></g>',
  ),
  onda: svg(
    'Onda de sonido de una grabación',
    `<path d="M10 56h200" stroke="var(--bj-ink)" stroke-width=".7"/>${barras()}`,
  ),
  carrete: svg(
    'Dos carretes de cinta',
    '<g stroke="var(--bj-ink)" fill="none" stroke-width="2"><circle cx="64" cy="56" r="32" fill="var(--bj-paper)"/><circle cx="156" cy="56" r="32" fill="var(--bj-paper)"/><circle cx="64" cy="56" r="10" fill="var(--bj-sun)"/><circle cx="156" cy="56" r="10" fill="var(--bj-sun)"/><path d="M64 24h92M64 88h92" stroke-width="1.4"/><path d="M64 46v-6M64 66v6M54 56h-6M74 56h6M156 46v-6M156 66v6M146 56h-6M166 56h6"/></g>',
  ),
};

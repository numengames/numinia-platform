import desktop from '../../../../../packages/ui/src/icons/desktop.svg?raw';
import chair from '../../../../../packages/ui/src/icons/armchair.svg?raw';
import flame from '../../../../../packages/ui/src/icons/flame.svg?raw';
import washer from '../../../../../packages/ui/src/icons/washing-machine.svg?raw';
import hammer from '../../../../../packages/ui/src/icons/hammer.svg?raw';
import box from '../../../../../packages/ui/src/icons/package.svg?raw';
import coins from '../../../../../packages/ui/src/icons/coins.svg?raw';
import { txt } from '../../lib/house-data';
import { familia, familiaDe } from '../../lib/inventario';
import type { Pieza } from './casa-hardware';

const symbols = {
  desktop,
  armchair: chair,
  flame,
  'washing-machine': washer,
  hammer,
  package: box,
  coins,
};
// The inventory schema has no photo field. Use an illustration, never a purported product photo.
const projector = `<g stroke="#243637" stroke-width="3" stroke-linejoin="round">
  <path d="M98 154v10h24v-10m127 0v10h23v-10" fill="#243637"/>
  <path d="M78 93l25-36h167l25 36" fill="#fff7e6"/>
  <rect x="77" y="91" width="219" height="65" rx="12" fill="#eddfca"/>
  <path d="M96 111h72m-72 9h72m-72 9h72m-72 9h72" stroke-linecap="round"/>
  <circle cx="240" cy="123" r="39" fill="#fff7e6"/><circle cx="240" cy="123" r="31" fill="#254b51"/>
  <circle cx="240" cy="123" r="20" fill="#66bdb5"/><circle cx="248" cy="115" r="8" fill="white" stroke="none"/>
  <path d="M125 71h18m5 0h8" stroke-linecap="round"/></g>`;

export function inventoryVisual(piece: Pieza) {
  const row = piece.inventario ?? piece.row;
  const family = familia(familiaDe(row));
  const symbol =
    piece.clase === 'compra' ? 'coins' : piece.clase === 'maquina' ? 'desktop' : family.icon;
  const drawing = /\bproyector\b/i.test(piece.name)
    ? projector
    : `<g transform="translate(136 39) scale(.47)" color="#243637">${symbols[symbol].replace(/<svg[^>]*>|<\/svg>/g, '')}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 392 206"><rect width="392" height="206" fill="#e6ece3"/><circle cx="196" cy="101" r="93" fill="#c7ded5"/><ellipse cx="196" cy="166" rx="120" ry="8" fill="#243637" opacity=".15"/>${drawing}</svg>`;
  const type = txt(row, 'tipo');
  const zone = txt(row, 'zona');
  const summary = [type || family.label, zone].filter(Boolean).join(' · ');
  return {
    image: {
      src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
      alt: `Ilustración · ${type || family.label}`,
    },
    summary,
    type,
  };
}

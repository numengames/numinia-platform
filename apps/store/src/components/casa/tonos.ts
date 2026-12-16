/** The home's colours by meaning (Tessera's own semantics). */
export type Tono =
  'salvia' | 'pino' | 'ocre' | 'terracota' | 'turquesa' | 'lavanda' | 'azul' | 'sol';

export const ESTADO_MISION: Readonly<Record<string, { label: string; tono: Tono }>> = {
  todo: { label: 'Por hacer', tono: 'ocre' },
  doing: { label: 'En marcha', tono: 'turquesa' },
  done: { label: 'Hecha', tono: 'salvia' },
  ice: { label: 'En hielo', tono: 'azul' },
};

export const TIPO_LICENCIA: Readonly<Record<string, Tono>> = {
  copyleft: 'salvia',
  permisiva: 'turquesa',
  mixta: 'lavanda',
  propietaria: 'terracota',
};

export function tonoEstado(estado: string): Tono {
  const e = estado.toLowerCase();
  if (/(activo|ok|en uso|hech|activa|done)/.test(e)) return 'salvia';
  if (/(camino|compra|marcha|doing)/.test(e)) return 'turquesa';
  if (/(pendiente|por comprar|decidido|todo|aislar|planific)/.test(e)) return 'ocre';
  if (/(retirad|baja|roto|fall|cr[ií]tic)/.test(e)) return 'terracota';
  if (/(repuesto|hielo|ice|apagad)/.test(e)) return 'azul';
  return 'pino';
}

export function tonoPrioridad(p: string): Tono {
  if (/cr[ií]tica/.test(p)) return 'terracota';
  if (/alta/.test(p)) return 'ocre';
  if (/media/.test(p)) return 'sol';
  return 'azul';
}

/** Tessera's machine colours are its palette's; the card takes the nearest name. */
export function tonoHex(hex: string): Tono {
  const map: Readonly<Record<string, Tono>> = {
    '#84a98c': 'salvia',
    '#7fb2b3': 'turquesa',
    '#6a8caf': 'azul',
    '#a7c4a0': 'salvia',
    '#c9a66b': 'ocre',
    '#d78e76': 'terracota',
    '#b08fb0': 'lavanda',
    '#e0c56e': 'sol',
    '#5c7c6e': 'pino',
    '#4a5d54': 'pino',
  };
  return map[hex.toLowerCase()] ?? 'pino';
}

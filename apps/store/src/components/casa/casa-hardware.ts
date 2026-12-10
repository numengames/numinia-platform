/**
 * A community's hardware, one piece at a time (its second level): every machine,
 * every device of the inventory and every purchase has its own page, and each page
 * gathers what the rest of the community says about that piece — what runs on it,
 * the missions and decisions that touch it, the keys it holds, what is bought for it.
 * A device of the inventory that is also a named machine is one piece, not two.
 */
import { txt, type HouseData, type HouseRow } from '../../lib/house-data';
import { slug } from './casa-lista';

export type PiezaClase = 'maquina' | 'aparato' | 'compra';

export interface Pieza {
  /** Its address under inventario/. */
  readonly id: string;
  readonly clase: PiezaClase;
  readonly name: string;
  /** The named machine's row (pantheon), the device's (inventory) or the purchase's. */
  readonly row: HouseRow;
  /** A named machine's line in the inventory, when there is one. */
  readonly inventario?: HouseRow | undefined;
}

/** Every piece of a community's hardware, each once, with its address. */
export function piezasDe(house: HouseData): readonly Pieza[] {
  const taken = new Set<string>();
  const unique = (base: string): string => {
    let id = base.slice(0, 60).replace(/-$/, '') || 'pieza';
    for (let n = 2; taken.has(id); n += 1) id = `${base.slice(0, 56)}-${n}`;
    taken.add(id);
    return id;
  };
  const machines = new Set(house.panteon.map((m) => slug(txt(m, 'alias'))));
  return [
    ...house.panteon.map((m) => ({
      id: unique(slug(txt(m, 'alias'))),
      clase: 'maquina' as const,
      name: txt(m, 'alias'),
      row: m,
      inventario: house.inventario.find((a) => slug(txt(a, 'n')) === slug(txt(m, 'alias'))),
    })),
    ...house.inventario
      .filter((a) => !machines.has(slug(txt(a, 'n'))))
      .map((a) => ({
        id: unique(slug(txt(a, 'n'))),
        clase: 'aparato' as const,
        name: txt(a, 'n'),
        row: a,
      })),
    ...house.compras.map((c) => ({
      id: unique(`compra-${slug(txt(c, 'concepto'))}`),
      clase: 'compra' as const,
      name: txt(c, 'concepto'),
      row: c,
    })),
  ];
}

/**
 * The row where a thing's own fields live (its care, its renewals): a named
 * machine keeps them on its inventory line when it has one. Purchases have none.
 */
export function filaPropia(house: HouseData, id: string): HouseRow | null {
  const pieza = piezasDe(house).find((p) => p.id === id);
  if (!pieza || pieza.clase === 'compra') return null;
  return pieza.inventario ?? pieza.row;
}

/** The address of a piece of the inventory: its machine's when it is one. */
export function piezaDeFila(piezas: readonly Pieza[], row: HouseRow): Pieza | undefined {
  return piezas.find((p) => p.row === row || p.inventario === row);
}

/** Every text field of a row, joined: what a mention is searched in. */
export const textOf = (row: HouseRow, fields: readonly string[]): string =>
  fields.map((f) => txt(row, f)).join(' \n ');

/** Does the text name the piece? Whole words, no accents, any case. */
export function names(text: string, piece: string): boolean {
  return `-${slug(text)}-`.includes(`-${slug(piece)}-`);
}

/** What the rest of the community says about one piece. */
export interface Relacion {
  readonly servicios: readonly HouseRow[];
  readonly software: readonly HouseRow[];
  readonly misiones: readonly HouseRow[];
  readonly decisiones: readonly HouseRow[];
  readonly llaves: readonly HouseRow[];
  readonly compras: readonly HouseRow[];
}

export function relacionDe(house: HouseData, pieza: Pieza): Relacion {
  const nombre = pieza.name;
  const said = (row: HouseRow, fields: readonly string[]) => names(textOf(row, fields), nombre);
  return {
    servicios: house.servicios.filter((s) => said(s, ['donde'])),
    software: house.software.filter((s) => said(s, ['donde'])),
    misiones: house.misiones.filter((m) => said(m, ['t', 'nota'])),
    decisiones: house.decisiones.filter((d) => said(d, ['t', 'dec', 'ctx', 'alt', 'coste'])),
    llaves: house.secretos.filter((s) => said(s, ['s', 'trabajo', 'maestra', 'donde', 'nota'])),
    compras:
      pieza.clase === 'compra'
        ? []
        : house.compras.filter((c) => said(c, ['concepto', 'para', 'nota'])),
  };
}

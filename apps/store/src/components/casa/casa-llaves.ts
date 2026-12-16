/**
 * A community's keys, one at a time (their second level): every secret has its own
 * page — where it works, where its master copy is kept, what it opens (machines and
 * software) and the missions and decisions about what it opens. Places only: a key's
 * value is never written anywhere in the platform.
 */
import { txt, type HouseData, type HouseRow } from '../../lib/house-data';
import { names, piezasDe, textOf, type Pieza } from './casa-hardware';
import { slug } from './casa-lista';
import { elementosDe, type Elemento } from './casa-software';
import { direcciones } from './casa-unico';

export interface Llave {
  /** Its address under llaves/. */
  readonly id: string;
  readonly name: string;
  readonly row: HouseRow;
}

export function llavesDe(house: HouseData): readonly Llave[] {
  const unique = direcciones();
  return house.secretos.map((s) => ({ id: unique(slug(txt(s, 's'))), name: txt(s, 's'), row: s }));
}

export function llaveDeFila(llaves: readonly Llave[], row: HouseRow): Llave | undefined {
  return llaves.find((l) => l.row === row);
}

export interface RelacionLlave {
  readonly maquinas: readonly Pieza[];
  readonly software: readonly Elemento[];
  /** Where its master copy is kept, when that is a machine or software of the community. */
  readonly guardan: readonly (Pieza | Elemento)[];
  readonly misiones: readonly HouseRow[];
  readonly decisiones: readonly HouseRow[];
}

const CAMPOS = ['s', 'trabajo', 'donde', 'nota'] as const;

export function relacionLlave(house: HouseData, llave: Llave): RelacionLlave {
  const texto = textOf(llave.row, CAMPOS);
  const piezas = piezasDe(house).filter((p) => p.clase !== 'compra');
  const elementos = elementosDe(house).filter((e) => e.name.length > 2);
  const maquinas = piezas.filter((p) => names(texto, p.name));
  const software = elementos.filter((e) => names(texto, e.name));
  const maestra = txt(llave.row, 'maestra');
  const guardan = [
    ...piezas.filter((p) => names(maestra, p.name) && !maquinas.includes(p)),
    ...elementos.filter(
      (e) => e.clase === 'pieza' && names(maestra, e.name) && !software.includes(e),
    ),
  ];
  // The missions and decisions about what it opens.
  const abre = [
    ...maquinas.map((m) => m.name),
    ...software.filter((e) => e.clase === 'pieza').map((e) => e.name),
  ];
  const said = (row: HouseRow, fields: readonly string[]) =>
    abre.some((n) => names(textOf(row, fields), n));
  return {
    maquinas,
    software,
    guardan,
    misiones: house.misiones.filter((m) => said(m, ['t', 'nota'])),
    decisiones: house.decisiones.filter((d) => said(d, ['t', 'dec', 'ctx', 'alt', 'coste'])),
  };
}

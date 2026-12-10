/**
 * A community's software, one thing at a time (its second level): every service it
 * serves itself and every piece that makes one possible has its own page, and each
 * page gathers what the rest of the community says about it — the piece behind a
 * service or the services a piece holds up, the machines it runs on, its licence,
 * the missions and decisions that name it, the keys that open it.
 */
import { txt, type HouseData, type HouseRow } from '../../lib/house-data';
import { names, piezasDe, textOf, type Pieza } from './casa-hardware';
import { slug } from './casa-lista';
import { direcciones } from './casa-unico';

export type ElementoClase = 'servicio' | 'pieza';

export interface Elemento {
  /** Its address under software/. */
  readonly id: string;
  readonly clase: ElementoClase;
  readonly name: string;
  readonly row: HouseRow;
}

/** Every service and every piece of a community's software, each once, with its address. */
export function elementosDe(house: HouseData): readonly Elemento[] {
  const unique = direcciones();
  return [
    ...house.servicios.map((s) => ({
      id: unique(`servicio-${slug(txt(s, 'n'))}`),
      clase: 'servicio' as const,
      name: txt(s, 'n'),
      row: s,
    })),
    ...house.software.map((p) => ({
      id: unique(slug(txt(p, 'id') || txt(p, 'n'))),
      clase: 'pieza' as const,
      name: txt(p, 'n'),
      row: p,
    })),
  ];
}

/** The page of a row of the software room (a service or a piece). */
export function elementoDeFila(
  elementos: readonly Elemento[],
  row: HouseRow,
): Elemento | undefined {
  return elementos.find((e) => e.row === row);
}

/** What the rest of the community says about one service or piece. */
export interface RelacionSoftware {
  /** For a service, the piece it runs on; for a piece, the services it holds up. */
  readonly ligados: readonly Elemento[];
  readonly maquinas: readonly Pieza[];
  readonly misiones: readonly HouseRow[];
  readonly decisiones: readonly HouseRow[];
  /** Keys that open it (they name it in their name or where they work). */
  readonly llaves: readonly HouseRow[];
  /** Keys whose master copy it keeps. */
  readonly guarda: readonly HouseRow[];
}

export function relacionSoftware(house: HouseData, elemento: Elemento): RelacionSoftware {
  const todos = elementosDe(house);
  const r = elemento.row;
  const ligados =
    elemento.clase === 'servicio'
      ? todos.filter(
          (e) =>
            e.clase === 'pieza' && txt(e.row, 'id') !== '' && txt(e.row, 'id') === txt(r, 'sw'),
        )
      : todos.filter(
          (e) =>
            e.clase === 'servicio' && txt(e.row, 'sw') !== '' && txt(e.row, 'sw') === txt(r, 'id'),
        );
  // Its names: its own, and the piece's behind a service (missions name the piece).
  const nombres = [
    elemento.name,
    ...(elemento.clase === 'servicio' ? ligados.map((l) => l.name) : []),
  ].filter((n) => n.length > 2);
  const said = (row: HouseRow, fields: readonly string[]) =>
    nombres.some((n) => names(textOf(row, fields), n));
  return {
    ligados,
    maquinas: piezasDe(house).filter((p) => p.clase !== 'compra' && names(txt(r, 'donde'), p.name)),
    misiones: house.misiones.filter((m) => said(m, ['t', 'nota'])),
    decisiones: house.decisiones.filter((d) => said(d, ['t', 'dec', 'ctx', 'alt', 'coste'])),
    llaves: house.secretos.filter((s) => said(s, ['s', 'trabajo', 'donde'])),
    guarda: house.secretos.filter(
      (s) => !said(s, ['s', 'trabajo', 'donde']) && said(s, ['maestra']),
    ),
  };
}

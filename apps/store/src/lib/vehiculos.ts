/**
 * The vehicles of a community (any community; a home fills them in its own file):
 * each one's card — kind, make and model, plate, year, fuel, its odometer readings —
 * and its care (servicing, tyres) and renewals (inspection, insurance, road tax),
 * which fall in the calendar like an inventory thing's. Pure.
 *
 * A vehicle is a row of the community's `vehiculos`. Fields, all optional but its name:
 *   tipo (see TIPOS_VEHICULO), marca, modelo, matricula, año, combustible, compania
 *   (its insurer), conductor, estado, nota, fotos: [{ src, fecha, t }],
 *   km: [{ fecha, km, nota }], cuidados and renovaciones as in lib/inventario.ts.
 * Its address among the community's things is «vehiculos/<id>».
 */
import { txt, type HouseData, type HouseRow } from './house-data';
import { TIPOS_VEHICULO, VEHICULO, idsDeAnimales, type Row } from './inventario';
import type { Foto } from './mascotas';

export type TipoVehiculo = (typeof TIPOS_VEHICULO)[number];

export interface Vehiculo {
  readonly id: string;
  readonly objeto: string;
  readonly name: string;
  readonly row: HouseRow;
}

export interface Lectura {
  readonly fecha: string;
  readonly km: number;
  readonly nota?: string;
}

export const TIPO: Readonly<Record<TipoVehiculo, string>> = {
  coche: 'Coche',
  moto: 'Moto',
  furgoneta: 'Furgoneta',
  bici: 'Bici',
  patinete: 'Patinete',
  caravana: 'Caravana',
  remolque: 'Remolque',
  barco: 'Barco',
  otro: 'Otro',
};

export function vehiculosDe(house: HouseData): readonly Vehiculo[] {
  const lista = (house.vehiculos ?? []) as readonly Row[];
  const ids = idsDeAnimales(lista);
  return lista.map((row, i) => ({
    id: ids[i]!,
    objeto: `${VEHICULO}${ids[i]!}`,
    name: txt(row, 'n'),
    row,
  }));
}

export function tipoDe(row: HouseRow): TipoVehiculo {
  const t = row['tipo'];
  return typeof t === 'string' && Object.hasOwn(TIPO, t) ? (t as TipoVehiculo) : 'otro';
}

/** Its make, model and year in one line: «Dacia Sandero · 2019». */
export function modeloLinea(row: HouseRow): string {
  const año = row['año'];
  return [
    [txt(row, 'marca'), txt(row, 'modelo')].filter(Boolean).join(' '),
    typeof año === 'number' ? String(año) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function lecturasDe(row: HouseRow): readonly Lectura[] {
  return Array.isArray(row['km'])
    ? (row['km'] as Lectura[]).filter(
        (l) => typeof l?.km === 'number' && typeof l?.fecha === 'string',
      )
    : [];
}

/** Its latest odometer reading, as «84.200 km»; nothing without one. */
export function kmLinea(row: HouseRow): string {
  const ls = lecturasDe(row);
  const l = ls[ls.length - 1];
  return l ? `${l.km.toLocaleString('es-ES')} km` : '';
}

export function fotosVehiculo(row: HouseRow): readonly Foto[] {
  return Array.isArray(row['fotos'])
    ? (row['fotos'] as Foto[]).filter((f) => typeof f?.src === 'string')
    : [];
}

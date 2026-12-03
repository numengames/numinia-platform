/**
 * The animals that live with a community (any community; a home fills them in its
 * own file): each one's card — species, colour, sex and how sure it is, its photos,
 * the history of its sex reviews — and its care, which falls in the calendar like an
 * inventory thing's. Pure: the pages, the calendar and the local writer agree.
 *
 * An animal is a row of the community's `mascotas`. Fields, all optional but its name:
 *   especie, grupo (a litter, a cage), color, sexo (macho | hembra | dudoso | sin-saber),
 *   seguridad (0–100, or a range as text: «70-75»), estadoSexo, va (who it is kept with),
 *   nacimiento, estado, porque, dudas, salud, nota,
 *   fotos: [{ src, fecha, t }], sexado: [{ fecha, hora, sexo, seguridad, nota }],
 *   cuidados and renovaciones as in lib/inventario.ts.
 * Its address among the community's things is «mascotas/<id>».
 */
import { txt, type HouseData, type HouseRow } from './house-data';
import { MASCOTA, idsDeAnimales, type Row, type Sexo } from './inventario';
import type { Tono } from '../components/casa/tonos';

export interface Foto {
  readonly src: string;
  readonly fecha?: string;
  readonly t?: string;
}

export interface Revision {
  readonly fecha: string;
  readonly hora?: string;
  readonly sexo: Sexo;
  readonly seguridad?: number | string;
  readonly nota?: string;
}

export interface Animal {
  readonly id: string;
  /** Its address for the writer and the papers. */
  readonly objeto: string;
  readonly name: string;
  readonly row: HouseRow;
}

export function animalesDe(house: HouseData): readonly Animal[] {
  const lista = (house.mascotas ?? []) as readonly Row[];
  const ids = idsDeAnimales(lista);
  return lista.map((row, i) => ({
    id: ids[i]!,
    objeto: `${MASCOTA}${ids[i]!}`,
    name: txt(row, 'n'),
    row,
  }));
}

export const SEXO: Readonly<Record<Sexo, { readonly label: string; readonly tono: Tono }>> = {
  macho: { label: 'Macho', tono: 'azul' },
  hembra: { label: 'Hembra', tono: 'lavanda' },
  dudoso: { label: 'Dudoso', tono: 'ocre' },
  'sin-saber': { label: 'Sin saber', tono: 'pino' },
};

export function sexoDe(row: HouseRow): Sexo {
  const s = row['sexo'];
  return typeof s === 'string' && Object.hasOwn(SEXO, s) ? (s as Sexo) : 'sin-saber';
}

/** «70 %», «70-75 %», or nothing. */
export function seguridadDe(v: unknown): string {
  if (typeof v === 'number' && Number.isFinite(v)) return `${v} %`;
  if (typeof v === 'string' && v.trim()) return `${v.trim().replace(/\s*%$/, '')} %`;
  return '';
}

/** Its sex with how sure: «Macho · 70 %». */
export function sexoLinea(row: HouseRow): string {
  const seg = seguridadDe(row['seguridad']);
  return [SEXO[sexoDe(row)].label, seg].filter(Boolean).join(' · ');
}

export function fotosDe(row: HouseRow): readonly Foto[] {
  return Array.isArray(row['fotos'])
    ? (row['fotos'] as Foto[]).filter((f) => typeof f?.src === 'string')
    : [];
}

export function revisionesDe(row: HouseRow): readonly Revision[] {
  return Array.isArray(row['sexado']) ? (row['sexado'] as Revision[]) : [];
}

/** Its age from its birth date, in plain words; nothing without one. */
export function edadDe(nacimiento: string, hoy: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nacimiento) || nacimiento > hoy) return '';
  const dias = Math.round(
    (Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${nacimiento}T12:00:00Z`)) / 86_400_000,
  );
  if (dias < 14) return `${dias} ${dias === 1 ? 'día' : 'días'}`;
  if (dias < 90) return `${Math.floor(dias / 7)} semanas`;
  const meses = Math.floor(dias / 30.44);
  if (meses < 24) return `${meses} meses`;
  const años = Math.floor(meses / 12);
  return `${años} años`;
}

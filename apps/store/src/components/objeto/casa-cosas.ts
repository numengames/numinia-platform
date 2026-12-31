/**
 * One thing of a home, by its address in the community's Bazaar (`<room>-<id>`).
 * Server only, behind the home's gate. A key gives places and names, never a value.
 */
import type { SupportedLocale } from '@numinia/domain';
import { BAZAR_UI } from '../../i18n/bazar';
import { OBJETO_UI } from '../../i18n/objeto';
import { txt, type HouseData, type HouseRow } from '../../lib/house-data';
import { cuidadosDe, familia, familiaDe, proximaDe } from '../../lib/inventario';
import { animalesDe, fotosDe } from '../../lib/mascotas';
import { fotosVehiculo, kmLinea, modeloLinea, vehiculosDe } from '../../lib/vehiculos';
import { piezasDe } from '../casa/casa-hardware';
import { llavesDe, relacionLlave } from '../casa/casa-llaves';
import { elementosDe } from '../casa/casa-software';
import { inventoryVisual } from '../casa/inventario-visual';
import type { PieceIcon } from '../piezas/tipos';
import type { Fact, FactGroup } from './datos';

export interface HouseThing {
  readonly name: string;
  readonly kind: string;
  readonly icon: PieceIcon;
  readonly image?: string | undefined;
  /** Its room's own page, with everything that can be done there today. */
  readonly full: string;
  readonly facts: readonly Fact[];
}

/** `home` is the community's address, ending in a slash. */
export function houseThing(
  house: HouseData,
  cosa: string,
  home: string,
  locale: SupportedLocale,
): HouseThing | undefined {
  const t = OBJETO_UI[locale];
  const k = BAZAR_UI[locale].k;
  const at = cosa.indexOf('-');
  const room = cosa.slice(0, at);
  const id = cosa.slice(at + 1);
  const fact = (
    key: string,
    label: string,
    value: string | undefined,
    group: FactGroup = 'file',
    icon: PieceIcon = 'file-text',
    href?: string,
  ): Fact => ({ id: key, label, value, group, icon, href });
  const care = (row: HouseRow) =>
    cuidadosDe(row)
      .map((c) => proximaDe(c))
      .filter((day): day is string => !!day)
      .sort()[0];
  const papers = (objeto: string) =>
    String((house.papeles ?? []).filter((p) => p.objeto === objeto).length);

  if (room === 'inv') {
    const piece = piezasDe(house).find((p) => p.id === id);
    if (!piece) return undefined;
    const row = piece.row;
    const own = piece.inventario ?? row;
    const full = `${home}inventario/${piece.id}/`;
    return {
      name: piece.name,
      kind: k[0]!,
      icon: 'cube',
      image: inventoryVisual(piece).image?.src,
      full,
      facts: [
        fact('family', t.family, familia(familiaDe(own)).label),
        fact('model', t.model, txt(own, 'modelo') || txt(row, 'pieza'), 'file', 'package'),
        fact('zone', t.zone, txt(own, 'zona'), 'use'),
        fact('purpose', t.purpose, txt(row, 'papel') || txt(row, 'rol') || txt(row, 'para'), 'use'),
        fact('state', t.state, txt(row, 'estado') || txt(own, 'estado'), 'use', 'check'),
        fact('care', t.care, care(own), 'use', 'calendar-blank', full),
        fact('papers', t.papers, papers(piece.id), 'rights', 'scroll', full),
      ],
    };
  }
  if (room === 'pet') {
    const pet = animalesDe(house).find((a) => a.id === id);
    if (!pet) return undefined;
    const row = pet.row;
    const full = `${home}mascotas/${pet.id}/`;
    const photos = fotosDe(row);
    return {
      name: pet.name,
      kind: k[6]!,
      icon: 'sparkle',
      image: photos[0]?.src,
      full,
      facts: [
        fact('species', t.species, txt(row, 'especie'), 'file', 'sparkle'),
        fact('colour', t.colour, txt(row, 'color')),
        fact('born', t.born, txt(row, 'nacimiento'), 'file', 'calendar-blank'),
        fact('state', t.state, txt(row, 'estado'), 'use', 'check'),
        fact('care', t.care, care(row), 'use', 'calendar-blank', full),
        fact('photos', t.photos, String(photos.length), 'file', 'file-text', full),
        fact('papers', t.papers, papers(pet.objeto), 'rights', 'scroll', full),
      ],
    };
  }
  if (room === 'veh') {
    const vehicle = vehiculosDe(house).find((v) => v.id === id);
    if (!vehicle) return undefined;
    const row = vehicle.row;
    const full = `${home}vehiculos/${vehicle.id}/`;
    return {
      name: vehicle.name,
      kind: k[7]!,
      icon: 'compass',
      image: fotosVehiculo(row)[0]?.src,
      full,
      facts: [
        fact('model', t.model, modeloLinea(row), 'file', 'compass'),
        fact('plate', t.plate, txt(row, 'matricula'), 'rights'),
        fact('fuel', t.fuel, txt(row, 'combustible')),
        fact('km', t.odometer, kmLinea(row), 'use'),
        fact('state', t.state, txt(row, 'estado'), 'use', 'check'),
        fact('care', t.care, care(row), 'use', 'calendar-blank', full),
        fact('papers', t.papers, papers(vehicle.objeto), 'rights', 'scroll', full),
      ],
    };
  }
  if (room === 'sw') {
    const element = elementosDe(house).find((s) => s.id === id);
    if (!element) return undefined;
    const row = element.row;
    const licence = house.licencias[txt(row, 'lic')];
    return {
      name: element.name,
      kind: k[8]!,
      icon: 'wrench',
      full: `${home}software/${element.id}/`,
      facts: [
        fact('does', t.does, txt(row, 'que') || txt(row, 'f'), 'use', 'wrench'),
        fact('runs', t.runs, txt(row, 'donde'), 'use'),
        fact('license', t.license, licence?.n ?? txt(row, 'lic'), 'rights', 'scroll'),
        fact('exit', t.exit, txt(row, 'salida'), 'rights'),
        fact('state', t.state, txt(row, 'estado'), 'use', 'check'),
      ],
    };
  }
  if (room === 'key') {
    const key = llavesDe(house).find((l) => l.id === id);
    if (!key) return undefined;
    const row = key.row;
    const rel = relacionLlave(house, key);
    const opens = [...rel.software.map((e) => e.name), ...rel.maquinas.map((p) => p.name)].join(
      ', ',
    );
    const first = rel.software[0];
    return {
      name: key.name,
      kind: k[9]!,
      icon: 'lock-key',
      full: `${home}llaves/${key.id}/`,
      facts: [
        fact(
          'opens',
          t.opens,
          opens,
          'use',
          'wrench',
          first ? `${home}bazar/sw-${first.id}/` : undefined,
        ),
        fact('answers', t.answers, undefined, 'use', 'users'),
        fact('works', t.worksAt, txt(row, 'trabajo'), 'use'),
        fact('master', t.master, txt(row, 'maestra'), 'rights', 'lock-key'),
        fact('lives', t.lives, txt(row, 'donde'), 'rights'),
        fact('state', t.state, row['ok'] === true ? t.safe : t.unsafe, 'use', 'check'),
      ],
    };
  }
  return undefined;
}

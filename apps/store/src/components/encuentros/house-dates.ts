/**
 * A home's own days on the one calendar. They are private: only whoever belongs
 * to the home now gets them (communities/home-door.ts), decided on the server, so
 * they never reach a visitor's page.
 */
import type { SupportedLocale } from '@numinia/domain';
import { CASA_CALENDAR_UI } from '../../i18n/casa-calendar';
import { entreCasa, masMeses, type DiaCasa } from '../../lib/casa-calendario';
import type { Ritual } from '../../lib/communities';
import { houseOf } from '../../lib/house-data';
import { cuidadosDe, proximaDe, renovacionesDe } from '../../lib/inventario';
import { animalesDe } from '../../lib/mascotas';
import { vehiculosDe } from '../../lib/vehiculos';
import { piezasDe } from '../casa/casa-hardware';

export type HouseKind = 'birthday' | 'care' | 'renewal' | 'encounter';

export interface HouseDate {
  readonly ritual: Ritual;
  readonly kind: HouseKind;
  readonly href: string | undefined;
}

/** The home's days from a month back to a year ahead; nothing for anyone outside it. */
export function houseDates(
  id: string,
  member: boolean,
  locale: SupportedLocale,
  now: Date,
): readonly HouseDate[] {
  const house = houseOf(id);
  if (!house || !member) return [];
  const t = CASA_CALENDAR_UI[locale];
  const base = house.calendario ?? { cumpleanos: [], encuentros: [] };
  const root = `/es/communities/${id}`;
  const things = [
    ...piezasDe(house)
      .filter((p) => p.clase !== 'compra')
      .map((p) => ({
        name: p.name,
        row: p.inventario ?? p.row,
        href: `${root}/inventario/${p.id}/`,
      })),
    ...animalesDe(house).map((a) => ({
      name: a.name,
      row: a.row,
      href: `${root}/mascotas/${a.id}/`,
    })),
    ...vehiculosDe(house).map((v) => ({
      name: v.name,
      row: v.row,
      href: `${root}/vehiculos/${v.id}/`,
    })),
  ];
  const cuidados = things.flatMap((thing) =>
    cuidadosDe(thing.row).flatMap((c) => {
      const proxima = proximaDe(c);
      return proxima
        ? [
            {
              objeto: thing.name,
              href: `${thing.href}#cuidados`,
              tarea: c.tarea,
              cada: c.cada ?? 0,
              proxima,
            },
          ]
        : [];
    }),
  );
  const renovaciones = things.flatMap((thing) =>
    renovacionesDe(thing.row).map((r) => ({
      objeto: thing.name,
      href: `${thing.href}#renovaciones`,
      que: r.que,
      fecha: r.fecha,
    })),
  );
  const today = now.toISOString().slice(0, 10);
  const kinds: Record<DiaCasa['tipo'] & string, HouseKind> = {
    cumple: 'birthday',
    cuidado: 'care',
    renovacion: 'renewal',
    encuentro: 'encounter',
  };
  const days = entreCasa(
    { ...base, cuidados, renovaciones },
    masMeses(today, -1),
    masMeses(today, 12),
  ) as readonly DiaCasa[];
  return days.map((day, at) => {
    const kind = kinds[day.tipo as keyof typeof kinds] ?? 'encounter';
    // The shared builder writes birthdays in Spanish; say them in the page's words.
    const title =
      kind === 'birthday'
        ? t.birthdayOf.replace('{who}', day.titulo.replace(/^Cumpleaños de /, ''))
        : day.titulo;
    const said = { es: title, en: title };
    return {
      kind,
      href: 'href' in day ? (day.href as string | undefined) : undefined,
      ritual: {
        id: `casa-${at}-${day.fecha}`,
        community: id,
        title: said,
        start: day.fecha,
        end: day.fecha,
        allDay: true,
        mode: undefined,
        status: day.fecha < today ? 'held' : 'upcoming',
        city: false,
        where: { es: '', en: '' },
        programme: undefined,
        note: undefined,
        source: undefined,
        image: undefined,
      },
    };
  });
}

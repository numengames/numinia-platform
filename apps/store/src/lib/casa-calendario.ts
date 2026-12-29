/**
 * The home's calendar days (Casa · Encuentros): its birthdays (every year, with the age
 * they turn), its own encounters, the care of everything it has and its renewals. Pure
 * and built with the page, so the home's calendar hangs on the same month grid as the
 * city's «Encuentros» (components/encuentros/EncounterCalendar.astro) and keeps its own
 * data: nothing of the city's rituals comes in, nothing of the home goes out.
 */
import type { HouseCalendar } from './house-data';
import { calendarMonths, type CalendarMark, type CalendarMonth } from './communities';

export interface CuidadoCasa {
  readonly objeto: string;
  readonly href: string;
  readonly tarea: string;
  readonly cada: number;
  readonly proxima: string;
}

export interface RenovacionCasa {
  readonly objeto: string;
  readonly href: string;
  readonly que: string;
  readonly fecha: string;
}

export interface DatosCasa extends HouseCalendar {
  readonly cuidados: readonly CuidadoCasa[];
  readonly renovaciones: readonly RenovacionCasa[];
}

export interface DiaCasa extends CalendarMark {
  readonly fecha: string;
  readonly vencido?: boolean;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DD` of a UTC date. */
function iso(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** A date plus some months, the day kept where the month allows. */
export function masMeses(f: string, meses: number): string {
  const [y = 0, m = 1, d = 1] = f.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m - 1 + meses + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + meses, Math.min(d, ultimo))));
}

/** Everything that falls between two days, both `YYYY-MM-DD` and inclusive. */
export function entreCasa(datos: DatosCasa, de: string, a: string): DiaCasa[] {
  const dias: DiaCasa[] = [];
  const añoDe = Number(de.slice(0, 4));
  const añoA = Number(a.slice(0, 4));
  for (let año = añoDe; año <= añoA; año++) {
    for (const c of datos.cumpleanos) {
      const [nacio = 0, mes = 1, dia = 1] = c.fecha.split('-').map(Number);
      const fecha = iso(new Date(Date.UTC(año, mes - 1, dia)));
      if (fecha < de || fecha > a) continue;
      dias.push({
        fecha,
        tipo: 'cumple',
        titulo: `Cumpleaños de ${c.quien}`,
        linea: `Cumple ${año - nacio} años`,
      });
    }
  }
  for (const e of datos.encuentros) {
    if (e.fecha < de || e.fecha > a) continue;
    const linea = [e.hora, e.donde, e.mision].filter(Boolean).join(' · ');
    dias.push({
      fecha: e.fecha,
      tipo: 'encuentro',
      titulo: e.titulo,
      linea: e.nota ? `${linea} — ${e.nota}` : linea,
    });
  }
  // Care repeats every so many months from its next date; renewals fall once.
  for (const c of datos.cuidados) {
    let f = c.proxima;
    for (let n = 0; n < 400 && f <= a; n++) {
      if (f >= de)
        dias.push({
          fecha: f,
          tipo: 'cuidado',
          titulo: `${c.tarea} · ${c.objeto}`,
          linea: c.cada ? `Cada ${c.cada} ${c.cada === 1 ? 'mes' : 'meses'}` : 'Una vez',
          href: c.href,
        });
      if (!c.cada) break;
      f = masMeses(c.proxima, c.cada * (n + 1));
    }
  }
  for (const r of datos.renovaciones) {
    if (r.fecha >= de && r.fecha <= a)
      dias.push({
        fecha: r.fecha,
        tipo: 'renovacion',
        titulo: `${r.que} · ${r.objeto}`,
        linea: 'Vence',
        href: r.href,
      });
  }
  return dias.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

/** The home's months on the shared grid: `count` from `from` (`month` 1–12). */
export function mesesCasa(
  datos: DatosCasa,
  from: { readonly year: number; readonly month: number },
  count: number,
): readonly CalendarMonth[] {
  const base = calendarMonths(from, count, [], 'es');
  const last = base[base.length - 1];
  if (!last) return base;
  const first = base[0]!;
  const dias = entreCasa(
    datos,
    `${first.year}-${pad(first.month)}-01`,
    `${last.year}-${pad(last.month)}-31`,
  );
  return base.map((month) => {
    const prefix = `${month.year}-${pad(month.month)}-`;
    const delMes = dias.filter((dia) => dia.fecha.startsWith(prefix));
    return {
      ...month,
      count: delMes.length,
      weeks: month.weeks.map((week) =>
        week.map((cell) => {
          if (!cell.inMonth) return cell;
          const marks = delMes
            .filter((dia) => dia.fecha === `${prefix}${pad(cell.day)}`)
            .map(({ fecha: _fecha, ...mark }) => mark);
          return { ...cell, marks };
        }),
      ),
    };
  });
}

/** Care whose date has passed: it is due now, whatever month is shown. */
export function vencidosCasa(cuidados: readonly CuidadoCasa[], hoy: string): DiaCasa[] {
  return cuidados
    .filter((c) => c.proxima < hoy)
    .map((c) => ({
      fecha: c.proxima,
      tipo: 'cuidado' as const,
      titulo: `${c.tarea} · ${c.objeto}`,
      linea: 'Toca ya: tenía que hacerse',
      href: c.href,
      vencido: true,
    }));
}

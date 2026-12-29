import { describe, expect, it } from 'vitest';
import { entreCasa, masMeses, mesesCasa, vencidosCasa, type DatosCasa } from '../casa-calendario';

// Invented people, things and dates: nothing of a real home.
const datos: DatosCasa = {
  cumpleanos: [
    { quien: 'Ana Ficticia', fecha: '1990-01-15' },
    { quien: 'Bisiesto', fecha: '2000-02-29' },
  ],
  encuentros: [
    {
      fecha: '2027-01-10',
      hora: '18:00',
      donde: 'Sala',
      mision: 'MIS-1',
      titulo: 'Cena',
      nota: 'Traer pan',
    },
    { fecha: '2027-01-20', titulo: 'Sin más' },
  ],
  cuidados: [
    { objeto: 'Caldera', href: '/c/', tarea: 'Revisión', cada: 1, proxima: '2026-12-31' },
    { objeto: 'Filtro', href: '/f/', tarea: 'Cambio', cada: 12, proxima: '2027-01-05' },
    { objeto: 'Perro', href: '/p/', tarea: 'Vacuna', cada: 0, proxima: '2027-01-12' },
  ],
  renovaciones: [
    { objeto: 'Coche', href: '/v/', que: 'Seguro', fecha: '2027-01-31' },
    { objeto: 'Coche', href: '/v/', que: 'ITV', fecha: '2027-06-01' },
  ],
};

describe('masMeses', () => {
  it('keeps the day where the month allows and clamps it where not', () => {
    expect(masMeses('2026-12-31', 2)).toBe('2027-02-28');
    expect(masMeses('2027-01-05', 12)).toBe('2028-01-05');
  });
});

describe('entreCasa', () => {
  const enero = entreCasa(datos, '2027-01-01', '2027-01-31');
  it('puts birthdays, encounters, care and renewals of the window in date order', () => {
    expect(enero.map((d) => `${d.fecha} ${d.tipo}`)).toEqual([
      '2027-01-05 cuidado',
      '2027-01-10 encuentro',
      '2027-01-12 cuidado',
      '2027-01-15 cumple',
      '2027-01-20 encuentro',
      '2027-01-31 cuidado',
      '2027-01-31 renovacion',
    ]);
  });
  it('says the age, the line of an encounter and how a care repeats', () => {
    expect(enero.find((d) => d.tipo === 'cumple')?.linea).toBe('Cumple 37 años');
    expect(enero.find((d) => d.titulo === 'Cena')?.linea).toBe('18:00 · Sala · MIS-1 — Traer pan');
    expect(enero.find((d) => d.titulo === 'Sin más')?.linea).toBe('');
    expect(enero.find((d) => d.titulo.startsWith('Revisión'))?.linea).toBe('Cada 1 mes');
    expect(enero.find((d) => d.titulo.startsWith('Cambio'))?.linea).toBe('Cada 12 meses');
    expect(enero.find((d) => d.titulo.startsWith('Vacuna'))?.linea).toBe('Una vez');
  });
  it('repeats birthdays every year and care from its next date, and leaves renewals once', () => {
    const largo = entreCasa(datos, '2027-01-01', '2028-12-31');
    expect(
      largo.filter((d) => d.titulo.startsWith('Cumpleaños de Ana')).map((d) => d.fecha),
    ).toEqual(['2027-01-15', '2028-01-15']);
    expect(largo.filter((d) => d.titulo.startsWith('Revisión')).length).toBe(24);
    expect(largo.filter((d) => d.tipo === 'renovacion').length).toBe(2);
    expect(largo.filter((d) => d.titulo.startsWith('Vacuna')).length).toBe(1);
  });
  it('lets a leap-day birthday roll to March in a common year, as a calendar does', () => {
    expect(entreCasa(datos, '2027-03-01', '2027-03-01').map((d) => d.titulo)).toEqual([
      'Cumpleaños de Bisiesto',
    ]);
  });
  it('leaves out what falls outside the window', () => {
    expect(entreCasa(datos, '2026-12-01', '2026-12-30')).toEqual([]);
  });
});

describe('mesesCasa', () => {
  const meses = mesesCasa(datos, { year: 2026, month: 12 }, 3);
  it('builds each month with its own count and its marks on their days', () => {
    expect(meses.map((m) => [m.year, m.month, m.count])).toEqual([
      [2026, 12, 1],
      [2027, 1, 7],
      [2027, 2, 1],
    ]);
    const enero = meses[1]!;
    const dia15 = enero.weeks.flat().find((c) => c.inMonth && c.day === 15);
    expect(dia15?.marks?.map((m) => m.tipo)).toEqual(['cumple']);
    expect(dia15?.rituals).toEqual([]);
    expect(dia15?.marks?.[0]).not.toHaveProperty('fecha');
  });
  it('leaves the days outside the month bare', () => {
    expect(meses[1]!.weeks.flat().find((c) => !c.inMonth)?.marks).toBeUndefined();
  });
  it('gives back nothing for no months', () => {
    expect(mesesCasa(datos, { year: 2026, month: 12 }, 0)).toEqual([]);
  });
});

describe('vencidosCasa', () => {
  it('lists the care whose date is before today as due now', () => {
    const v = vencidosCasa(datos.cuidados, '2027-01-06');
    expect(v.map((d) => d.fecha)).toEqual(['2026-12-31', '2027-01-05']);
    expect(v.every((d) => d.vencido && d.linea === 'Toca ya: tenía que hacerse')).toBe(true);
  });
});

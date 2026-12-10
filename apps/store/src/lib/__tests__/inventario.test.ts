import { describe, expect, it } from 'vitest';
import {
  AccionInvalida,
  aplicar,
  cuidadosDe,
  estadoFecha,
  familia,
  familiaDe,
  hoyIso,
  idsDeAnimales,
  filaDeAnimal,
  sumaDias,
  tipoPapel,
  esFecha,
  type Accion,
  filaDeObjeto,
  peorEstado,
  proximaDe,
  renovacionesDe,
  sumaMeses,
  type Datos,
} from '../inventario';

const casa = (): Datos => ({
  panteon: [{ alias: 'hestia', rol: 'servidor' }],
  inventario: [
    { n: 'hestia', zona: 'rack', modelo: 'Raspberry Pi 5' },
    { n: 'Sofá del salón', familia: 'muebles', zona: 'salón' },
  ],
});

describe('dates of care', () => {
  it('adds months keeping the day where the month allows', () => {
    expect(sumaMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumaMeses('2024-01-31', 1)).toBe('2024-02-29');
    expect(sumaMeses('2026-11-15', 6)).toBe('2027-05-15');
    expect(sumaMeses('2026-12-01', 12)).toBe('2027-12-01');
  });

  it('takes the next date from the last time, or from the date set by hand', () => {
    expect(proximaDe({ id: 'a', tarea: 't', cada: 6, ultima: '2026-03-10' })).toBe('2026-09-10');
    expect(proximaDe({ id: 'a', tarea: 't', proxima: '2027-01-05' })).toBe('2027-01-05');
    expect(proximaDe({ id: 'a', tarea: 't' })).toBeNull();
  });

  it('says whether it is due, soon or fine', () => {
    expect(estadoFecha('2026-11-01', '2026-12-03')).toBe('vencido');
    expect(estadoFecha('2026-12-20', '2026-12-03')).toBe('pronto');
    expect(estadoFecha('2027-06-01', '2026-12-03')).toBe('al-dia');
    expect(estadoFecha(null, '2026-12-03')).toBe('sin-fecha');
    expect(peorEstado(['al-dia', 'pronto'])).toBe('pronto');
    expect(peorEstado([])).toBeNull();
  });

  it('counts the warranty among the renewals', () => {
    expect(renovacionesDe({ garantia: '2028-05-01' })).toEqual([
      { id: 'garantia', que: 'Fin de la garantía', fecha: '2028-05-01' },
    ]);
  });

  it('reads the rows written before families as technology', () => {
    expect(familiaDe({ n: 'x' })).toBe('tecnologia');
    expect(familiaDe({ familia: 'muebles' })).toBe('muebles');
    expect(familiaDe({ familia: 'inventada' })).toBe('tecnologia');
  });
});

describe('what a member adds', () => {
  it('adds a thing with its family, purchase and warranty, leaving the input alone', () => {
    const before = casa();
    const { datos, id } = aplicar(before, {
      accion: 'objeto',
      n: 'Caldera',
      familia: 'instalaciones',
      zona: 'cocina',
      compraFecha: '2020-10-01',
      compraPrecio: 1890,
      garantia: '2027-10-01',
    });
    expect(id).toBe('caldera');
    expect(datos.inventario?.at(-1)).toMatchObject({
      n: 'Caldera',
      familia: 'instalaciones',
      compra: { fecha: '2020-10-01', precio: 1890 },
      garantia: '2027-10-01',
      estado: 'en uso',
    });
    expect(before.inventario).toHaveLength(2);
  });

  it('refuses a thing without a name, an unknown family or a wrong date', () => {
    expect(() => aplicar(casa(), { accion: 'objeto', n: ' ', familia: 'muebles' })).toThrow(
      AccionInvalida,
    );
    expect(() => aplicar(casa(), { accion: 'objeto', n: 'x', familia: 'nada' })).toThrow(
      AccionInvalida,
    );
    expect(() =>
      aplicar(casa(), { accion: 'objeto', n: 'x', familia: 'muebles', garantia: '2027-13-40' }),
    ).toThrow(AccionInvalida);
  });

  it('adds a care and marks it done, which moves its next date', () => {
    const uno = aplicar(casa(), {
      accion: 'cuidado',
      objeto: 'sofa-del-salon',
      tarea: 'Limpiar la tela',
      cada: 6,
      ultima: '2026-06-01',
    });
    const sofa = () => filaDeObjeto(uno.datos, 'sofa-del-salon')!;
    expect(uno.id).toBe('limpiar-la-tela');
    expect(proximaDe((sofa()['cuidados'] as never[])[0]!)).toBe('2026-12-01');

    const dos = aplicar(uno.datos, {
      accion: 'hecho',
      objeto: 'sofa-del-salon',
      cuidado: 'limpiar-la-tela',
      fecha: '2026-12-02',
      coste: 60,
    });
    const c = (
      filaDeObjeto(dos.datos, 'sofa-del-salon')!['cuidados'] as {
        ultima: string;
        hechos: unknown[];
      }[]
    )[0]!;
    expect(c.ultima).toBe('2026-12-02');
    expect(c.hechos).toHaveLength(2);
    expect(proximaDe(c as never)).toBe('2027-06-02');
  });

  it('needs a period or a day for a care', () => {
    expect(() =>
      aplicar(casa(), { accion: 'cuidado', objeto: 'sofa-del-salon', tarea: 'x' }),
    ).toThrow(AccionInvalida);
  });

  it('keeps a named machine’s care on its inventory line', () => {
    const { datos } = aplicar(casa(), {
      accion: 'cuidado',
      objeto: 'hestia',
      tarea: 'Quitar el polvo',
      cada: 3,
      ultima: '2026-11-01',
    });
    expect(datos.inventario?.[0]?.['cuidados']).toHaveLength(1);
    expect(datos.panteon?.[0]?.['cuidados']).toBeUndefined();
  });

  it('files a paper under its thing, and refuses one for a thing that is not there', () => {
    const { datos, id } = aplicar(casa(), {
      accion: 'papel',
      objeto: 'sofa-del-salon',
      tipo: 'factura',
      t: 'Factura del sofá',
      fichero: 'Documentos/Casa/sofa.pdf',
    });
    expect(datos.papeles).toEqual([
      {
        id,
        tipo: 'factura',
        t: 'Factura del sofá',
        objeto: 'sofa-del-salon',
        fichero: 'Documentos/Casa/sofa.pdf',
      },
    ]);
    expect(() =>
      aplicar(casa(), { accion: 'papel', objeto: 'no-existe', tipo: 'manual', t: 'x' }),
    ).toThrow(AccionInvalida);
  });

  it('adds a renewal with its date', () => {
    const { datos } = aplicar(casa(), {
      accion: 'renovacion',
      objeto: 'sofa-del-salon',
      que: 'Seguro del hogar',
      fecha: '2027-03-01',
    });
    expect(renovacionesDe(filaDeObjeto(datos, 'sofa-del-salon')!)).toEqual([
      { id: 'seguro-del-hogar', que: 'Seguro del hogar', fecha: '2027-03-01' },
    ]);
  });
});

const ok = (a: Accion, d: Datos = casa()) => aplicar(d, a);
const bad = (a: Accion, d: Datos = casa()) => expect(() => aplicar(d, a)).toThrow(AccionInvalida);

describe('small readers', () => {
  it('reads families, paper kinds and dates', () => {
    expect(familia('muebles').label).toBe('Muebles y textiles');
    expect(familia('nada' as never).id).toBe('otros');
    expect(tipoPapel('manual')).toBe('Manual o instrucciones');
    expect(tipoPapel('?')).toBe('Otro');
    expect(esFecha(3)).toBe(false);
    expect(esFecha('2026-02-30')).toBe(false);
    expect(esFecha('2026-02-28')).toBe(true);
    expect(sumaDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(hoyIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(hoyIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('reads cares, renewals and ids defensively', () => {
    expect(cuidadosDe({})).toEqual([]);
    expect(cuidadosDe({ cuidados: [{ id: 'a', tarea: 't' }] })).toHaveLength(1);
    expect(
      renovacionesDe({ renovaciones: [{ id: 'r', que: 'q', fecha: '2027-01-01' }] }),
    ).toHaveLength(1);
    expect(proximaDe({ id: 'a', tarea: 't', ultima: 'mal', cada: 2, proxima: 'mal' })).toBeNull();
    expect(idsDeAnimales([{}, { n: 5 }, { n: 'A' }, { n: 'a' }])).toEqual([
      'animal',
      'animal-2',
      'a',
      'a-2',
    ]);
    expect(filaDeAnimal([{ n: 'A' }], 'a')).toEqual({ n: 'A' });
    expect(filaDeAnimal([{ n: 'A' }], 'b')).toBeNull();
  });
});

describe('finding a row by address', () => {
  it('finds animals, vehicles, numbered repeats and nothing', () => {
    const d: Datos = {
      mascotas: [{ n: 'Luna' }],
      vehiculos: [{ n: 'Moto' }],
      inventario: [{ n: 'Silla' }, { n: 'Silla' }, { n: 5 }],
    };
    expect(filaDeObjeto(d, 'mascotas/luna')).toBe(d.mascotas![0]);
    expect(filaDeObjeto(d, 'vehiculos/moto')).toBe(d.vehiculos![0]);
    expect(filaDeObjeto(d, 'silla-2')).toBe(d.inventario![1]);
    expect(filaDeObjeto(d, 'silla-9')).toBeNull();
    expect(filaDeObjeto(d, 'otra')).toBeNull();
    expect(filaDeObjeto({}, 'mascotas/x')).toBeNull();
    expect(filaDeObjeto({}, 'vehiculos/x')).toBeNull();
    expect(filaDeObjeto({}, 'x')).toBeNull();
    // a machine without an inventory line is its own row
    expect(filaDeObjeto({ panteon: [{ alias: 'zeus' }, {}] }, 'zeus')).toEqual({ alias: 'zeus' });
  });
});

describe('thing details', () => {
  it('writes every optional field and numbers repeated names', () => {
    const full = ok({
      accion: 'objeto',
      n: 'Sofá del salón',
      familia: 'muebles',
      zona: 'z',
      modelo: 'm',
      papel: 'p',
      estado: 'roto',
      tienda: 'Tienda',
      compraFecha: '2020-01-01',
      compraPrecio: 10.456,
      nota: 'n',
    });
    expect(full.id).toBe('sofa-del-salon-2');
    expect(full.datos.inventario?.at(-1)).toMatchObject({
      zona: 'z',
      modelo: 'm',
      papel: 'p',
      estado: 'roto',
      nota: 'n',
      compra: { fecha: '2020-01-01', precio: 10.46, tienda: 'Tienda' },
    });
    const shop = ok({ accion: 'objeto', n: 'A', familia: 'otros', tienda: 'T' });
    expect(shop.datos.inventario?.at(-1)?.['compra']).toEqual({ tienda: 'T' });
    const none = ok(
      { accion: 'objeto', n: 'B', familia: 'otros', compraFecha: '', garantia: null as never },
      {},
    );
    expect(none.datos.inventario?.[0]?.['compra']).toBeUndefined();
    const price = ok({ accion: 'objeto', n: 'C', familia: 'otros', compraPrecio: -1 });
    expect(price.datos.inventario?.at(-1)?.['compra']).toBeUndefined();
  });
});

describe('cares and renewals, edge cases', () => {
  it('refuses unknown things and empty tasks', () => {
    bad({ accion: 'cuidado', objeto: 'no', tarea: 't', cada: 1 });
    bad({ accion: 'cuidado', objeto: 'hestia', tarea: ' ', cada: 1 });
    bad({ accion: 'hecho', objeto: 'no', cuidado: 'x', fecha: '2026-01-01' });
    bad({ accion: 'hecho', objeto: 'hestia', cuidado: 'x', fecha: '2026-01-01' });
    bad({ accion: 'renovacion', objeto: 'no', que: 'q', fecha: '2026-01-01' });
    bad({ accion: 'renovacion', objeto: 'hestia', que: ' ', fecha: '2026-01-01' });
    bad({ accion: 'renovacion', objeto: 'hestia', que: 'q', fecha: '' });
  });

  it('keeps every optional field of a care, repeats ids and marks a one-off done', () => {
    const base: Accion = {
      accion: 'cuidado',
      objeto: 'hestia',
      tarea: 'Limpiar',
      proxima: '2027-01-01',
      quien: 'Ana',
      nota: 'n',
    };
    const one = ok(base);
    const two = ok(base, one.datos);
    expect(two.id).toBe('limpiar-2');
    expect(one.datos.inventario?.[0]?.['cuidados']).toEqual([
      {
        id: 'limpiar',
        tarea: 'Limpiar',
        proxima: '2027-01-01',
        quien: 'Ana',
        nota: 'n',
        hechos: [],
      },
    ]);
    const done = ok(
      {
        accion: 'hecho',
        objeto: 'hestia',
        cuidado: 'limpiar',
        fecha: '2026-05-01',
        quien: 'Ana',
        nota: 'ok',
        coste: 0,
      },
      two.datos,
    );
    const c = (done.datos.inventario?.[0]?.['cuidados'] as Record<string, unknown>[])[0]!;
    expect(c['proxima']).toBeUndefined();
    expect(c['hechos']).toEqual([{ fecha: '2026-05-01', quien: 'Ana', coste: 0, nota: 'ok' }]);
    bad({ accion: 'hecho', objeto: 'hestia', cuidado: 'limpiar', fecha: '' }, two.datos);
    // a care without a list of done times, and a row that lists others
    const raw: Datos = {
      inventario: [
        {
          n: 'A',
          cuidados: [
            { id: 'k', tarea: 't' },
            { id: 'j', tarea: 'u' },
          ],
        },
      ],
    };
    const r = ok({ accion: 'hecho', objeto: 'a', cuidado: 'k', fecha: '2026-01-01' }, raw);
    expect((r.datos.inventario?.[0]?.['cuidados'] as unknown[])[1]).toEqual({
      id: 'j',
      tarea: 'u',
    });
    const more = ok(
      { accion: 'cuidado', objeto: 'a', tarea: 'z', cada: 2, ultima: '2026-01-01' },
      raw,
    );
    expect(more.datos.inventario?.[0]?.['cuidados']).toHaveLength(3);
  });

  it('adds renewals with a note beside existing ones', () => {
    const d: Datos = {
      inventario: [{ n: 'A', renovaciones: [{ id: 'q', que: 'q', fecha: '2027-01-01' }] }],
    };
    const r = ok(
      { accion: 'renovacion', objeto: 'a', que: 'Garantía', fecha: '2027-02-02', nota: 'n' },
      d,
    );
    expect(r.id).toBe('garantia-2');
    expect(r.datos.inventario?.[0]?.['renovaciones']).toHaveLength(2);
  });
});

describe('animals and vehicles', () => {
  it('adds an animal with every field, defaults and bad confidence', () => {
    const r = ok({
      accion: 'animal',
      n: 'Luna',
      grupo: 'g',
      color: 'c',
      nota: 'n',
      sexo: 'hembra',
      seguridad: 150,
      especie: 'Gata',
    });
    expect(r.datos.mascotas?.[0]).toMatchObject({
      grupo: 'g',
      color: 'c',
      nota: 'n',
      especie: 'Gata',
    });
    expect(r.datos.mascotas?.[0]?.['seguridad']).toBeUndefined();
    const s = ok({ accion: 'animal', n: 'Rex' }, r.datos);
    expect(s.datos.mascotas?.[1]).toMatchObject({ especie: 'Sin especie', sexo: 'sin-saber' });
    expect(
      ok({ accion: 'animal', n: 'Z', seguridad: 55.4, nacimiento: '2026-01-01' }).datos
        .mascotas?.[0],
    ).toMatchObject({ seguridad: 55, nacimiento: '2026-01-01' });
  });

  it('adds a vehicle with every field and defaults', () => {
    bad({ accion: 'vehiculo', n: ' ' });
    const r = ok({
      accion: 'vehiculo',
      n: 'Moto',
      tipo: 'moto',
      marca: 'M',
      modelo: 'X',
      matricula: 'ab-123',
      combustible: 'g',
      compania: 'c',
      nota: 'n',
      año: 2020,
      km: 100,
      itv: '2027-01-01',
      seguro: '2027-02-02',
    });
    expect(r.id).toBe('moto');
    expect(r.datos.vehiculos?.[0]).toMatchObject({
      tipo: 'moto',
      matricula: 'AB-123',
      año: 2020,
      estado: 'en uso',
    });
    expect(r.datos.vehiculos?.[0]?.['renovaciones']).toHaveLength(2);
    expect(r.datos.vehiculos?.[0]?.['km'] as unknown[]).toHaveLength(1);
    const plain = ok(
      { accion: 'vehiculo', n: 'Coche', tipo: 'nave', año: 1500, itv: '2027-01-01' },
      r.datos,
    );
    expect(plain.datos.vehiculos?.[1]).toMatchObject({ tipo: 'otro' });
    expect(plain.datos.vehiculos?.[1]?.['año']).toBeUndefined();
    expect(plain.datos.vehiculos?.[1]?.['renovaciones'] as unknown[]).toHaveLength(1);
    const seg = ok({ accion: 'vehiculo', n: 'B', seguro: '2027-01-01' });
    expect(seg.datos.vehiculos?.[0]?.['renovaciones']).toHaveLength(1);
    const bare = ok({ accion: 'vehiculo', n: 'C', año: 2200 });
    expect(bare.datos.vehiculos?.[0]?.['renovaciones']).toBeUndefined();
    expect(bare.datos.vehiculos?.[0]?.['km']).toBeUndefined();
  });

  it('records odometer readings in date order', () => {
    const d = ok({ accion: 'vehiculo', n: 'Moto', km: 10 }).datos;
    const r = ok(
      { accion: 'kilometros', objeto: 'vehiculos/moto', fecha: '2020-01-01', km: 5, nota: 'n' },
      d,
    );
    expect(r.id).toBe('moto');
    expect((r.datos.vehiculos?.[0]?.['km'] as { km: number }[]).map((k) => k.km)).toEqual([5, 10]);
    const fresh: Datos = { vehiculos: [{ n: 'Moto' }] };
    expect(
      ok({ accion: 'kilometros', objeto: 'vehiculos/moto', fecha: '2020-01-01', km: 5 }, fresh)
        .datos.vehiculos?.[0]?.['km'],
    ).toEqual([{ fecha: '2020-01-01', km: 5 }]);
    bad({ accion: 'kilometros', objeto: 'vehiculos/no', fecha: '2020-01-01', km: 5 }, d);
    bad({ accion: 'kilometros', objeto: 'hestia', fecha: '2020-01-01', km: 5 });
    bad({ accion: 'kilometros', objeto: 'vehiculos/moto', fecha: '', km: 5 }, d);
    bad({ accion: 'kilometros', objeto: 'vehiculos/moto', fecha: '2020-01-01', km: -5 }, d);
    bad(
      { accion: 'kilometros', objeto: 'vehiculos/moto', fecha: '2020-01-01', km: 'x' as never },
      d,
    );
  });

  it('records sex reviews and refuses bad ones', () => {
    const d: Datos = { mascotas: [{ n: 'Luna', seguridad: 90 }] };
    const r = ok(
      { accion: 'sexado', objeto: 'mascotas/luna', fecha: '2026-01-01', sexo: 'macho', nota: 'n' },
      d,
    );
    expect(r.id).toBe('luna');
    expect(r.datos.mascotas?.[0]?.['seguridad']).toBeUndefined();
    const s = ok(
      {
        accion: 'sexado',
        objeto: 'mascotas/luna',
        fecha: '2026-03-01',
        sexo: 'hembra',
        seguridad: 80,
      },
      r.datos,
    );
    expect(s.datos.mascotas?.[0]).toMatchObject({ sexo: 'hembra', seguridad: 80 });
    bad({ accion: 'sexado', objeto: 'mascotas/no', fecha: '2026-01-01', sexo: 'macho' }, d);
    bad({ accion: 'sexado', objeto: 'hestia', fecha: '2026-01-01', sexo: 'macho' });
    bad({ accion: 'sexado', objeto: 'mascotas/luna', fecha: '2026-01-01', sexo: 'ave' }, d);
    bad({ accion: 'sexado', objeto: 'mascotas/luna', fecha: '', sexo: 'macho' }, d);
  });

  it('files papers with every field, an unknown kind as other, and a custom resolver', () => {
    const r = ok({
      accion: 'papel',
      objeto: 'hestia',
      tipo: 'raro',
      t: 'T',
      fecha: '2026-01-01',
      nota: 'n',
    });
    expect(r.datos.papeles?.[0]).toMatchObject({ tipo: 'otro', fecha: '2026-01-01', nota: 'n' });
    const again = ok({ accion: 'papel', objeto: 'hestia', tipo: 'raro', t: 'T' }, r.datos);
    expect(again.datos.papeles).toHaveLength(2);
    bad({ accion: 'papel', objeto: 'hestia', tipo: 'manual', t: ' ' });
    const seen = aplicar({}, { accion: 'papel', objeto: 'x', tipo: 'manual', t: 'T' }, () => ({}));
    expect(seen.datos.papeles).toHaveLength(1);
  });
});

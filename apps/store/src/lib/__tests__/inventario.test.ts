import { describe, expect, it } from 'vitest';
import {
  AccionInvalida,
  aplicar,
  estadoFecha,
  familiaDe,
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

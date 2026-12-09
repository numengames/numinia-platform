import { describe, expect, it } from 'vitest';
import { AccionInvalida, aplicar, filaDeObjeto, renovacionesDe, type Datos } from '../inventario';
import { fotosVehiculo, kmLinea, lecturasDe, modeloLinea, tipoDe, vehiculosDe } from '../vehiculos';

const vacio = (): Datos => ({});

describe('vehiculos', () => {
  it('adds a vehicle whose inspection and insurance become renewals', () => {
    const { datos, id } = aplicar(vacio(), {
      accion: 'vehiculo',
      n: 'El coche',
      tipo: 'coche',
      marca: 'Marca',
      modelo: 'Modelo',
      matricula: '0000 xyz',
      año: 2019,
      km: 84200,
      itv: '2027-03-01',
      seguro: '2027-06-15',
    });
    expect(id).toBe('el-coche');
    const row = filaDeObjeto(datos, 'vehiculos/el-coche')!;
    expect(row['matricula']).toBe('0000 XYZ');
    expect(renovacionesDe(row).map((r) => r.que)).toEqual(['ITV', 'Renovar el seguro']);
    expect(modeloLinea(row)).toBe('Marca Modelo · 2019');
    expect(kmLinea(row)).toMatch(/^84.200 km$/);
  });

  it('an unknown kind is «otro»; a nameless vehicle is refused', () => {
    const { datos } = aplicar(vacio(), { accion: 'vehiculo', n: 'Algo', tipo: 'nave' });
    expect(filaDeObjeto(datos, 'vehiculos/algo')!['tipo']).toBe('otro');
    expect(() => aplicar(vacio(), { accion: 'vehiculo', n: '' })).toThrow(AccionInvalida);
  });

  it('odometer readings stay in date order and the card says the latest', () => {
    let { datos } = aplicar(vacio(), { accion: 'vehiculo', n: 'Moto', tipo: 'moto', km: 1000 });
    ({ datos } = aplicar(datos, {
      accion: 'kilometros',
      objeto: 'vehiculos/moto',
      fecha: '2020-01-01',
      km: 10,
    }));
    const [v] = vehiculosDe(datos as never);
    expect(v!.objeto).toBe('vehiculos/moto');
    expect(kmLinea(v!.row)).toMatch(/^1\.?000 km$/);
    expect(() =>
      aplicar(datos, { accion: 'kilometros', objeto: 'mascotas/moto', fecha: '2020-01-01', km: 1 }),
    ).toThrow(AccionInvalida);
  });

  it('a service on a vehicle lands in its row', () => {
    const { datos } = aplicar({ vehiculos: [{ n: 'Furgo' }] }, {
      accion: 'cuidado',
      objeto: 'vehiculos/furgo',
      tarea: 'Cambiar el aceite',
      cada: 12,
      ultima: '2026-06-01',
    } as never);
    expect((filaDeObjeto(datos, 'vehiculos/furgo')!['cuidados'] as unknown[]).length).toBe(1);
  });
});

describe('vehiculos helpers', () => {
  it('lists vehicles, tolerating a house without any', () => {
    expect(vehiculosDe({} as never)).toEqual([]);
    const v = vehiculosDe({ vehiculos: [{ n: 'Moto' }] } as never);
    expect(v[0]?.name).toBe('Moto');
    expect(v[0]?.objeto.endsWith(v[0]!.id)).toBe(true);
  });

  it('resolves kind, model line, readings and photos defensively', () => {
    expect(tipoDe({ tipo: 'moto' })).toBe('moto');
    expect(tipoDe({ tipo: 'nave' })).toBe('otro');
    expect(tipoDe({})).toBe('otro');
    expect(modeloLinea({ marca: 'A' })).toBe('A');
    expect(modeloLinea({ año: 2000 })).toBe('2000');
    expect(modeloLinea({})).toBe('');
    expect(lecturasDe({})).toEqual([]);
    expect(
      lecturasDe({ km: [null, { km: 'x', fecha: 'f' }, { km: 5, fecha: 'f' }] } as never),
    ).toHaveLength(1);
    expect(kmLinea({})).toBe('');
    expect(fotosVehiculo({})).toEqual([]);
    expect(fotosVehiculo({ fotos: [null, { src: 1 }, { src: 'a.jpg' }] } as never)).toHaveLength(1);
  });
});

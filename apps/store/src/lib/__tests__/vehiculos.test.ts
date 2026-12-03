import { describe, expect, it } from 'vitest';
import { AccionInvalida, aplicar, filaDeObjeto, renovacionesDe, type Datos } from '../inventario';
import { kmLinea, modeloLinea, vehiculosDe } from '../vehiculos';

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

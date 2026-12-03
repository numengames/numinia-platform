import { describe, expect, it } from 'vitest';
import { AccionInvalida, aplicar, filaDeObjeto, idsDeAnimales, type Datos } from '../inventario';
import { animalesDe, edadDe, seguridadDe, sexoLinea } from '../mascotas';

const base = (): Datos => ({
  mascotas: [{ n: 'Ratón A', especie: 'Ratón', sexo: 'macho', seguridad: 70 }],
});

describe('mascotas', () => {
  it('gives each animal an id from its name, numbered when repeated', () => {
    expect(idsDeAnimales([{ n: 'Ratón A' }, { n: 'Ratón A' }, { n: 'Luna' }])).toEqual([
      'raton-a',
      'raton-a-2',
      'luna',
    ]);
  });

  it('adds an animal and finds it by its address', () => {
    const { datos, id } = aplicar(base(), {
      accion: 'animal',
      n: 'Ratón H',
      especie: 'Ratón',
      sexo: 'hembra',
      seguridad: 60,
      nacimiento: '2026-10-01',
    });
    expect(id).toBe('raton-h');
    const row = filaDeObjeto(datos, 'mascotas/raton-h');
    expect(row?.['sexo']).toBe('hembra');
    expect(row?.['seguridad']).toBe(60);
  });

  it('refuses an animal without a name and an unknown sex', () => {
    expect(() => aplicar(base(), { accion: 'animal', n: ' ' })).toThrow(AccionInvalida);
    const { datos } = aplicar(base(), { accion: 'animal', n: 'X', sexo: 'quizá' });
    expect(filaDeObjeto(datos, 'mascotas/x')?.['sexo']).toBe('sin-saber');
  });

  it('a sex review updates the card to the latest review', () => {
    const { datos } = aplicar(base(), {
      accion: 'sexado',
      objeto: 'mascotas/raton-a',
      fecha: '2026-12-03',
      sexo: 'macho',
      seguridad: 95,
      nota: 'Testículos visibles',
    });
    const row = filaDeObjeto(datos, 'mascotas/raton-a')!;
    expect(row['seguridad']).toBe(95);
    expect((row['sexado'] as unknown[]).length).toBe(1);
    expect(() =>
      aplicar(base(), {
        accion: 'sexado',
        objeto: 'mascotas/nadie',
        fecha: '2026-12-03',
        sexo: 'macho',
      }),
    ).toThrow(AccionInvalida);
  });

  it('a care task on an animal lands in its row', () => {
    const { datos } = aplicar(base(), {
      accion: 'cuidado',
      objeto: 'mascotas/raton-a',
      tarea: 'Limpiar la jaula',
      cada: 1,
      ultima: '2026-12-01',
    } as never);
    expect((filaDeObjeto(datos, 'mascotas/raton-a')!['cuidados'] as unknown[]).length).toBe(1);
  });

  it('says sex, sureness and age in plain words', () => {
    const [a] = animalesDe({
      mascotas: [{ n: 'Ratón B', sexo: 'dudoso', seguridad: '70-75' }],
    } as never);
    expect(a!.objeto).toBe('mascotas/raton-b');
    expect(sexoLinea(a!.row)).toBe('Dudoso · 70-75 %');
    expect(seguridadDe(undefined)).toBe('');
    expect(edadDe('2026-10-01', '2026-12-03')).toBe('9 semanas');
    expect(edadDe('2025-01-01', '2026-12-03')).toBe('23 meses');
  });
});

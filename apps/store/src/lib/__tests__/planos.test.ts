import { describe, expect, it } from 'vitest';
import { MARCA, PASO, pasoEntre, type Planos } from '../planos';

const planos: Planos = {
  titulo: 't',
  fecha: '2026-01-01',
  estado: 'e',
  principios: [],
  segmentos: [],
  red: [],
  equipos: [],
  flujos: [
    { de: 'a', a: 'b', paso: 'si', d: 'exact' },
    { de: 'a', a: '*', paso: 'limitado', d: 'from a' },
    { de: '*', a: 'c', paso: 'minimo', d: 'to c' },
  ],
  servicios: [],
  salas: [],
  abiertas: [],
};

describe('planos', () => {
  it('resolves exact, wildcard and default flows', () => {
    expect(pasoEntre(planos, 'a', 'a')).toBeNull();
    expect(pasoEntre(planos, 'a', 'b')?.d).toBe('exact');
    expect(pasoEntre(planos, 'a', 'z')?.d).toBe('from a');
    expect(pasoEntre(planos, 'x', 'c')?.d).toBe('to c');
    expect(pasoEntre(planos, 'x', 'y')).toEqual({
      de: 'x',
      a: 'y',
      paso: 'no',
      d: 'Denegado por defecto',
    });
  });

  it('labels every step and mark', () => {
    expect(PASO.si.label).toBe('Permitido');
    expect(MARCA.pendiente).toBe('pendiente');
  });
});

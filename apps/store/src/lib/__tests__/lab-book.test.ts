import { describe, expect, it } from 'vitest';
import * as lab from '../lab';

describe('laboratory mission book', () => {
  it('counts a task once per topic without copying diary details', () => {
    const row = {
      tarea: 't_1234abcd',
      titulo: 'Ver la ficha',
      qa: 'plataforma',
      estado: 'en_curso',
      sesion: 'private',
    };
    expect(
      lab.labBook({
        enlaces: [
          row,
          { ...row, seg: 2 },
          { ...row, qa: 'motor' },
          null,
          { ...row, qa: 'otro' },
          { ...row, tarea: '' },
          { ...row, titulo: 0 },
          { ...row, estado: 'oops' },
        ],
      }),
    ).toEqual([
      {
        id: row.tarea,
        title: row.titulo,
        topic: 'plataforma',
        state: 'en curso',
        mission: null,
        candidates: [],
        validation: 'sin_datos',
        delivery: 'sin_datos',
        test: '',
      },
      {
        id: row.tarea,
        title: row.titulo,
        topic: 'motor',
        state: 'en curso',
        mission: null,
        candidates: [],
        validation: 'sin_datos',
        delivery: 'sin_datos',
        test: '',
      },
    ]);
    expect(lab.labBook(null)).toEqual([]);
    expect(lab.labBook({ enlaces: false })).toEqual([]);
  });
  it('does not let the last moment validate a different finding', () => {
    const done = {
      tarea: 't_a',
      titulo: 'Menú',
      qa: 'motor',
      estado: 'resuelta',
      mision: 'MIS-219',
      validacion: 'validada',
      entrega: 'en_qa',
    };
    const pending = { ...done, validacion: 'pendiente', entrega: 'local' };
    for (const enlaces of [
      [done, pending],
      [pending, done],
    ]) {
      expect(lab.labBook({ enlaces })).toMatchObject([
        { validation: 'pendiente', delivery: 'sin_datos' },
      ]);
    }
    expect(lab.labBook({ enlaces: [done, { ...done, mision: 'MIS-220' }] })).toMatchObject([
      { mission: null, validation: 'pendiente' },
    ]);
    expect(lab.labBook({ enlaces: [done, { ...done, validacion: 'devuelta' }] })).toMatchObject([
      { validation: 'devuelta' },
    ]);
  });
  it("names the next act in the workshop's words, never closing on a finished card", () => {
    const base: lab.LabMission = {
      id: 't_a',
      topic: 'motor',
      title: 'Menú',
      state: 'resuelta',
      mission: 'MIS-219',
      candidates: [],
      validation: 'pendiente',
      delivery: 'sin_datos',
      test: '',
    };
    const act = (change: Partial<lab.LabMission>): lab.LabAct =>
      lab.nextAct({ ...base, ...change }).act;
    expect(act({})).toBe('entrega');
    expect(act({ delivery: 'local' })).toBe('entrega');
    expect(act({ delivery: 'en_qa' })).toBe('probar');
    expect(lab.nextAct({ ...base, delivery: 'publicada' }).text).toContain('publicada');
    expect(lab.nextAct({ ...base, delivery: 'en_qa' }).text).toContain('mundo de QA');
    expect(act({ delivery: 'en_qa', validation: 'validada' })).toBe('validada');
    expect(lab.nextAct({ ...base, validation: 'validada' }).text).toContain('Oráculo');
    expect(act({ validation: 'devuelta' })).toBe('devuelta');
    expect(act({ state: 'en curso' })).toBe('trabajo');
    expect(act({ mission: null })).toBe('enlazar');
    expect(lab.nextAct({ ...base, mission: null, candidates: ['MIS-219'] }).text).toBe(
      'Falta confirmar su misión',
    );
    expect(act({ mission: null, validation: 'validada' })).toBe('enlazar');
  });
  it('carries the test to repeat only when it is a plain id or route', () => {
    const row = {
      tarea: 't_a',
      titulo: 'Menú',
      qa: 'motor',
      estado: 'resuelta',
      mision: 'MIS-219',
      prueba: 'vr-reloj-una-mano,vr-andar-mirando-abajo',
    };
    expect(lab.labBook({ enlaces: [row] })).toMatchObject([{ test: row.prueba }]);
    expect(lab.labBook({ enlaces: [{ ...row, prueba: '<img src=x>' }] })).toMatchObject([
      { test: '' },
    ]);
    expect(lab.labBook({ enlaces: [{ ...row, prueba: 7 }] })).toMatchObject([{ test: '' }]);
    expect(lab.labBook({ enlaces: [{ ...row, prueba: '' }, row] })).toMatchObject([
      { test: row.prueba },
    ]);
    expect(lab.labBook({ enlaces: [row, { ...row, prueba: 'otra' }] })).toMatchObject([
      { test: row.prueba },
    ]);
    expect(lab.labBook({ enlaces: [row, row] })).toMatchObject([{ test: row.prueba }]);
  });
});

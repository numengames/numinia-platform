/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest';
import { buildDecisionOwnRows, buildDecisionFicha } from '../decision-ficha';
import type { HouseRow } from '../house-data';

const mockDecision: HouseRow = {
  id: 'D-001',
  t: 'Decisión de prueba',
  dec: 'Descripción de la decisión tomada',
  area: 'Tecnología',
  fecha: '2026-12-01',
  vals: ['seguridad', 'privacidad'],
  estado: 'vigente',
  ctx: 'Contexto de la decisión',
  alt: 'Alternativas consideradas',
  coste: 'Lo que cuesta esta decisión',
};

const labels = {
  area: 'Área',
  date: 'Fecha',
  values: 'Valores',
  status: 'Estado',
  context: 'Contexto',
  alternatives: 'Alternativas',
  cost: 'Coste',
};

describe('decision-ficha', () => {
  describe('buildDecisionOwnRows', () => {
    it('builds rows from decision data', () => {
      const rows = buildDecisionOwnRows(mockDecision, labels);
      expect(rows.length).toBeGreaterThanOrEqual(2);

      const areaRow = rows.find((r) => r.value === 'Tecnología');
      expect(areaRow).toBeDefined();

      const dateRow = rows.find((r) => r.value === '2026-12-01');
      expect(dateRow).toBeDefined();
    });

    it('includes values when present', () => {
      const rows = buildDecisionOwnRows(mockDecision, labels);
      const valuesRow = rows.find((r) => r.value.includes('seguridad'));
      expect(valuesRow).toBeDefined();
    });

    it('handles missing optional fields', () => {
      const minimal: HouseRow = { id: 'D-002', t: 'Mínimo' };
      const rows = buildDecisionOwnRows(minimal, labels);
      expect(rows).toHaveLength(0);
    });
  });

  describe('buildDecisionFicha', () => {
    it('builds a complete ficha from decision data', () => {
      const ficha = buildDecisionFicha(mockDecision, 'es', labels);
      expect(ficha.family).toBe('concepts');
      expect(ficha.type).toBe('decision');
      expect(ficha.id).toBe('D-001');
      expect(ficha.name).toBe('Decisión de prueba');
      expect(ficha.summary).toBe('Descripción de la decisión tomada');
      expect(ficha.epistemic).toBe('Contexto de la decisión');
      expect(ficha.pragmatic).toBe('Alternativas consideradas');
    });

    it('defaults status to active when not specified', () => {
      const noStatus: HouseRow = { id: 'D-003', t: 'Sin estado' };
      const ficha = buildDecisionFicha(noStatus, 'es', labels);
      expect(ficha.status).toBe('active');
    });
  });
});

/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest';
import { buildMissionOwnRows, buildMissionFicha } from '../mission-ficha';
import type { HouseRow } from '../house-data';

const mockMission: HouseRow = {
  id: 'MIS-001',
  t: 'Misión de prueba',
  area: 'Desarrollo',
  tipo: 'feature',
  gremio: 'Ingeniería',
  esfuerzo: '3',
  prioridad: 'alta',
  verificacion: 'tests unitarios',
  bloqueo: '',
  depende: '',
  estado: 'doing',
  nota: 'Nota sobre la misión',
  objetivo: 'Objetivo de la misión',
  criterios: 'Criterios de aceptación',
  historia: 'Historia de usuario',
};

const labels = {
  area: 'Área',
  type: 'Tipo',
  effort: 'Esfuerzo',
  priority: 'Prioridad',
  verification: 'Verificación',
  blocked: 'Bloqueado',
  depends: 'Depende de',
  gremio: 'Gremio',
};

describe('mission-ficha', () => {
  describe('buildMissionOwnRows', () => {
    it('builds rows from mission data', () => {
      const rows = buildMissionOwnRows(mockMission, labels);
      expect(rows.length).toBeGreaterThanOrEqual(5);

      const areaRow = rows.find((r) => r.value === 'Desarrollo');
      expect(areaRow).toBeDefined();

      const tipoRow = rows.find((r) => r.value === 'feature');
      expect(tipoRow).toBeDefined();

      const gremioRow = rows.find((r) => r.value === 'Ingeniería');
      expect(gremioRow).toBeDefined();
    });

    it('handles missing optional fields', () => {
      const minimal: HouseRow = { id: 'MIS-002', t: 'Mínimo' };
      const rows = buildMissionOwnRows(minimal, labels);
      expect(rows).toHaveLength(0);
    });

    it('includes blocked and depends when present', () => {
      const blocked: HouseRow = {
        ...mockMission,
        bloqueo: 'Esperando API',
        depende: 'MIS-000',
      };
      const rows = buildMissionOwnRows(blocked, labels);

      const blockedRow = rows.find((r) => r.value === 'Esperando API');
      expect(blockedRow).toBeDefined();

      const dependsRow = rows.find((r) => r.value === 'MIS-000');
      expect(dependsRow).toBeDefined();
    });
  });

  describe('buildMissionFicha', () => {
    it('builds a complete ficha from mission data', () => {
      const ficha = buildMissionFicha(mockMission, 'es', labels);
      expect(ficha.family).toBe('activities-events');
      expect(ficha.type).toBe('mission');
      expect(ficha.id).toBe('MIS-001');
      expect(ficha.name).toBe('Misión de prueba');
      expect(ficha.summary).toBe('Nota sobre la misión');
    });

    it('uses title as summary when nota is missing', () => {
      const noNota: HouseRow = { id: 'MIS-003', t: 'Solo título' };
      const ficha = buildMissionFicha(noNota, 'es', labels);
      expect(ficha.summary).toBe('Solo título');
    });

    it('defaults status to active when not specified', () => {
      const noStatus: HouseRow = { id: 'MIS-004', t: 'Sin estado' };
      const ficha = buildMissionFicha(noStatus, 'es', labels);
      expect(ficha.status).toBe('active');
    });
  });
});

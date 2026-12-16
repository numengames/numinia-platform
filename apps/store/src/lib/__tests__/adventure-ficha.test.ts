/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest';
import {
  buildAdventureOwnRows,
  buildAdventureRelations,
  doorStateToStatus,
  buildAdventureFicha,
} from '../adventure-ficha';
import type { Adventure } from '@numinia/domain';

const mockAdventure: Adventure = {
  id: 'door-1',
  seasonId: 'season-1',
  order: 1,
  name: {
    es: 'Puerta del Amanecer',
    en: 'Dawn Gate',
    ja: '夜明けの門',
    ko: '새벽의 문',
    'pt-br': 'Portão do Amanhecer',
  },
  description: {
    es: 'Una aventura épica',
    en: 'An epic adventure',
    ja: 'エピックな冒険',
    ko: '에픽 어드벤처',
    'pt-br': 'Uma aventura épica',
  },
  durationMinutes: 45,
  difficulty: 3,
  puzzle: 'logic',
  requiresPass: false,
  worldUrl: 'https://example.com/world',
  inPreparation: false,
  rewards: [],
};

const labels = {
  duration: 'Duración',
  difficulty: 'Dificultad',
  puzzle: 'Puzle',
  access: 'Acceso',
  minutes: '{m} minutos',
  passOnly: 'Solo pase',
  everyone: 'Todos',
};

const puzzleLabels = {
  none: 'Sin puzle',
  light: 'Ligero',
  medium: 'Medio',
  heavy: 'Pesado',
};

describe('adventure-ficha', () => {
  describe('buildAdventureOwnRows', () => {
    it('builds rows from adventure data', () => {
      const rows = buildAdventureOwnRows(mockAdventure, 'es', labels, puzzleLabels);
      expect(rows).toHaveLength(4);
      expect(rows[0]!.value).toBe('45 minutos');
      expect(rows[1]!.value).toContain('●●●○○');
      expect(rows[2]!.value).toBe('logic');
      expect(rows[3]!.value).toBe('Todos');
    });

    it('shows pass only for gated adventures', () => {
      const gated = { ...mockAdventure, requiresPass: true };
      const rows = buildAdventureOwnRows(gated, 'es', labels, puzzleLabels);
      expect(rows[3]!.value).toBe('Solo pase');
    });
  });

  describe('buildAdventureRelations', () => {
    it('builds occurs-in relation when worldUrl exists', () => {
      const relations = buildAdventureRelations(mockAdventure, 'Test World', '/world');
      expect(relations).toHaveLength(1);
      expect(relations[0]!.verb).toBe('occurs-in');
      expect(relations[0]!.items[0]!.name).toBe('Test World');
    });

    it('returns empty array when no worldUrl', () => {
      const noWorld = { ...mockAdventure, worldUrl: null };
      const relations = buildAdventureRelations(noWorld, 'Test World', '/world');
      expect(relations).toHaveLength(0);
    });
  });

  describe('doorStateToStatus', () => {
    it('maps done to completed', () => {
      expect(doorStateToStatus('done')).toBe('completed');
    });
    it('maps current to active', () => {
      expect(doorStateToStatus('current')).toBe('active');
    });
    it('maps fog to unrevealed', () => {
      expect(doorStateToStatus('fog')).toBe('unrevealed');
    });
    it('maps locked to locked', () => {
      expect(doorStateToStatus('locked')).toBe('locked');
    });
  });

  describe('buildAdventureFicha', () => {
    it('builds a complete ficha from adventure data', () => {
      const ficha = buildAdventureFicha(
        mockAdventure,
        'current',
        'es',
        'Sesión Cero',
        'Mundo de Prueba',
        '/world',
        labels,
        puzzleLabels,
      );
      expect(ficha.family).toBe('activities-events');
      expect(ficha.type).toBe('adventure');
      expect(ficha.status).toBe('active');
      expect(ficha.id).toBe('door-1');
      expect(ficha.name).toBe('Puerta del Amanecer');
      expect(ficha.ownRows.length).toBe(4);
      expect(ficha.relations.length).toBe(1);
    });
  });
});

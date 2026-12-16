/**
 * Tests for world-ficha — building Ficha data from world cards.
 */

import { describe, test, expect } from 'vitest';
import { worldToFicha, isWorldOn, offReason } from '../world-ficha';
import type { WorldCard } from '../world-index';
import type { Community } from '../communities';

const mockCard: WorldCard = {
  id: 'test-world',
  name: 'Test World',
  state: 'on',
  inside: 5,
  ais: 1,
  cover: 'https://example.com/cover.jpg',
  url: 'https://test-world.numinia.com/',
  community: { id: 'test-community', name: 'Test Community' },
  city: false,
};

const mockCommunity = {
  id: 'test-community',
  name: 'Test Community',
  kind: { es: 'Estudio', en: 'Studio', ja: '', ko: '', 'pt-br': '' },
  places: [],
  summary: { es: 'A test community', en: 'A test community', ja: '', ko: '', 'pt-br': '' },
  links: [],
  state: 'ready',
  visibility: 'public',
  operator: undefined,
  image: undefined,
  weekly: [],
  sede: undefined,
  homeInProgress: false,
  home: undefined,
  archive: undefined,
  people: undefined,
} as unknown as Community;

const labels = {
  typeLabel: 'Mundo',
  summary: 'Un espacio virtual donde jugar y explorar',
  enters: 'Quién entra',
  keeper: 'Quién lo cuida',
  inside: 'Dentro ahora',
  machine: 'Máquina',
  runsOn: 'Corre en {machine}',
  capacity: 'Aforo',
  states: {
    on: 'encendido',
    off: 'apagado',
    works: 'en obras',
  },
  cityBadge: 'De la ciudad',
  unknown: 'Desconocido',
  whatYouCanDo: 'Explorar el mundo, interactuar con otros jugadores',
  whatYouLearn: 'Mecánicas de juego y navegación 3D',
};

describe('worldToFicha', () => {
  test('builds ficha from world card with all data', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, { name: 'bronte-xs' }, labels, 'es');

    expect(ficha.family).toBe('places');
    expect(ficha.type).toBe('world');
    expect(ficha.id).toBe('test-world');
    expect(ficha.name).toBe('Test World');
    expect(ficha.status).toBe('encendido');
    expect(ficha.summary).toBe('Un espacio virtual donde jugar y explorar');
    expect(ficha.owner).toBe('Test Community');
    expect(ficha.previewKind).toBe('3d');
  });

  test('includes inside count in own rows', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, null, labels, 'es');

    const insideRow = ficha.ownRows.find((row) => row.label.es === 'Dentro ahora');
    expect(insideRow).toBeDefined();
    expect(insideRow?.value).toBe('5');
  });

  test('includes keeper in own rows', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, null, labels, 'es');

    const keeperRow = ficha.ownRows.find((row) => row.label.es === 'Quién lo cuida');
    expect(keeperRow).toBeDefined();
    expect(keeperRow?.value).toBe('Test Community');
  });

  test('includes machine in own rows when present', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, { name: 'bronte-xs' }, labels, 'es');

    const machineRow = ficha.ownRows.find((row) => row.label.es === 'Máquina');
    expect(machineRow).toBeDefined();
    expect(machineRow?.value).toBe('Corre en bronte-xs');
  });

  test('omits machine from own rows when not present', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, null, labels, 'es');

    const machineRow = ficha.ownRows.find((row) => row.label.es === 'Máquina');
    expect(machineRow).toBeUndefined();
  });

  test('builds relation to community', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, null, labels, 'es');

    expect(ficha.relations).toHaveLength(1);
    expect(ficha.relations[0]?.verb).toBe('belongs-to');
    expect(ficha.relations[0]?.items[0]?.id).toBe('test-community');
    expect(ficha.relations[0]?.items[0]?.href).toBe('/es/communities/test-community/');
  });

  test('uses correct href prefix for English locale', () => {
    const ficha = worldToFicha(mockCard, mockCommunity, null, labels, 'en');

    expect(ficha.relations[0]?.items[0]?.href).toBe('/communities/test-community/');
  });

  test('handles world without community', () => {
    const ficha = worldToFicha(mockCard, undefined, null, labels, 'es');

    expect(ficha.owner).toBe('');
    expect(ficha.relations).toHaveLength(0);
  });

  test('handles off state', () => {
    const offCard: WorldCard = { ...mockCard, state: 'off' };
    const ficha = worldToFicha(offCard, mockCommunity, null, labels, 'es');

    expect(ficha.status).toBe('apagado');
  });

  test('handles works state', () => {
    const worksCard: WorldCard = { ...mockCard, state: 'works' };
    const ficha = worldToFicha(worksCard, mockCommunity, null, labels, 'es');

    expect(ficha.status).toBe('en obras');
  });

  test('handles null state', () => {
    const unknownCard: WorldCard = { ...mockCard, state: null };
    const ficha = worldToFicha(unknownCard, mockCommunity, null, labels, 'es');

    expect(ficha.status).toBe('Desconocido');
  });

  test('omits inside from own rows when null', () => {
    const noInsideCard: WorldCard = { ...mockCard, inside: null };
    const ficha = worldToFicha(noInsideCard, mockCommunity, null, labels, 'es');

    const insideRow = ficha.ownRows.find((row) => row.label.es === 'Dentro ahora');
    expect(insideRow).toBeUndefined();
  });
});

describe('isWorldOn', () => {
  test('returns true for on state', () => {
    expect(isWorldOn(mockCard)).toBe(true);
  });

  test('returns false for off state', () => {
    expect(isWorldOn({ ...mockCard, state: 'off' })).toBe(false);
  });

  test('returns false for works state', () => {
    expect(isWorldOn({ ...mockCard, state: 'works' })).toBe(false);
  });

  test('returns false for null state', () => {
    expect(isWorldOn({ ...mockCard, state: null })).toBe(false);
  });
});

describe('offReason', () => {
  const reasonLabels = {
    off: 'The world is turned off',
    works: 'The world is under maintenance',
    unknown: 'The world state is unknown',
  };

  test('returns null for on state', () => {
    expect(offReason(mockCard, reasonLabels)).toBeNull();
  });

  test('returns off message for off state', () => {
    expect(offReason({ ...mockCard, state: 'off' }, reasonLabels)).toBe('The world is turned off');
  });

  test('returns works message for works state', () => {
    expect(offReason({ ...mockCard, state: 'works' }, reasonLabels)).toBe(
      'The world is under maintenance',
    );
  });

  test('returns unknown message for null state', () => {
    expect(offReason({ ...mockCard, state: null }, reasonLabels)).toBe(
      'The world state is unknown',
    );
  });
});

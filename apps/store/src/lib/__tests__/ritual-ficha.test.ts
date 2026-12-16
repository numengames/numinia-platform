/**
 * Tests for ritual-ficha.ts — conversion of Ritual to Ficha format.
 */

import { describe, test, expect } from 'vitest';
import {
  ritualToFicha,
  ritualDateLarge,
  isPastRitual,
  ritualActionLabel,
  type RitualFichaLabels,
} from '../ritual-ficha';
import type { Ritual, Community } from '../communities';

/** Test labels in English. */
const labels: RitualFichaLabels = {
  typeEncounter: 'Encounter',
  statusUpcoming: 'Upcoming',
  statusHeld: 'Held',
  statusCancelled: 'Cancelled',
  startsAt: 'Starts',
  endsAt: 'Ends',
  duration: 'Duration',
  dayOne: '1 day',
  dayMany: '{n} days',
  location: 'Location',
  mode: 'Mode',
  modeInPerson: 'In person',
  modeOnline: 'Online',
  modeMixed: 'Mixed',
  programme: 'Programme',
  organizedBy: 'Organized by',
  occursIn: 'Occurs in',
  ofTheCity: "City's own",
};

/** Minimal valid community for testing. */
const baseCommunity: Community = {
  id: 'test-community',
  name: 'Test Community',
  kind: { en: 'Community', es: 'Comunidad' },
  places: ['online'],
  summary: { en: 'A test community', es: 'Una comunidad de prueba' },
  does: undefined,
  logo: undefined,
  logoGround: undefined,
  links: [],
  state: 'opened',
  visibility: 'public',
  operator: undefined,
  image: undefined,
  model: undefined,
  weekly: [],
  sede: undefined,
  homeInProgress: false,
  home: undefined,
  archive: undefined,
  people: undefined,
  team: undefined,
};

/** Minimal valid ritual for testing. */
const baseRitual: Ritual = {
  id: 'test-ritual',
  community: 'test-community',
  title: { en: 'Test Ritual', es: 'Ritual de prueba' },
  start: '2026-12-20',
  end: '2026-12-20',
  allDay: true,
  mode: 'online',
  status: 'upcoming',
  city: false,
  where: { en: 'Online', es: 'En línea' },
  programme: undefined,
  note: undefined,
  source: undefined,
  image: undefined,
};

describe('ritualToFicha', () => {
  test('converts a basic ritual to Ficha format', () => {
    const ficha = ritualToFicha(baseRitual, baseCommunity, 'en', labels);

    expect(ficha.family).toBe('activities-events');
    expect(ficha.type).toBe('Encounter');
    expect(ficha.status).toBe('Upcoming');
    expect(ficha.id).toBe('test-ritual');
    expect(ficha.name).toBe('Test Ritual');
  });

  test('uses held status when ritual is held', () => {
    const heldRitual: Ritual = { ...baseRitual, status: 'held' };
    const ficha = ritualToFicha(heldRitual, baseCommunity, 'en', labels);

    expect(ficha.status).toBe('Held');
  });

  test('uses cancelled status when cancelled flag is true', () => {
    const ficha = ritualToFicha(baseRitual, baseCommunity, 'en', labels, true);

    expect(ficha.status).toBe('Cancelled');
  });

  test('includes mode in ownRows', () => {
    const ficha = ritualToFicha(baseRitual, baseCommunity, 'en', labels);

    const modeRow = ficha.ownRows.find((r) => r.value === 'Online');
    expect(modeRow).toBeDefined();
  });

  test('maps in-person mode correctly', () => {
    const inPersonRitual: Ritual = { ...baseRitual, mode: 'in-person' };
    const ficha = ritualToFicha(inPersonRitual, baseCommunity, 'en', labels);

    const modeRow = ficha.ownRows.find((r) => r.value === 'In person');
    expect(modeRow).toBeDefined();
  });

  test('maps mixed mode correctly', () => {
    const mixedRitual: Ritual = { ...baseRitual, mode: 'mixed' };
    const ficha = ritualToFicha(mixedRitual, baseCommunity, 'en', labels);

    const modeRow = ficha.ownRows.find((r) => r.value === 'Mixed');
    expect(modeRow).toBeDefined();
  });

  test('includes city marker in ownRows for city events', () => {
    const cityRitual: Ritual = { ...baseRitual, city: true };
    const ficha = ritualToFicha(cityRitual, baseCommunity, 'en', labels);

    const cityRow = ficha.ownRows.find((r) => r.value === "City's own");
    expect(cityRow).toBeDefined();
  });

  test('creates organizes relation to community', () => {
    const ficha = ritualToFicha(baseRitual, baseCommunity, 'en', labels);

    const organizesRelation = ficha.relations.find((r) => r.verb === 'organizes');
    expect(organizesRelation).toBeDefined();
    expect(organizesRelation?.items[0]?.name).toBe('Test Community');
    expect(organizesRelation?.items[0]?.type).toBe('community');
  });

  test('respects locale for localized fields', () => {
    const ficha = ritualToFicha(baseRitual, baseCommunity, 'es', labels);

    expect(ficha.name).toBe('Ritual de prueba');
  });

  test('sets previewKind to image when ritual has image', () => {
    const imageRitual: Ritual = {
      ...baseRitual,
      image: { src: '/images/test.webp', alt: { en: 'Test', es: 'Prueba' } },
    };
    const ficha = ritualToFicha(imageRitual, baseCommunity, 'en', labels);

    expect(ficha.previewKind).toBe('image');
  });

  test('sets previewKind to schema when ritual has no image', () => {
    const ficha = ritualToFicha(baseRitual, baseCommunity, 'en', labels);

    expect(ficha.previewKind).toBe('schema');
  });

  test('includes programme in ownRows when present', () => {
    const programmeRitual: Ritual = {
      ...baseRitual,
      programme: { en: ['Step 1', 'Step 2'], es: ['Paso 1', 'Paso 2'] },
    };
    const ficha = ritualToFicha(programmeRitual, baseCommunity, 'en', labels);

    const programmeRow = ficha.ownRows.find((r) => r.value.includes('Step 1'));
    expect(programmeRow).toBeDefined();
  });
});

describe('ritualDateLarge', () => {
  test('extracts date components for English locale', () => {
    const result = ritualDateLarge(baseRitual, 'en');

    expect(result.day).toBe('20');
    expect(result.year).toBe('2026');
    // Month varies by locale format
    expect(result.month.length).toBeGreaterThan(0);
  });

  test('extracts date components for Spanish locale', () => {
    const result = ritualDateLarge(baseRitual, 'es');

    expect(result.day).toBe('20');
    expect(result.year).toBe('2026');
    expect(result.month.length).toBeGreaterThan(0);
  });

  test('handles timed rituals (non-allDay)', () => {
    const timedRitual: Ritual = {
      ...baseRitual,
      start: '2026-12-20T10:00:00Z',
      end: '2026-12-20T14:00:00Z',
      allDay: false,
    };
    const result = ritualDateLarge(timedRitual, 'en');

    expect(result.day).toBe('20');
    expect(result.year).toBe('2026');
  });
});

describe('isPastRitual', () => {
  test('returns true for held ritual', () => {
    const heldRitual: Ritual = { ...baseRitual, status: 'held' };
    expect(isPastRitual(heldRitual)).toBe(true);
  });

  test('returns false for upcoming ritual', () => {
    expect(isPastRitual(baseRitual)).toBe(false);
  });
});

describe('ritualActionLabel', () => {
  const actionLabels = {
    join: 'Join',
    held: 'Already held',
    cancelled: 'Cancelled',
  };

  test('returns join label for upcoming ritual', () => {
    expect(ritualActionLabel(baseRitual, false, actionLabels)).toBe('Join');
  });

  test('returns held label for held ritual', () => {
    const heldRitual: Ritual = { ...baseRitual, status: 'held' };
    expect(ritualActionLabel(heldRitual, false, actionLabels)).toBe('Already held');
  });

  test('returns cancelled label when cancelled', () => {
    expect(ritualActionLabel(baseRitual, true, actionLabels)).toBe('Cancelled');
  });
});

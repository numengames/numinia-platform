/**
 * Tests for community-ficha.ts — conversion of Community to Ficha format.
 */

import { describe, test, expect } from 'vitest';
import {
  communityToFicha,
  communityTypeLabel,
  hasHomeWorld,
  type CommunityFichaLabels,
} from '../community-ficha';
import type { Community, Ritual } from '../communities';

/** Test labels in English. */
const labels: CommunityFichaLabels = {
  typeCommunity: 'Community',
  typeFestival: 'Festival',
  typeConference: 'Conference',
  typeAssociation: 'Association',
  statusFounder: 'Founder',
  statusOpened: 'Opened',
  upcomingEncounters: 'Upcoming encounters',
  heldEncounters: 'Held encounters',
  places: 'Places',
  homeWorld: 'Home',
  homeInProgress: 'Under construction',
  homeToOpen: 'To open',
  operator: 'Operator',
  none: 'None',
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

describe('communityToFicha', () => {
  test('converts a basic community to Ficha format', () => {
    const ficha = communityToFicha(baseCommunity, [], 'en', labels);

    expect(ficha.family).toBe('agents');
    expect(ficha.type).toBe('Community');
    expect(ficha.status).toBe('Opened');
    expect(ficha.id).toBe('test-community');
    expect(ficha.name).toBe('Test Community');
    expect(ficha.summary).toBe('A test community');
  });

  test('uses founder status label when community is founder', () => {
    const founderCommunity: Community = { ...baseCommunity, state: 'founder' };
    const ficha = communityToFicha(founderCommunity, [], 'en', labels);

    expect(ficha.status).toBe('Founder');
  });

  test('uses Festival type for festival-kind communities', () => {
    const festivalCommunity: Community = {
      ...baseCommunity,
      kind: { en: 'Festival', es: 'Festival' },
    };
    const ficha = communityToFicha(festivalCommunity, [], 'en', labels);

    expect(ficha.type).toBe('Festival');
  });

  test('uses Conference type for conference-kind communities', () => {
    const conferenceCommunity: Community = {
      ...baseCommunity,
      kind: { en: 'Conference', es: 'Conferencia' },
    };
    const ficha = communityToFicha(conferenceCommunity, [], 'en', labels);

    expect(ficha.type).toBe('Conference');
  });

  test('includes rituals count in ownRows', () => {
    const rituals: Ritual[] = [
      { ...baseRitual, id: 'r1', status: 'upcoming' },
      { ...baseRitual, id: 'r2', status: 'held' },
    ];
    const ficha = communityToFicha(baseCommunity, rituals, 'en', labels);

    const upcomingRow = ficha.ownRows.find(
      (r) => r.value === '1' && r.label.en === 'Upcoming encounters',
    );
    const heldRow = ficha.ownRows.find((r) => r.value === '1' && r.label.en === 'Held encounters');
    expect(upcomingRow).toBeDefined();
    expect(heldRow).toBeDefined();
  });

  test('includes operator in ownRows when present', () => {
    const operatorCommunity: Community = { ...baseCommunity, operator: 'Test Operator' };
    const ficha = communityToFicha(operatorCommunity, [], 'en', labels);

    expect(ficha.authorship).toBe('Test Operator');
  });

  test('creates organizes relation for upcoming rituals', () => {
    const rituals: Ritual[] = [
      {
        ...baseRitual,
        id: 'r1',
        title: { en: 'Upcoming One', es: 'Próximo uno' },
        status: 'upcoming',
      },
    ];
    const ficha = communityToFicha(baseCommunity, rituals, 'en', labels);

    const organizesRelation = ficha.relations.find((r) => r.verb === 'organizes');
    expect(organizesRelation).toBeDefined();
    expect(organizesRelation?.items[0]?.name).toBe('Upcoming One');
  });

  test('respects locale for localized fields', () => {
    const ficha = communityToFicha(baseCommunity, [], 'es', labels);

    expect(ficha.summary).toBe('Una comunidad de prueba');
  });

  test('sets previewKind to image when community has image', () => {
    const imageCommunity: Community = {
      ...baseCommunity,
      image: { src: '/images/test.webp', alt: { en: 'Test', es: 'Prueba' } },
    };
    const ficha = communityToFicha(imageCommunity, [], 'en', labels);

    expect(ficha.previewKind).toBe('image');
  });

  test('sets previewKind to retrato when community has no image', () => {
    const ficha = communityToFicha(baseCommunity, [], 'en', labels);

    expect(ficha.previewKind).toBe('retrato');
  });
});

describe('communityTypeLabel', () => {
  test('returns localized kind label', () => {
    expect(communityTypeLabel(baseCommunity, 'en')).toBe('Community');
    expect(communityTypeLabel(baseCommunity, 'es')).toBe('Comunidad');
  });
});

describe('hasHomeWorld', () => {
  test('returns true for community with sede', () => {
    const sedeCommunity: Community = {
      ...baseCommunity,
      sede: { href: 'https://test.numinia.com', name: undefined, world: 'test-world' },
    };
    expect(hasHomeWorld(sedeCommunity)).toBe(true);
  });

  test('returns true for founder community', () => {
    const founderCommunity: Community = { ...baseCommunity, state: 'founder' };
    expect(hasHomeWorld(founderCommunity)).toBe(true);
  });

  test('returns false for community without sede and not founder', () => {
    expect(hasHomeWorld(baseCommunity)).toBe(false);
  });
});

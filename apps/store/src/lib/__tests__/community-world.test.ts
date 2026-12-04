/**
 * «Mundos» of a community: one world each, read from the register, the founder's plaza or a
 * written proposal — never from the till's placements, never another community's.
 */

import { describe, expect, it } from 'vitest';
import {
  PROPOSED_WORLDS,
  communityWorldCard,
  otherWorldCards,
  worldIdOf,
  worldOwnerOf,
  type WorldlyCommunity,
} from '../community-world';
import type { WorldCard } from '../world-index';

const community = (extra: Partial<WorldlyCommunity> = {}): WorldlyCommunity => ({
  id: 'trgcon',
  name: 'TRGCON',
  state: 'opened',
  ...extra,
});

const listed = (id: string, extra: Partial<WorldCard> = {}): WorldCard => ({
  id,
  name: 'La Nave',
  state: 'on',
  inside: 3,
  ais: 1,
  cover: 'https://trgcon.numinia.com/cover.webp',
  url: 'https://trgcon.numinia.com/',
  community: { id: 'numen-games', name: 'Numen Games' },
  city: true,
  ...extra,
});

describe('the one world of a community', () => {
  it('is the register’s home world, before anything else', () => {
    expect(worldIdOf(community({ sede: { world: 'trgcon' } }))).toBe('trgcon');
    expect(worldIdOf(community({ id: 'active-inference', sede: { world: 'own-home' } }))).toBe(
      'own-home',
    );
  });

  it('is the city’s plaza for the founder', () => {
    expect(worldIdOf(community({ id: 'numen-games', state: 'founder' }))).toBe('agora-plaza');
  });

  it('is a proposal when the register names none', () => {
    expect(worldIdOf(community({ id: 'active-inference' }))).toBe('active-inference-symposium');
    // A home with an address but no fleet world names no world: the proposal stands.
    expect(worldIdOf(community({ id: 'active-inference', sede: {} }))).toBe(
      'active-inference-symposium',
    );
  });

  it('is none for a community with no world yet, and never a property of the table’s prototype', () => {
    expect(worldIdOf(community({ id: 'arcasiles' }))).toBeNull();
    expect(worldIdOf(community({ id: 'adigital' }))).toBeNull();
    expect(worldIdOf(community({ id: 'constructor' }))).toBeNull();
    expect(worldIdOf(community({ id: 'toString' }))).toBeNull();
  });

  it('proposes only worlds that carry the community’s own name', () => {
    for (const [id, world] of Object.entries(PROPOSED_WORLDS)) {
      expect(world.startsWith(id), `${id} → ${world}`).toBe(true);
    }
  });
});

describe('whose a world is', () => {
  const house = community({ id: 'numen-games', state: 'founder', sede: { world: 'portfolio' } });
  const symposium = {
    ...community({ id: 'active-inference' }),
    worlds: [{ world: 'ecosistema' }, {}],
  };
  const plain = community({ id: 'vic', sede: { world: 'vic' } });

  it('is the community whose home it is, the founder included', () => {
    expect(worldOwnerOf([plain, house], 'portfolio')).toBe('numen-games');
    expect(worldOwnerOf([plain, house], 'vic')).toBe('vic');
  });

  it('is the one whose other worlds name it, when it is nobody’s home', () => {
    expect(worldOwnerOf([plain, symposium], 'ecosistema')).toBe('active-inference');
  });

  it('is nobody when the register does not name it', () => {
    expect(worldOwnerOf([plain, symposium, house], 'atlantis-library')).toBeNull();
    expect(worldOwnerOf([], 'portfolio')).toBeNull();
  });
});

describe('the card of a community’s world', () => {
  it('is none for a community with no world', () => {
    expect(communityWorldCard(community({ id: 'arcasiles' }), [listed('trgcon')])).toBeNull();
  });

  it('is the index’s card for a world it lists, under this community whoever the till says holds it', () => {
    const card = communityWorldCard(community({ sede: { world: 'trgcon' } }), [
      listed('agora-plaza'),
      listed('trgcon'),
    ]);
    expect(card).toEqual({
      id: 'trgcon',
      name: 'La Nave',
      state: 'on',
      inside: 3,
      ais: 1,
      cover: 'https://trgcon.numinia.com/cover.webp',
      url: 'https://trgcon.numinia.com/',
      community: { id: 'trgcon', name: 'TRGCON' },
      city: false,
    });
  });

  it('is the founder’s own card for the plaza, kept for the city', () => {
    const card = communityWorldCard(
      community({ id: 'numen-games', name: 'Numen Games', state: 'founder' }),
      [listed('agora-plaza', { city: false, community: { id: 'x', name: 'X' } })],
    );
    expect(card).toMatchObject({
      id: 'agora-plaza',
      city: true,
      community: { id: 'numen-games', name: 'Numen Games' },
    });
  });

  it('never shows another world of the index as this community’s', () => {
    const card = communityWorldCard(community({ sede: { world: 'trgcon' } }), [
      listed('agora-plaza'),
    ]);
    expect(card).toMatchObject({ id: 'trgcon', state: null, url: null, inside: null });
  });

  it('says only what the register says when the index does not list the world', () => {
    expect(
      communityWorldCard(
        community({ sede: { world: 'trgcon' }, image: { src: '/images/communities/trgcon.webp' } }),
        [],
        'https://trgcon.numinia.com/',
      ),
    ).toEqual({
      id: 'trgcon',
      name: 'Trgcon',
      state: null,
      inside: null,
      ais: null,
      cover: '/images/communities/trgcon.webp',
      url: 'https://trgcon.numinia.com/',
      community: { id: 'trgcon', name: 'TRGCON' },
      city: false,
    });
    expect(communityWorldCard(community({ id: 'active-inference' }), [])).toMatchObject({
      id: 'active-inference-symposium',
      name: 'Active Inference Symposium',
      cover: null,
      url: null,
    });
  });
});

describe('the other worlds of a community', () => {
  const others = [
    { world: 'symposium', name: 'Symposium 2026', href: 'http://127.0.0.1:8871/' },
    { world: 'ecosystem', href: null },
  ];

  it('come after its home, in the file’s order, under this community, with what the register says', () => {
    const cards = otherWorldCards(community({ sede: { world: 'trgcon' } }), others, []);
    expect(
      cards.map((card) => [card.id, card.name, card.url, card.community.id, card.city]),
    ).toEqual([
      ['symposium', 'Symposium 2026', 'http://127.0.0.1:8871/', 'trgcon', false],
      ['ecosystem', 'Ecosystem', null, 'trgcon', false],
    ]);
  });

  it('wear the index’s card when it lists them, and never repeat the home or each other', () => {
    const cards = otherWorldCards(
      community({ sede: { world: 'trgcon' } }),
      [{ world: 'trgcon', href: null }, ...others, { world: 'symposium', href: null }],
      [listed('symposium')],
    );
    expect(cards.map((card) => card.id)).toEqual(['symposium', 'ecosystem']);
    expect(cards[0]).toMatchObject({ name: 'La Nave', state: 'on', inside: 3, city: false });
    expect(cards[0]?.community).toEqual({ id: 'trgcon', name: 'TRGCON' });
  });

  it('are none when the register lists none', () => {
    expect(otherWorldCards(community(), [], [listed('trgcon')])).toEqual([]);
  });
});

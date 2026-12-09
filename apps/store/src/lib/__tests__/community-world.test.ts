/**
 * «Mundos» of a community: the worlds the register says are its own, and what a visitor may
 * do with each — open it, or find it «Por abrir».
 */

import { AGORA_PLAZA } from '@numinia/domain';
import { describe, expect, it } from 'vitest';
import { pick, type Localized } from '../communities';
import {
  communityWorlds,
  homeWorldOf,
  worldOwnerOf,
  type WorldlyCommunity,
} from '../community-world';
import type { WorldCard } from '../world-index';

const HOUSE: WorldlyCommunity = {
  id: 'numen-games',
  name: 'Numen Games',
  state: 'founder',
  worlds: [],
};
const ARCASILES: WorldlyCommunity = {
  id: 'arcasiles',
  name: 'Arcasiles',
  state: 'opened',
  worlds: [{ world: 'arcasiles' }],
  image: { src: '/images/communities/arcasiles.webp' },
};
const AI: WorldlyCommunity = {
  id: 'active-inference',
  name: 'Active Inference Institute',
  state: 'opened',
  worlds: [
    { world: 'lemuria-academy', name: { en: 'Lemuria Academy', es: 'Academia Lemuria' } },
    { world: 'active-inference-symposium' },
    { world: 'active-inference-ecosystem', name: { en: 'Ecosystem', es: 'Ecosistema' } },
  ],
};
const VIC: WorldlyCommunity = {
  id: 'vic',
  name: 'VIC',
  state: 'opened',
  sede: { href: 'https://vic.numinia.com/', world: 'vic', name: { en: 'The Hall', es: 'La Sala' } },
  worlds: [],
  image: { src: '/images/communities/vic.webp' },
};
const NONE: WorldlyCommunity = { id: 'none', name: 'None', state: 'opened', worlds: [] };

const card = (id: string, extra: Partial<WorldCard> = {}): WorldCard => ({
  id,
  name: id.toUpperCase(),
  state: 'off',
  inside: null,
  ais: null,
  cover: null,
  url: `https://${id}.numinia.com/`,
  community: { id: 'till-says', name: 'Till says' },
  city: false,
  ...extra,
});

const says = (name: Localized): string => pick(name, 'es');

describe('the home of a community', () => {
  it('is its live home in the fleet, else the first of its worlds, else the plaza for the founder', () => {
    expect(homeWorldOf(VIC)).toBe('vic');
    expect(homeWorldOf(AI)).toBe('lemuria-academy');
    expect(homeWorldOf(HOUSE)).toBe(AGORA_PLAZA.id);
    expect(
      homeWorldOf({
        ...HOUSE,
        sede: { href: 'https://portfolio.numinia.com/', world: 'portfolio' },
      }),
    ).toBe('portfolio');
  });

  it('is none for a community with no world: it never borrows another one', () => {
    expect(homeWorldOf(NONE)).toBeNull();
    expect(homeWorldOf({ ...NONE, sede: { href: 'https://x.example/' } })).toBeNull();
  });
});

describe('whose a world is', () => {
  const all = [HOUSE, ARCASILES, AI, VIC, NONE];

  it('is the community that has it as its home, or lists it', () => {
    expect(worldOwnerOf(all, 'vic')).toBe('vic');
    expect(worldOwnerOf(all, 'arcasiles')).toBe('arcasiles');
    expect(worldOwnerOf(all, 'active-inference-ecosystem')).toBe('active-inference');
    expect(worldOwnerOf(all, AGORA_PLAZA.id)).toBe('numen-games');
  });

  it('is nobody for a world the register does not name', () => {
    expect(worldOwnerOf(all, 'demo')).toBeNull();
  });
});

describe('the worlds a community shows', () => {
  it('wears a listed world as the index draws it, under this community', () => {
    const [only] = communityWorlds(VIC, [card('vic', { state: 'on', inside: 3 })], says);
    expect(only).toEqual({
      kind: 'open',
      card: expect.objectContaining({
        id: 'vic',
        state: 'on',
        inside: 3,
        community: { id: 'vic', name: 'VIC' },
        city: false,
      }),
    });
  });

  it('keeps the register\u2019s live address for a world the index does not list', () => {
    const [only] = communityWorlds(VIC, [], says);
    expect(only).toEqual({
      kind: 'open',
      card: expect.objectContaining({
        id: 'vic',
        name: 'La Sala',
        state: null,
        inside: null,
        cover: '/images/communities/vic.webp',
        url: 'https://vic.numinia.com/',
      }),
    });
  });

  it('names an unlisted live home by its id when the register gives it no name', () => {
    const house = {
      ...HOUSE,
      sede: { href: 'https://portfolio.numinia.com/', world: 'portfolio' },
    };
    const [only] = communityWorlds(house, [], says);
    expect(only).toMatchObject({ kind: 'open', card: { name: 'Portfolio', city: true } });
  });

  it('leaves a world only the register names «Por abrir», with no address', () => {
    expect(communityWorlds(ARCASILES, [], says)).toEqual([
      { kind: 'pending', id: 'arcasiles', name: 'Arcasiles' },
    ]);
  });

  it('opens the founder\u2019s plaza at the city\u2019s address when the index does not list it', () => {
    const [plaza] = communityWorlds(HOUSE, [], says);
    expect(plaza).toMatchObject({
      kind: 'open',
      card: { id: AGORA_PLAZA.id, url: AGORA_PLAZA.worldUrl, city: true },
    });
  });

  it('lists the home first and the others after it, in the file\u2019s order, each once', () => {
    const worlds = communityWorlds(
      AI,
      [card('active-inference-symposium', { state: 'off' })],
      says,
    );
    expect(worlds.map((world) => (world.kind === 'open' ? world.card.id : world.id))).toEqual([
      'lemuria-academy',
      'active-inference-symposium',
      'active-inference-ecosystem',
    ]);
    expect(worlds.map((world) => world.kind)).toEqual(['pending', 'open', 'pending']);
    expect(worlds[0]).toMatchObject({ name: 'Academia Lemuria' });
    expect(worlds[2]).toMatchObject({ name: 'Ecosistema' });
    expect(worlds[1]).toMatchObject({ card: { city: false } });
  });

  it('says nothing for a community with no world', () => {
    expect(communityWorlds(NONE, [card('demo')], says)).toEqual([]);
  });
});

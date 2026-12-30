/**
 * The one menu: a path in, the place and its menu out. The city, you, a
 * community (its pages and its management), «+», and the game's shelf at
 * the bottom of the city's menu, where the house and the Codex live.
 */

import { describe, expect, it } from 'vitest';
import { HOUSE_ID, placeName, placeOf, placeWords } from '../place-menu';

const ids = (path: string, group?: string): string[] =>
  placeOf('es', path)
    .items.filter((entry) => group === undefined || entry.group === group)
    .map((entry) => entry.id);

describe('the words', () => {
  it('speaks Spanish, English, Japanese, Korean and Portuguese', () => {
    expect(placeWords('es').worlds).toBe('Mundos');
    expect(placeWords('es').venues).toBe('Mundos');
    expect(placeWords('en').worlds).toBe('Worlds');
    expect(placeWords('ja').you).toBe('あなた');
    expect(placeWords('ja').agenda).toBe('あなたの予定');
    expect(placeWords('ko').summary).toBe('개요');
    expect(placeWords('pt-br').yourWorlds).toBe('Seus mundos');
    expect(placeWords('pt-br').character).toBe('Personagem');
    // Read once, kept; what has no translation yet reads English.
    expect(placeWords('ja')).toBe(placeWords('ja'));
    expect(placeWords('ko').lab).toBe('Lab');
  });

  it('names the place in the locale of the page', () => {
    expect(placeName('ja', placeOf('ja', '/lap/'), null)).toBe('あなた');
    expect(placeName('pt-br', placeOf('pt-br', '/'), null)).toBe('A cidade');
  });
});

describe('the city', () => {
  it('lists its four places, then the game', () => {
    expect(ids('/')).toEqual([
      'now',
      'communities',
      'encounters',
      'worlds',
      'character',
      'videogame',
      'codex',
      'platform',
      'platform-archon',
    ]);
    expect(ids('/', 'main')).toEqual(['now', 'communities', 'encounters', 'worlds']);
    expect(ids('/', 'game')).toEqual(['character', 'videogame', 'codex']);
    expect(placeOf('es', '/lap/seasons/')).toMatchObject({ kind: 'city', current: 'videogame' });
    // The platform's management hangs at the city's foot, for the ranks that run it.
    expect(ids('/', 'foot')).toEqual(['platform', 'platform-archon']);
    expect(
      placeOf('es', '/')
        .items.filter((entry) => entry.group === 'foot')
        .map((entry) => entry.ranks),
    ).toEqual(['oracle', 'archon']);
    // The updates and the house hang from the footer's signature, yet keep the city's menu and a crumb.
    expect(placeOf('es', '/updates/')).toMatchObject({
      kind: 'city',
      current: 'updates',
      crumb: 'Novedades',
    });
    expect(placeOf('es', '/lap/codex/').crumb).toBeUndefined();
    expect(placeOf('es', '/').items.find((entry) => entry.id === 'codex')?.label).toBe(
      'Juego de rol',
    );
    expect(placeOf('es', '/updates/').current).toBe('updates');
  });

  it('lights the page you are on, or the section a page sits under, or nothing', () => {
    expect(placeOf('es', '/').current).toBe('now');
    expect(placeOf('es', '/mundos/').current).toBe('worlds');
    expect(placeOf('es', '/mundos/una-sala/').current).toBe('worlds');
    expect(placeOf('es', '/live/').current).toBe('now');
    expect(placeOf('es', '/rituals/uno/').current).toBe('encounters');
    expect(placeOf('es', '/legal/privacy/').current).toBeNull();
    expect(placeOf('es', '/lap/session/').kind).toBe('city');
  });
});

describe('the game and the house', () => {
  it('draws the house as any community: its own menu, not the city’s', () => {
    const view = placeOf('es', `/communities/${HOUSE_ID}/`);
    expect(view).toMatchObject({
      kind: 'org',
      community: HOUSE_ID,
      managing: false,
      current: 'cover',
    });
    expect(placeOf('es', `/communities/${HOUSE_ID}/normas/`).current).toBe('terms');
  });

  it('opens the archive as a room of its own for every community, and lights it on every page inside', () => {
    for (const id of [HOUSE_ID, 'numen-games', 'active-inference']) {
      const view = placeOf('es', `/communities/${id}/`);
      expect(view.items.find((entry) => entry.id === 'archive')).toMatchObject({
        path: `/communities/${id}/archivo/`,
        rel: 'archivo/',
      });
      expect(placeOf('es', `/communities/${id}/archivo/`).current).toBe('archive');
      expect(placeOf('es', `/communities/${id}/archivo/missions/mis-161/`).current).toBe('archive');
    }
  });

  it('opens the Codex under the city’s menu, with no community and nothing to run', () => {
    const view = placeOf('es', '/lap/codex/manual/');
    expect(view.kind).toBe('city');
    expect(view.community).toBeNull();
    expect(view.current).toBe('codex');
    expect(view.items.some((entry) => entry.runs)).toBe(false);
  });
});

describe('you', () => {
  it('lists what is yours and lights the screen, the summary only on its own page', () => {
    expect(ids('/lap/')).toEqual([
      'summary',
      'your-communities',
      'agenda',
      'your-worlds',
      'balance',
      'settings',
    ]);
    // The platform's rooms left your menu for the city's foot.
    expect(placeOf('es', '/lap/').items.some((entry) => entry.group === 'house')).toBe(false);
    expect(placeOf('es', '/lap/').current).toBe('summary');
    // The character is the role game's: the city's menu carries it.
    expect(placeOf('es', '/lap/character/').kind).toBe('city');
    expect(placeOf('es', '/lap/character/').current).toBe('character');
    expect(placeOf('es', '/saldo/recarga/').current).toBe('balance');
    expect(placeOf('es', '/lap/quiet-room/').current).toBeNull();
    // The city's figures count the city: they keep the city's menu.
    expect(placeOf('es', '/lap/stats/').kind).toBe('city');
  });
});

const LINES = [
  'cover',
  'members',
  'encounters',
  'worlds',
  'bazaar',
  'archive',
  'terms',
  'summary',
  'balance',
  'lab',
  'settings',
];

describe('a community', () => {
  it('lists its pages; the cover is lit unless the address is another page of it', () => {
    const view = placeOf('es', '/communities/active-inference/');
    expect(view).toMatchObject({
      kind: 'org',
      community: 'active-inference',
      managing: false,
      current: 'cover',
    });
    expect(view.items.map((entry) => entry.id)).toEqual(LINES);
    // Worlds are one public page for everyone, the one who runs the community included.
    const worlds = view.items.find((entry) => entry.id === 'worlds');
    expect(worlds).toMatchObject({
      path: '/communities/active-inference/mundos/',
      rel: 'mundos/',
    });
    expect(worlds?.runPath).toBeUndefined();
    // Other lines with tools still lead to them for whoever runs the community.
    expect(view.items.find((entry) => entry.id === 'members')?.runPath).toBe('/panel/gente/');
    // What is theirs alone waits for whoever runs it; the rest is anyone's.
    expect(view.items.filter((entry) => entry.runs).map((entry) => entry.id)).toEqual([
      'summary',
      'balance',
      'lab',
      'settings',
    ]);
    expect(view.items.find((entry) => entry.id === 'settings')?.label).toBe('Ajustes');
    expect(placeOf('es', '/communities/active-inference/normas/').current).toBe('terms');
    expect(placeOf('es', '/communities/active-inference/mundos/').current).toBe('worlds');
  });

  it('lights the line that now holds the agents and the things of a community', () => {
    const at = (rel: string) => placeOf('es', `/communities/active-inference/${rel}`).current;
    expect(at('agentes/una/')).toBe('members');
    for (const rel of [
      'inventario/una/',
      'llaves/',
      'mascotas/',
      'planos/',
      'software/',
      'vehiculos/',
    ])
      expect(at(rel), rel).toBe('bazaar');
    expect(placeOf('es', '/panel/agentes/').current).toBe('members');
  });

  it('draws the same lines in the panel, where the address names no community', () => {
    const view = placeOf('es', '/panel/sedes/');
    expect(view).toMatchObject({ kind: 'org', community: null, managing: true, current: 'worlds' });
    expect(view.items.map((entry) => entry.id)).toEqual(LINES);
    expect(placeOf('es', '/panel/sedes/una/').current).toBe('worlds');
    // A line with tools is the tools; a public page waits for the browser to name the community.
    expect(view.items.find((entry) => entry.id === 'members')).toMatchObject({
      path: '/panel/gente/',
      keepsOrg: true,
    });
    expect(view.items.find((entry) => entry.id === 'archive')).toMatchObject({
      path: '/communities/',
      rel: 'archivo/',
    });
    expect(placeOf('es', '/panel/').current).toBe('summary');
    // In the panel the worlds line is the venues screen, the tools of whoever runs the community.
    expect(view.items.find((entry) => entry.id === 'worlds')).toMatchObject({
      path: '/panel/sedes/',
      keepsOrg: true,
    });
    expect(placeOf('es', '/panel/miembros/').current).toBe('members');
    expect(placeOf('es', '/panel/roles/').current).toBe('settings');
  });

  it('draws the platform as a place of its own, neither yours nor a community’s', () => {
    const view = placeOf('es', '/lap/admin/census/');
    expect(view).toMatchObject({
      kind: 'platform',
      community: null,
      managing: false,
      current: 'house-census',
    });
    expect(view.items.map((entry) => entry.id)).toEqual([
      'house-communities',
      'house-census',
      'house-worlds',
      'house-servers',
      'house-prices',
      'house-assets',
      'house-lab',
      'house-settings',
    ]);
    // Each room names its ranks, and the place its own name; its settings sit at the foot.
    expect(view.items.every((entry) => entry.ranks !== undefined)).toBe(true);
    expect(view.items.filter((entry) => entry.group === 'foot').map((entry) => entry.id)).toEqual([
      'house-settings',
    ]);
    expect(placeOf('es', '/lap/admin/settings/').current).toBe('house-settings');
    expect(placeName('es', view, null)).toBe('Numinia');
  });
});

describe('«+»', () => {
  it('lists what can be created and lights the first step by default', () => {
    expect(ids('/crear/')).toEqual(['what', 'community', 'encounter', 'world']);
    expect(placeOf('es', '/crear/').current).toBe('what');
    expect(placeOf('es', '/crear/encuentro/').current).toBe('encounter');
    expect(placeOf('es', '/crear/otra-cosa/').current).toBe('what');
  });
});

describe('the place’s name', () => {
  it('names the city, you and «+» by their word, a community by its own name', () => {
    expect(placeName('es', placeOf('es', '/'), null)).toBe('La ciudad');
    expect(placeName('es', placeOf('es', '/lap/'), null)).toBe('Tú');
    expect(placeName('es', placeOf('es', '/crear/'), null)).toBe('Crear');
    expect(
      placeName('es', placeOf('es', '/communities/active-inference/'), 'Active Inference'),
    ).toBe('Active Inference');
    expect(placeName('en', placeOf('en', '/panel/'), null)).toBe('Community');
  });
});

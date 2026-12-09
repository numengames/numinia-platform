/**
 * The one skeleton: which place a page belongs to, the menu of that place in
 * its fixed order, and the line the page lights. Menu order is pinned here:
 * a reordered menu is a product decision, not a refactor.
 */

import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import { placeName, placeOf, type PlaceView } from '../place-menu';

const ids = (view: PlaceView, group?: string): string[] =>
  view.items.filter((entry) => group === undefined || entry.group === group).map((e) => e.id);

describe('the city', () => {
  const view = placeOf('es', '/communities/');

  it('lists what happens in every community, then the game, then the platform at the foot', () => {
    expect(view.kind).toBe('city');
    expect(ids(view, 'main')).toEqual(['now', 'communities', 'encounters', 'worlds']);
    expect(ids(view, 'game')).toEqual(['character', 'videogame', 'codex']);
    expect(ids(view, 'foot')).toEqual(['platform']);
  });

  it('keeps the platform line for the ranks that run the platform only', () => {
    const line = view.items.find((entry) => entry.id === 'platform');
    expect(line?.ranks).toBe('archon oracle');
    expect(line?.path).toBe('/lap/admin/census/');
  });

  it('keeps the personal lines out of the city menu (notices are the bell, settings are yours)', () => {
    const all = ids(view);
    expect(all).not.toContain('notices');
    expect(all).not.toContain('settings');
    expect(all).not.toContain('balance');
  });

  it('lights the line the page is, and the game lines for the game pages', () => {
    expect(view.current).toBe('communities');
    expect(placeOf('es', '/').current).toBe('now');
    expect(placeOf('es', '/mundos/').current).toBe('worlds');
    expect(placeOf('es', '/lap/character/').current).toBe('character');
    expect(placeOf('es', '/lap/seasons/').current).toBe('videogame');
    expect(placeOf('es', '/lap/codex/').current).toBe('codex');
  });

  it('keeps the city menu for the pages that hang from it, lighting the section they belong to', () => {
    expect(placeOf('es', '/live/').current).toBe('now');
    expect(placeOf('es', '/rituals/some-ritual/').current).toBe('encounters');
    expect(placeOf('es', '/how-it-works/').current).toBeNull();
  });

  it('draws the city and lights nothing on its quiet pages, even under the game or yours', () => {
    for (const path of ['/updates/', '/lap/stats/']) {
      const quiet = placeOf('es', path);
      expect(quiet.kind).toBe('city');
      expect(quiet.current).toBeNull();
    }
    expect(placeOf('es', '/lap/session/').kind).toBe('city');
  });
});

describe('you', () => {
  it('is five lines and the account foot, with no notices, character or look and language', () => {
    const view = placeOf('es', '/belong/');
    expect(view.kind).toBe('you');
    expect(ids(view, 'main')).toEqual(['summary']);
    expect(ids(view, 'own')).toEqual(['your-communities', 'agenda', 'your-worlds']);
    expect(ids(view, 'foot')).toEqual(['balance', 'settings']);
    expect(view.items.map((entry) => entry.label)).toEqual([
      'Resumen',
      'Tus comunidades',
      'Tu agenda',
      'Tus mundos',
      'Saldo',
      'Ajustes',
    ]);
  });

  it('lights each room, and the summary on the overview page', () => {
    expect(placeOf('es', '/lap/').current).toBe('summary');
    expect(placeOf('es', '/belong/').current).toBe('your-communities');
    expect(placeOf('es', '/agenda/').current).toBe('agenda');
    expect(placeOf('es', '/mis-mundos/').current).toBe('your-worlds');
    expect(placeOf('es', '/saldo/').current).toBe('balance');
    expect(placeOf('es', '/lap/settings/').current).toBe('settings');
  });

  it('lights nothing on a room with no line (the notices, the balance’s inner pages)', () => {
    expect(placeOf('es', '/notifications/').current).toBeNull();
    expect(placeOf('es', '/saldo/historial/').current).toBe('balance');
  });
});

describe('a community', () => {
  const view = placeOf('es', '/communities/numen-games/');

  it('is its cover, who, when, where, its rules — and the way into its management at the foot', () => {
    expect(view.kind).toBe('org');
    expect(view.community).toBe('numen-games');
    expect(view.managing).toBe(false);
    expect(ids(view, 'main')).toEqual(['cover', 'members', 'encounters', 'worlds', 'terms']);
    expect(ids(view, 'foot')).toEqual(['manage']);
    expect(view.items.find((entry) => entry.id === 'manage')?.runs).toBe(true);
  });

  it('points «Mundos» at the city’s list of worlds, where the page points today', () => {
    expect(view.items.find((entry) => entry.id === 'worlds')?.path).toBe('/mundos/');
  });

  it('leads whoever runs it from the public lines to their tools', () => {
    const run = Object.fromEntries(view.items.map((entry) => [entry.id, entry.runPath]));
    expect(run['members']).toBe('/panel/gente/');
    expect(run['encounters']).toBe('/panel/encuentros/');
    expect(run['worlds']).toBe('/panel/sedes/');
    expect(run['cover']).toBeUndefined();
    expect(run['terms']).toBeUndefined();
  });

  it('lights the cover, and its rules page', () => {
    expect(view.current).toBe('cover');
    expect(placeOf('es', '/communities/numen-games/normas/').current).toBe('terms');
    expect(placeOf('es', '/communities/numen-games/algo-sin-linea/').current).toBe('cover');
    // Under two lines at once, the longest address wins.
    expect(placeOf('es', '/communities/numen-games/normas/historial/').current).toBe('terms');
  });
});

describe('a community’s management', () => {
  const view = placeOf('es', '/panel/');

  it('is seven lines under the same menu, each keeping the organization', () => {
    expect(view.kind).toBe('org');
    expect(view.managing).toBe(true);
    expect(view.community).toBeNull();
    expect(ids(view)).toEqual([
      'summary',
      'people',
      'encounters',
      'venues',
      'agents',
      'balance',
      'settings',
    ]);
    expect(view.items.every((entry) => entry.keepsOrg === true)).toBe(true);
    expect(ids(view, 'foot')).toEqual(['settings']);
  });

  it('lights the line each screen is, and the line a screen with none is lit under', () => {
    expect(view.current).toBe('summary');
    expect(placeOf('es', '/panel/gente/').current).toBe('people');
    expect(placeOf('es', '/panel/ajustes/').current).toBe('settings');
    expect(placeOf('es', '/panel/miembros/').current).toBe('people');
    expect(placeOf('es', '/panel/roles/').current).toBe('settings');
  });
});

describe('«+»', () => {
  const view = placeOf('es', '/crear/');

  it('is what to create, then a community, an encounter and a world', () => {
    expect(view.kind).toBe('create');
    expect(ids(view)).toEqual(['what', 'community', 'encounter', 'world']);
  });

  it('lights the step the page is, and the first one by default', () => {
    expect(view.current).toBe('what');
    expect(placeOf('es', '/crear/encuentro/').current).toBe('encounter');
  });
});

describe('the platform’s rooms', () => {
  const view = placeOf('es', '/lap/admin/servers/');

  it('are a place of their own, each room for the ranks that hold it', () => {
    expect(view.kind).toBe('platform');
    expect(ids(view)).toEqual(['census', 'worlds', 'servers', 'prices', 'assets']);
    expect(view.items.find((entry) => entry.id === 'census')?.ranks).toBe('archon oracle');
    expect(view.items.find((entry) => entry.id === 'servers')?.ranks).toBe('oracle');
    expect(view.current).toBe('servers');
  });

  it('lights nothing on a room with no line', () => {
    expect(placeOf('es', '/lap/admin/otra/').current).toBeNull();
  });
});

describe('the place’s name', () => {
  it('is the city’s, yours, «+», the platform’s or the community’s own', () => {
    expect(placeName('es', placeOf('es', '/'), null)).toBe('La ciudad');
    expect(placeName('es', placeOf('es', '/belong/'), null)).toBe('Tú');
    expect(placeName('es', placeOf('es', '/crear/'), null)).toBe('Crear');
    expect(placeName('es', placeOf('es', '/lap/admin/census/'), null)).toBe('Numinia');
    expect(placeName('es', placeOf('es', '/communities/x/'), 'La Casa')).toBe('La Casa');
    expect(placeName('es', placeOf('es', '/panel/'), null)).toBe('Comunidad');
  });
});

describe('every language', () => {
  it('words every line of every place', () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const path of [
        '/',
        '/belong/',
        '/communities/x/',
        '/panel/',
        '/crear/',
        '/lap/admin/census/',
      ]) {
        for (const entry of placeOf(locale, path).items) {
          expect(entry.label.trim(), `${locale} ${path} ${entry.id}`).not.toBe('');
        }
      }
    }
  });

  it('puts the same lines in the same order whatever the language', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(ids(placeOf(locale, '/'))).toEqual(ids(placeOf('es', '/')));
      expect(ids(placeOf(locale, '/belong/'))).toEqual(ids(placeOf('es', '/belong/')));
    }
  });
});

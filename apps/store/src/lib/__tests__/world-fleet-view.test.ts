import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLEET_VIEW_UI } from '../../i18n/fleet-view';
import {
  FLEET_FILTERS,
  FLEET_ROOM,
  fleetHref,
  fleetTokens,
  NEW_WORLD_PAGE,
  newWorldHref,
} from '../world-fleet-view';
import { narrowList } from '../list-toolbar';
import { readHomes } from '../mundos';

const src = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('the page that creates a world', () => {
  it('opens for a community when one is named, encoded', () => {
    expect(newWorldHref(NEW_WORLD_PAGE)).toBe('/crear/mundo/');
    expect(newWorldHref('/es/crear/mundo/', null)).toBe('/es/crear/mundo/');
    expect(newWorldHref('/es/crear/mundo/', 'a&b')).toBe('/es/crear/mundo/?comunidad=a%26b');
  });
});

describe('the fleet filter of /mundos/', () => {
  const home = (listed: boolean, closed: boolean) => ({ listed, private: closed });

  it('says each row’s state and visibility', () => {
    expect(fleetTokens({ stopped: false, home: home(true, false) })).toEqual(['fleet:published']);
    expect(fleetTokens({ stopped: true, home: home(true, true) })).toEqual([
      'fleet:off',
      'fleet:private',
    ]);
    expect(fleetTokens({ stopped: false, home: null })).toEqual(['fleet:private']);
    expect(fleetTokens({ stopped: false, home: home(false, false) })).toEqual([]);
    expect(fleetTokens({ stopped: false, home: undefined })).toEqual([]);
  });

  it('narrows to the chosen options and shows the whole fleet with none', () => {
    const rows = [home(true, false), home(true, true), null].map((value) => ({
      text: '',
      filters: fleetTokens({ stopped: false, home: value }),
    }));
    const shown = (ids: readonly string[]) => narrowList(rows, [FLEET_FILTERS], '', ids).matches;
    expect(shown(['fleet:published'])).toEqual([true, false, false]);
    expect(shown(['fleet:private'])).toEqual([false, true, true]);
    expect(shown([])).toEqual([true, true, true]);
  });

  it('keeps the privacy the gated placements answer says', () => {
    const one = {
      worldId: 'w1',
      accountId: 'a1',
      accountName: 'A',
      placedAt: '2026-01-01T00:00:00Z',
    };
    expect(readHomes({ homes: [{ ...one, private: true }] })?.[0]?.private).toBe(true);
    expect(readHomes({ homes: [{ ...one, private: false }] })?.[0]).toEqual(one);
  });

  it('opens the worlds room, keeping what is asked of it', () => {
    expect(fleetHref(`/es${FLEET_ROOM}`)).toBe('/es/lap/admin/worlds/');
    expect(fleetHref(FLEET_ROOM, { filter: 'fleet:off' })).toBe(
      '/lap/admin/worlds/?filter=fleet%3Aoff',
    );
  });

  it('has every word in five languages', () => {
    for (const words of Object.values(FLEET_VIEW_UI)) {
      expect(Object.keys(words)).toEqual(Object.keys(FLEET_VIEW_UI.es));
      expect(Object.values(words).every(Boolean)).toBe(true);
    }
  });
});

describe('no private data in the public page', () => {
  const index = src('components/mundos/WorldsIndex.astro');

  it('draws the house’s page from the public index', () => {
    expect(index).toContain('const house = asker?.house === true && !mine;');
    expect(index).toContain('? { ...(await loadWorldIndex()), personal: true }');
  });

  it('gives the list no fleet data, only links', () => {
    expect(src('components/mundos/WorldsList.astro')).not.toMatch(
      /_fleet|api\/admin|loadWorldIndex/,
    );
  });
});

/**
 * The one trail: place › tab › the page, only for a page inside a tab.
 */

import { describe, expect, it } from 'vitest';
import { placeName, placeOf } from '../place-menu';
import { trailOf } from '../trail';

const view = (path: string) => placeOf('es', path);

describe('a page inside a tab', () => {
  it("links a community's place to its cover and the tab to THAT community's tab", () => {
    const v = view('/communities/trgcon/mundos/');
    expect(trailOf('es', v, 'TRGCON', 'Trgcon')).toEqual({
      place: { label: 'TRGCON', href: '/es/communities/trgcon/' },
      tab: { label: 'Mundos', href: '/es/communities/trgcon/mundos/' },
      current: 'Trgcon',
    });
  });

  it('links encounters to the community calendar without a cover detour', () => {
    const v = { ...view('/communities/trgcon/'), current: 'encounters' };
    expect(trailOf('en', v, 'TRGCON', 'A dinner')?.tab).toEqual({
      label: 'Encuentros',
      href: '/communities/trgcon/encuentros/',
    });
  });

  it('draws the city and its tab for a world with no community', () => {
    const v = view('/mundos/some-world/');
    expect(trailOf('es', v, placeName('es', v, null), 'Some world')).toEqual({
      place: { label: 'La ciudad', href: '/es/' },
      tab: { label: 'Mundos', href: '/es/mundos/' },
      current: 'Some world',
    });
  });

  it("draws the platform's place and tab", () => {
    const v = view('/lap/admin/assets/');
    expect(trailOf('es', v, placeName('es', v, null), 'Una pieza')).toMatchObject({
      place: { label: 'Numinia', href: '/es/lap/admin/communities/' },
      tab: { label: 'Assets', href: '/es/lap/admin/assets/' },
    });
  });

  it('takes a tab of its own when the menu has no line for it', () => {
    const v = view('/archive/x/');
    const bazaar = { label: 'Bazar', href: '/es/bazaar/' };
    expect(trailOf('es', v, 'La ciudad', 'Un modelo', bazaar)).toEqual({
      place: { label: 'La ciudad', href: '/es/' },
      tab: bazaar,
      current: 'Un modelo',
    });
  });
});

describe('a page that hangs from the place or is no page of one', () => {
  it('leaves the tab out when the lit line is the place home', () => {
    const v = view('/communities/trgcon/');
    expect(v.current).toBe('cover');
    expect(trailOf('es', v, 'TRGCON', 'Algo')?.tab).toBeNull();
  });

  it('leaves the tab out when it only repeats the page', () => {
    const v = view('/crear/encuentro/');
    const lit = v.items.find((entry) => entry.id === v.current);
    expect(lit).toBeDefined();
    expect(trailOf('es', v, 'Crear', lit?.label)?.tab).toBeNull();
  });

  it('leaves the tab out when the menu lights nothing', () => {
    const v = view('/updates/x/');
    const quiet = { ...v, current: null };
    expect(trailOf('es', quiet, 'La ciudad', 'Algo')?.tab).toBeNull();
  });

  it('draws nothing without a current item: the page is a tab or a home', () => {
    expect(trailOf('es', view('/communities/trgcon/mundos/'), 'TRGCON', undefined)).toBeNull();
    expect(trailOf('es', view('/communities/trgcon/mundos/'), 'TRGCON', '')).toBeNull();
  });

  it("draws nothing in a community's management", () => {
    expect(trailOf('es', view('/panel/ajustes/'), 'Comunidad', 'Algo')).toBeNull();
  });

  it('draws nothing for a place with no menu', () => {
    const empty = { ...view('/'), items: [] };
    expect(trailOf('es', empty, 'La ciudad', 'Algo')).toBeNull();
  });
});

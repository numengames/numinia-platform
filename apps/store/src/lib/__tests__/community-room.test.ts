import { describe, expect, it } from 'vitest';
import { communityRoom } from '../community-room';
import { LANGUAGE_ORDER } from '../languages';
import { localeHref } from '../app-nav';

const rooms = ['software', 'inventario', 'llaves', 'planos', 'mascotas', 'vehiculos', 'archivo'];

describe('the public room frame', () => {
  it.each(LANGUAGE_ORDER)('keeps the %s route and community on the way back', (locale) => {
    for (const id of ['fixture-oak', 'fixture-elm']) {
      const home = localeHref(locale, `/communities/${id}/`);
      for (const room of rooms) {
        expect(communityRoom(`${home}${room}/`, id)).toEqual({ locale, home });
      }
    }
  });

  it('only reads an exact leading locale, never part of a name or detail', () => {
    const home = '/communities/es-club/';
    expect(communityRoom(`${home}software/ja/`, 'es-club')).toEqual({ locale: 'en', home });
    expect(communityRoom('/es-extra/communities/es-club/software/', 'es-club')).toEqual({
      locale: 'en',
      home,
    });
  });
});

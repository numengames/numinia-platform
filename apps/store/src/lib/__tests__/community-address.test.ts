import { describe, expect, it } from 'vitest';
import { addressFrom, NEW_COMMUNITY_CARD } from '../community-address';
import { parseCommunity } from '../communities';

describe('addressFrom', () => {
  it('makes the address from the name: lowercase, no accents, hyphens', () => {
    expect(addressFrom('Logia del Búho Ñandú', [])).toBe('logia-del-buho-nandu');
    expect(addressFrom('  ¡Mad Tech Campus! ', [])).toBe('mad-tech-campus');
    expect(addressFrom('P1', [])).toBe('p1');
  });

  it('gives a name with no letter or digit a plain address', () => {
    expect(addressFrom('¿¡!?', [])).toBe('comunidad');
  });

  it('adds -2, -3… when the address is taken', () => {
    expect(addressFrom('Numen Games', ['numen-games'])).toBe('numen-games-2');
    expect(addressFrom('Numen Games', ['numen-games', 'numen-games-2'])).toBe('numen-games-3');
  });

  it('keeps within the register’s 63 characters, the number too', () => {
    const long = 'a'.repeat(70);
    expect(addressFrom(long, [])).toBe('a'.repeat(63));
    expect(addressFrom(long, ['a'.repeat(63)])).toBe(`${'a'.repeat(61)}-2`);
    const cut = `${'b'.repeat(61)} c`;
    expect(addressFrom(cut, [])).toBe(`${'b'.repeat(61)}-c`);
    expect(addressFrom(cut, [`${'b'.repeat(61)}-c`])).toBe(`${'b'.repeat(61)}-2`);
  });

  it('always answers an id the register accepts', () => {
    for (const name of ['Á', '---x---', 'Ünïcödé 2026', '¿¡!?']) {
      expect(addressFrom(name, [])).toMatch(/^[a-z0-9][a-z0-9-]{0,62}$/);
    }
  });
});

describe('NEW_COMMUNITY_CARD', () => {
  it('is a card the register accepts with nothing but a name', () => {
    const card = parseCommunity('nueva', {
      name: 'Nueva',
      kind: NEW_COMMUNITY_CARD.kind,
      summary: NEW_COMMUNITY_CARD.summary,
      places: [...NEW_COMMUNITY_CARD.places],
      visibility: 'house',
    });
    expect(card.places).toEqual(['online']);
    expect(card.kind.es).toBe('Comunidad');
  });
});

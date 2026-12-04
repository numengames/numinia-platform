/**
 * House community cards (2026-12-01): what the pages read of
 * GET /api/community-cards, and which text of a card goes where.
 */

import { describe, expect, it } from 'vitest';
import {
  cardLang,
  cardPlaceShort,
  cardPlacesLine,
  cardSearchText,
  cardText,
  readOverlayCards,
  cardDoes,
  logoUrl,
} from '../community-overlay';

const raw = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  communityId: 'prueba',
  name: 'Prueba',
  kind: { es: 'Comunidad', en: 'Community' },
  summary: { es: 'Un resumen', en: 'A summary' },
  places: ['madrid', 'online'],
  links: [{ label: 'Web', href: 'https://prueba.example' }],
  published: true,
  editedBy: '0x1',
  editedAt: '2026-12-01T10:00:00.000Z',
  ...extra,
});

describe('reading the cards', () => {
  it('reads the well formed cards of the answer', () => {
    expect(readOverlayCards({ ok: true, cards: [raw()] })).toEqual([
      {
        id: 'prueba',
        name: 'Prueba',
        kind: { es: 'Comunidad', en: 'Community' },
        summary: { es: 'Un resumen', en: 'A summary' },
        places: ['madrid', 'online'],
        links: [{ label: 'Web', href: 'https://prueba.example' }],
        does: null,
        logo: null,
      },
    ]);
  });

  it('reads the sentence on what it does, and the logo a community uploaded as its own address', () => {
    const key = 'ab'.repeat(16);
    const [card] = readOverlayCards({
      ok: true,
      cards: [raw({ does: { es: 'Hace cosas.', en: '' }, logo: key })],
    });
    expect(card?.does).toEqual({ es: 'Hace cosas.', en: null });
    expect(card?.logo).toBe(logoUrl('prueba', key));
    const [none] = readOverlayCards({
      ok: true,
      cards: [raw({ does: { es: '', en: 7 }, logo: 'not-a-key' })],
    });
    expect(none?.does).toBeNull();
    expect(none?.logo).toBeNull();
    const [odd] = readOverlayCards({ ok: true, cards: [raw({ does: 'x', logo: null })] });
    expect(odd?.does).toBeNull();
  });

  it('reads nothing from an answer that is not the list', () => {
    for (const odd of [null, 'x', [], {}, { ok: false }, { ok: true }, { ok: true, cards: 'no' }]) {
      expect(readOverlayCards(odd)).toEqual([]);
    }
  });

  it('skips a card out of shape and keeps the others', () => {
    const cards = readOverlayCards({
      ok: true,
      cards: [
        'nope',
        raw({ communityId: '' }),
        raw({ name: 7 }),
        raw({ kind: { es: 'solo' } }),
        raw({ kind: 'x' }),
        raw({ summary: { en: 'only' } }),
        raw({ places: ['nowhere'] }),
        raw({ places: 'madrid' }),
        raw({ communityId: 'buena' }),
      ],
    });
    expect(cards.map((card) => card.id)).toEqual(['buena']);
  });

  it('drops the places it does not know and the links that are not https', () => {
    const [card] = readOverlayCards({
      ok: true,
      cards: [
        raw({
          places: ['mesa', 'nowhere'],
          links: [
            { label: 'Ok', href: 'https://ok.example' },
            { label: 'Http', href: 'http://no.example' },
            { label: 'Js', href: 'javascript:alert(1)' },
            { label: '', href: 'https://x.example' },
            { href: 'https://x.example' },
            { label: 'No href' },
            'x',
          ],
        }),
      ],
    });
    expect(card?.places).toEqual(['mesa']);
    expect(card?.links).toEqual([{ label: 'Ok', href: 'https://ok.example' }]);
  });

  it('takes a card without links as a card with none', () => {
    const [card] = readOverlayCards({ ok: true, cards: [raw({ links: undefined })] });
    expect(card?.links).toEqual([]);
  });
});

describe('the sentence on what it does', () => {
  const both = { es: 'Hace.', en: 'Does.' };
  it('is the card’s in the page’s language', () => {
    expect(cardDoes(both, 'es', 'viejo')).toBe('Hace.');
    expect(cardDoes(both, 'en', '')).toBe('Does.');
  });

  it('is the card’s other language only when the card leaves this one blank and the page shows none', () => {
    expect(cardDoes({ es: null, en: 'Does.' }, 'es', '  ')).toBe('Does.');
    expect(cardDoes({ es: 'Hace.', en: null }, 'en', '')).toBe('Hace.');
    expect(cardDoes({ es: null, en: 'Does.' }, 'es', 'Built.')).toBeUndefined();
    expect(cardDoes({ es: null, en: null }, 'es', '')).toBeUndefined();
  });

  it('leaves the page alone without a sentence, for its own language or for an unmarked line', () => {
    expect(cardDoes(null, 'es', '')).toBeUndefined();
    expect(cardDoes(both, 'own', '')).toBeUndefined();
    expect(cardDoes(both, undefined, '')).toBeUndefined();
  });
});

describe('which text goes where', () => {
  it('Spanish and English pages take the card’s own language', () => {
    expect(cardLang({ en: 'a', es: 'b' }, 'es')).toBe('es');
    expect(cardLang({ en: 'a', es: 'b' }, 'en')).toBe('en');
  });

  it('another language keeps the register’s text when it has one, else the English', () => {
    expect(cardLang({ en: 'a', es: 'b', ja: 'c' }, 'ja')).toBe('own');
    expect(cardLang({ en: 'a', es: 'b' }, 'ja')).toBe('en');
    expect(cardLang({ en: 'a', es: 'b', 'pt-br': 'c' }, 'ko')).toBe('en');
  });

  it('gives the card’s text for es and en, nothing for the page’s own or for what is unmarked', () => {
    const kind = { es: 'Comunidad', en: 'Community' };
    expect(cardText(kind, 'es')).toBe('Comunidad');
    expect(cardText(kind, 'en')).toBe('Community');
    expect(cardText(kind, 'own')).toBeUndefined();
    expect(cardText(kind, undefined)).toBeUndefined();
  });

  it('writes the places in the page’s language and the search text in lower case', () => {
    const [card] = readOverlayCards({ ok: true, cards: [raw()] });
    if (card === undefined) throw new Error('no card');
    expect(cardPlacesLine(card, 'es')).toBe('Madrid, España · En línea, desde todo el mundo');
    expect(cardPlacesLine(card, 'ja')).toBe('Madrid, Spain · Online, from anywhere');
    expect(cardPlaceShort('buenos-aires', 'es')).toBe('Buenos Aires');
    expect(cardSearchText(card, 'es')).toBe(
      'prueba comunidad un resumen madrid, españa · en línea, desde todo el mundo',
    );
    expect(cardSearchText(card, 'pt-br')).toContain('a summary');
  });
});

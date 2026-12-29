import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import { ARTE } from '../../components/lap/admin/baraja-arte';
import { DECK_UI } from '../../i18n/deck';
import { artIn, deckLocale, deckSay, nameCard, typeCard } from '../deck-words';

const source = (path: string): string =>
  readFileSync(new URL(`../../components/${path}`, import.meta.url), 'utf8');

/** A card as the client sees it: elements found by selector, their attributes kept. */
function fakeCard(words: string | null) {
  const found = new Map<string, Map<string, string>>();
  const element = (selector: string) => {
    const attributes = found.get(selector) ?? new Map<string, string>();
    found.set(selector, attributes);
    return {
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
      getAttribute: () => words,
    };
  };
  const root = { querySelector: element } as unknown as ParentNode;
  const read = (selector: string, name = 'aria-label') => found.get(selector)?.get(name);
  return { root, read };
}

describe('the deck’s words', () => {
  it('keeps the Spanish text as it was', () => {
    const { art, ...words } = DECK_UI.es;
    expect(words).toEqual({
      note: 'Nota',
      notes: 'Notas',
      whatIs: 'Qué es',
      openPage: 'Abrir',
      turn: 'Girar',
      turnBack: 'Volver al anverso',
      front: 'Anverso: {name}',
      back: 'Reverso: {name}',
      type: 'Tipo: {kind}',
      open: '{name}: abrir la ficha',
      openFrom: '{title}: abrir la ficha de {name}',
      number: 'Número de colección: {n}',
      community: 'Comunidad',
      progress: '{label}: {current} de {total}',
    });
    for (const [key, label] of Object.entries(art)) {
      expect(ARTE[key]).toContain(`aria-label="${label}"`);
    }
  });

  it('has its own in each of the other four languages', () => {
    for (const locale of SUPPORTED_LOCALES.filter((one) => one !== 'es')) {
      const words = DECK_UI[locale];
      for (const key of ['turn', 'turnBack', 'open', 'openFrom', 'number', 'community'] as const) {
        expect(words[key], `${locale} ${key}`).not.toBe(DECK_UI.es[key]);
      }
      for (const [key, label] of Object.entries(words.art)) {
        expect(label, `${locale} ${key}`).not.toBe(DECK_UI.es.art[key]);
      }
      expect(Object.keys(words.art)).toEqual(Object.keys(DECK_UI.es.art));
    }
  });

  it('takes the caller’s language, else the page’s, else English', () => {
    expect(deckLocale('ko', 'en')).toBe('ko');
    expect(deckLocale(undefined, 'pt-br')).toBe('pt-br');
    expect(deckLocale('xx', undefined)).toBe('en');
  });

  it('fills a sentence without reading the name as a pattern', () => {
    expect(deckSay('{name}: x {other}', { name: 'a $& b' })).toBe('a $& b: x {other}');
  });

  it('labels a drawing in the reader’s language, and leaves an unknown one alone', () => {
    const diary = ARTE['diario'] as string;
    expect(artIn('diario', diary, 'en')).toContain('aria-label="Open journal with notes"');
    expect(artIn('diario', diary, 'es')).toBe(diary);
    expect(artIn('nada', '<svg/>', 'en')).toBe('<svg/>');
  });

  it('renames and retypes a card with the words the card carries', () => {
    const card = fakeCard(JSON.stringify(DECK_UI.en));
    nameCard(card.root, 'Acme');
    typeCard(card.root, 'Guild');
    expect(card.read('.bj-anverso')).toBe('Front: Acme');
    expect(card.read('.bj-reverso')).toBe('Back: Acme');
    expect(card.read('.bj-anverso .bj-nombre')).toBe('Acme: open details');
    expect(card.read('.bj-anverso .bj-tipo')).toBe('Type: Guild');
    expect(card.read('.bj-anverso .bj-tipo', 'data-bj-ayuda')).toBe('Type: Guild');
  });

  it('changes nothing on a card without words', () => {
    const card = fakeCard(null);
    nameCard(card.root, 'Acme');
    typeCard(card.root, 'Guild');
    expect(card.read('.bj-anverso')).toBeUndefined();
    expect(card.read('.bj-anverso .bj-tipo')).toBeUndefined();
  });

  it('stands a card with faces or words missing', () => {
    const holder = { getAttribute: () => JSON.stringify(DECK_UI.en) };
    for (const words of [holder, null]) {
      const root = {
        querySelector: (selector: string) => (selector === '[data-bj-words]' ? words : null),
      } as unknown as ParentNode;
      expect(() => nameCard(root, 'Acme')).not.toThrow();
      expect(() => typeCard(root, 'Guild')).not.toThrow();
    }
  });
});

describe('the cards use them', () => {
  it('the deck card says nothing in a fixed language', () => {
    const card = source('lap/admin/CartaBaraja.astro');
    const markup = card.slice(card.indexOf('\n---\n'), card.indexOf('<style'));
    expect(markup).not.toMatch(
      /Girar"|Volver al|Anverso:|Reverso:|Tipo:|abrir la ficha|>Comunidad</,
    );
    expect(card).toContain('data-bj-words={JSON.stringify(words)}');
  });
});

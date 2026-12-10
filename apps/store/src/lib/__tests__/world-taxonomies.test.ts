import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import {
  difficultyLabel,
  labelIn,
  labelled,
  parseWorldTaxonomies,
  taxonomyLabel,
  TAXONOMY_ID,
  type WorldTaxonomies,
} from '../world-taxonomies';

const FILE = new URL('../../content/world-taxonomies.yaml', import.meta.url);
const RAW = readFileSync(FILE, 'utf8');
const SHIPPED = parseWorldTaxonomies(RAW) as WorldTaxonomies;

const MIN = `
version: 1
status: provisional
worldTypes: [{ id: adventure, label: { es: Aventura, en: Adventure } }]
experienceTypes: []
genres: []
mechanicFamilies:
  - { id: exploration, label: { es: Exploración, en: Exploration, ja: 探索 } }
  - { id: narrative_choice, label: { es: Decisión, en: Choice } }
playModes: []
structures: []
difficultyDimensions: []
difficultyLevels:
  - { level: 1, label: { es: Introductoria, en: Introductory } }
`;

describe('the shipped taxonomies file', () => {
  it('holds: it is read, provisional, and every taxonomy has entries', () => {
    expect(SHIPPED).not.toBeNull();
    expect(SHIPPED.status).toBe('provisional');
    for (const name of [
      'worldTypes',
      'experienceTypes',
      'genres',
      'mechanicFamilies',
      'playModes',
      'structures',
      'difficultyDimensions',
    ] as const) {
      expect(SHIPPED[name].length, name).toBeGreaterThan(0);
    }
    expect(SHIPPED.difficultyLevels.map((entry) => entry.level)).toEqual([1, 2, 3, 4, 5]);
  });

  it('labels every entry in the five locales and keeps its ids stable-shaped and unique', () => {
    const all = [
      ...SHIPPED.worldTypes,
      ...SHIPPED.experienceTypes,
      ...SHIPPED.genres,
      ...SHIPPED.mechanicFamilies,
      ...SHIPPED.playModes,
      ...SHIPPED.structures,
      ...SHIPPED.difficultyDimensions,
      ...SHIPPED.difficultyLevels,
    ];
    for (const entry of all) {
      for (const locale of SUPPORTED_LOCALES) expect(entry.label[locale], locale).toBeTruthy();
    }
    for (const list of [
      SHIPPED.worldTypes,
      SHIPPED.experienceTypes,
      SHIPPED.genres,
      SHIPPED.mechanicFamilies,
      SHIPPED.playModes,
      SHIPPED.structures,
      SHIPPED.difficultyDimensions,
    ]) {
      for (const entry of list) expect(entry.id).toMatch(TAXONOMY_ID);
      expect(new Set(list.map((entry) => entry.id)).size).toBe(list.length);
    }
  });

  it('names the values the first profile uses', () => {
    expect(taxonomyLabel(SHIPPED, 'worldTypes', 'adventure', 'es')).toBe('Aventura');
    expect(taxonomyLabel(SHIPPED, 'experienceTypes', 'escape_room', 'en')).toBe('Escape room');
    for (const id of [
      'exploration',
      'observation',
      'interpretation',
      'manipulation',
      'platforming',
      'narrative_choice',
    ]) {
      expect(taxonomyLabel(SHIPPED, 'mechanicFamilies', id, 'en'), id).not.toBeNull();
    }
    expect(difficultyLabel(SHIPPED, 1, 'es')).toBe('Introductoria');
  });
});

describe('parseWorldTaxonomies', () => {
  it('reads a minimal file', () => {
    const read = parseWorldTaxonomies(MIN);
    expect(read?.worldTypes).toEqual([
      { id: 'adventure', label: { es: 'Aventura', en: 'Adventure' } },
    ]);
  });

  it('is null when the text is not YAML, not an object, or lacks a part', () => {
    expect(parseWorldTaxonomies('a: [unclosed')).toBeNull();
    expect(parseWorldTaxonomies('just a line')).toBeNull();
    expect(parseWorldTaxonomies('')).toBeNull();
    expect(parseWorldTaxonomies(MIN.replace('genres: []\n', ''))).toBeNull();
  });

  it('is null when an id is badly shaped or twice, a label lacks a required locale, or a grade is twice or out of range', () => {
    expect(parseWorldTaxonomies(MIN.replace('id: adventure', 'id: Not-Stable'))).toBeNull();
    expect(parseWorldTaxonomies(MIN.replace('id: narrative_choice', 'id: exploration'))).toBeNull();
    expect(parseWorldTaxonomies(MIN.replace('es: Aventura, ', ''))).toBeNull();
    expect(
      parseWorldTaxonomies(
        MIN.replace(
          '  - { level: 1, label: { es: Introductoria, en: Introductory } }',
          '  - { level: 1, label: { es: A, en: A } }\n  - { level: 1, label: { es: B, en: B } }',
        ),
      ),
    ).toBeNull();
    expect(parseWorldTaxonomies(MIN.replace('level: 1', 'level: 6'))).toBeNull();
    expect(parseWorldTaxonomies(MIN.replace('status: provisional', 'status: final'))).toBeNull();
  });
});

describe('labels', () => {
  const read = parseWorldTaxonomies(MIN) as WorldTaxonomies;

  it('says the label in the locale, or in English when the locale has none', () => {
    expect(labelIn({ es: 'Hola', en: 'Hi', ja: 'やあ' }, 'ja')).toBe('やあ');
    expect(labelIn({ es: 'Hola', en: 'Hi' }, 'ko')).toBe('Hi');
    expect(labelIn({ es: 'Hola', en: 'Hi' }, 'es')).toBe('Hola');
  });

  it('answers null for an id or a grade the taxonomy does not have', () => {
    expect(taxonomyLabel(read, 'worldTypes', 'adventure', 'pt-br')).toBe('Adventure');
    expect(taxonomyLabel(read, 'worldTypes', 'nope', 'en')).toBeNull();
    expect(difficultyLabel(read, 1, 'en')).toBe('Introductory');
    expect(difficultyLabel(read, 2, 'en')).toBeNull();
  });

  it('labels the ids a profile names in its order, each once, dropping the unknown', () => {
    expect(
      labelled(
        read,
        'mechanicFamilies',
        ['narrative_choice', 'nope', 'exploration', 'narrative_choice'],
        'ja',
      ),
    ).toEqual([
      { id: 'narrative_choice', label: 'Choice' },
      { id: 'exploration', label: '探索' },
    ]);
    expect(labelled(read, 'mechanicFamilies', [], 'en')).toEqual([]);
  });
});

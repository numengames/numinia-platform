import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import {
  fitsHeader,
  PHRASE_MAX_WORDS,
  SECTION_HEADER_UI,
  wordsOf,
} from '../../i18n/section-header';

describe('section head words', () => {
  it('counts words as a reader does', () => {
    expect(wordsOf('  a  b\nc ')).toEqual(['a', 'b', 'c']);
    expect(wordsOf('')).toEqual([]);
  });

  const english = 'Care for your communities and their spaces. Enjoy their events and people.';
  const approved = {
    es: 'Cuida tus comunidades y sus espacios, disfruta de sus eventos y de sus gentes.',
    en: english,
    'pt-br':
      'Cuide das suas comunidades e dos espaços delas. Aproveite os eventos e a companhia das pessoas.',
    ja: 'あなたのコミュニティと居場所を大切に。集まりと仲間を楽しもう。',
    ko: '내 커뮤니티와 공간을 가꾸고, 모임과 사람들을 즐기세요.',
  };

  it.each(['es', 'en', 'pt-br'] as const)(
    'only exempts the approved introduction for %s',
    (locale) => {
      const phrase = approved[locale];
      expect(SECTION_HEADER_UI[locale].yourCommunities).toBe(phrase);
      expect(PHRASE_MAX_WORDS).toBe(11);
      expect(fitsHeader(locale, 'belong-head', phrase)).toBe(true);
      expect(fitsHeader(locale, 'belong-head', phrase + '!')).toBe(false);
      expect(fitsHeader(locale, 'communities-head', phrase)).toBe(false);
      for (const other of SUPPORTED_LOCALES) {
        expect(fitsHeader(other, 'belong-head', phrase)).toBe(approved[other] === phrase);
      }
    },
  );

  it.each(['ja', 'ko'] as const)('%s reads its own introduction, within the limit', (locale) => {
    expect(SECTION_HEADER_UI[locale].yourCommunities).toBe(approved[locale]);
    expect(wordsOf(approved[locale]).length).toBeLessThanOrEqual(PHRASE_MAX_WORDS);
    expect(fitsHeader(locale, 'belong-head', english)).toBe(false);
  });

  it.each([...SUPPORTED_LOCALES])('the phrases of %s fit their headers', (locale) => {
    const { communities, yourCommunities } = SECTION_HEADER_UI[locale];
    expect(yourCommunities).not.toBe(communities);
    expect(wordsOf(yourCommunities).length).toBeGreaterThan(0);
    expect(fitsHeader(locale, 'belong-head', yourCommunities)).toBe(true);
    const words = wordsOf(communities);
    expect(words.length).toBeGreaterThan(0);
    expect(words.length).toBeLessThanOrEqual(PHRASE_MAX_WORDS);
  });

  it.each([...SUPPORTED_LOCALES])('%s has every label', (locale) => {
    for (const value of Object.values(SECTION_HEADER_UI[locale])) expect(value.trim()).not.toBe('');
  });
});

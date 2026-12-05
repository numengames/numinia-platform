import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_NAMES,
  LANGUAGE_ORDER,
  LANGUAGE_SHORT,
  languageOfTag,
  languagePath,
} from '../languages';

describe('the languages of the chrome', () => {
  it('lists every language once, with its name and its code', () => {
    expect([...LANGUAGE_ORDER].sort()).toEqual(Object.keys(LANGUAGE_NAMES).sort());
    for (const code of LANGUAGE_ORDER) {
      expect(LANGUAGE_NAMES[code]).not.toBe('');
      expect(LANGUAGE_SHORT[code]).not.toBe('');
    }
  });

  it('gives English no prefix and the rest their own', () => {
    expect(languagePath('en', '/lap/settings/')).toBe('/lap/settings/');
    expect(languagePath('es', '/lap/settings/')).toBe('/es/lap/settings/');
    expect(languagePath('pt-br', '/')).toBe('/pt-br/');
  });

  it('reads a browser tag: ours, any Portuguese, and English for the rest or for nothing', () => {
    expect(languageOfTag('es-AR')).toBe('es');
    expect(languageOfTag('JA')).toBe('ja');
    expect(languageOfTag('ko-KR')).toBe('ko');
    expect(languageOfTag('pt-PT')).toBe('pt-br');
    expect(languageOfTag('en-GB')).toBe('en');
    expect(languageOfTag('fr')).toBe('en');
    expect(languageOfTag('')).toBe('en');
    expect(languageOfTag(null)).toBe('en');
    expect(languageOfTag(undefined)).toBe('en');
  });
});

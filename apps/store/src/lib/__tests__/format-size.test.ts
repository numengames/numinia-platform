/**
 * Tests for format-size.ts — file size formatting.
 */

import { describe, it, expect } from 'vitest';
import { sizeText } from '../format-size';

describe('sizeText', () => {
  it('formats small files in KB', () => {
    expect(sizeText(1024, 'en')).toBe('1 KB');
    expect(sizeText(10240, 'en')).toBe('10 KB');
    expect(sizeText(102400, 'en')).toBe('100 KB');
  });

  it('never shows 0 KB for tiny files', () => {
    expect(sizeText(100, 'en')).toBe('1 KB');
    expect(sizeText(0, 'en')).toBe('1 KB');
  });

  it('formats large files in MB', () => {
    expect(sizeText(1048576, 'en')).toBe('1 MB');
    expect(sizeText(10485760, 'en')).toBe('10 MB');
    expect(sizeText(104857600, 'en')).toBe('100 MB');
  });

  it('formats fractional MB', () => {
    expect(sizeText(1572864, 'en')).toBe('1.5 MB');
    expect(sizeText(2621440, 'en')).toBe('2.5 MB');
  });

  it('uses locale-specific formatting for Spanish', () => {
    // Spanish uses comma as decimal separator
    expect(sizeText(1572864, 'es')).toBe('1,5 MB');
  });

  it('uses locale-specific formatting for Japanese', () => {
    expect(sizeText(1048576, 'ja')).toBe('1 MB');
  });

  it('uses locale-specific formatting for Korean', () => {
    expect(sizeText(1048576, 'ko')).toBe('1 MB');
  });

  it('uses locale-specific formatting for Brazilian Portuguese', () => {
    expect(sizeText(1572864, 'pt-br')).toBe('1,5 MB');
  });

  it('falls back to en-GB for unknown locales', () => {
    expect(sizeText(1048576, 'fr')).toBe('1 MB');
    expect(sizeText(1048576, 'de')).toBe('1 MB');
  });
});

/**
 * The keyboard never gets lost on a phone: the open «Tú» sheet keeps Tab inside, and what Tab
 * reaches comes out from under a stuck head. The components are read as text (no DOM here).
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { liftBy, revealBy, wrapTarget } from '../focus-wrap';

const read = (path: string) =>
  readFileSync(new URL(`../../components/${path}`, import.meta.url), 'utf8');

describe('wrapTarget', () => {
  const items = ['first', 'middle', 'last'];

  it('goes round at both ends', () => {
    expect(wrapTarget(items, 'last', false)).toBe('first');
    expect(wrapTarget(items, 'first', true)).toBe('last');
  });

  it('leaves the browser to move between the others', () => {
    expect(wrapTarget(items, 'middle', false)).toBeUndefined();
    expect(wrapTarget(items, 'middle', true)).toBeUndefined();
    expect(wrapTarget(items, 'first', false)).toBeUndefined();
    expect(wrapTarget(items, 'last', true)).toBeUndefined();
  });

  it('brings back a focus that is not among them', () => {
    expect(wrapTarget(items, null, false)).toBe('first');
    expect(wrapTarget(items, 'elsewhere', true)).toBe('last');
  });

  it('has nowhere to go in an empty layer', () => {
    expect(wrapTarget([], null, false)).toBeUndefined();
  });
});

describe('the «Tú» sheet', () => {
  it('is loaded by the phone bar', () => {
    expect(read('chrome/PhoneBar.astro')).toContain("import('../../scripts/phone-sheet')");
  });

  it('keeps Tab inside while it is open', () => {
    const bar = read('../scripts/phone-sheet.ts');
    expect(bar).toContain('wrapTarget(');
    expect(bar).toContain("event.key !== 'Tab'");
  });
});

describe('revealBy', () => {
  const strip = { left: 0, right: 390 };

  it('leaves a tab that is in view where it is', () => {
    expect(revealBy({ left: 50, right: 150 }, strip, 40)).toBe(0);
  });

  it('brings in a tab cut at either edge, clear of the fade', () => {
    expect(revealBy({ left: 325, right: 403 }, strip, 40)).toBe(53);
    expect(revealBy({ left: -51, right: 30 }, strip, 40)).toBe(-91);
  });
});

describe('liftBy', () => {
  it('leaves what is below the stuck head', () => {
    expect(liftBy(300, 213)).toBe(0);
  });

  it('scrolls back what the head covers', () => {
    expect(liftBy(136, 213)).toBe(-85);
  });
});

describe('focus under the phone heads', () => {
  const bar = read('../scripts/phone-sheet.ts');

  it('moves what Tab reached out from under the stuck heads', () => {
    expect(bar).toContain('liftBy(');
    expect(bar).toContain('header.cab-seccion, .lap > nav');
  });

  it('brings a focused tab of a strip into view', () => {
    expect(bar).toContain('revealBy(');
    expect(bar).toContain("addEventListener('focusin'");
  });
});

describe('the common frame', () => {
  const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

  it('loads the phone sheet, the screen change and the page foot on every page', () => {
    const layout = source('layouts/BaseLayout.astro');
    expect(layout).toContain("import '../styles/telefono.css';");
    expect(layout).toContain("import '../styles/transiciones-pantalla.css';");
    expect(layout).toContain("import('../scripts/transiciones-pantalla')");
    expect(layout).toContain('<PageFoot locale={locale} />');
  });

  it('closes every page with the search, which «/» presses', () => {
    expect(read('chrome/PageFoot.astro')).toMatch(/data-search-open\s+data-metric="foot-search"/);
    expect(read('chrome/RailScript.astro')).toContain("('[data-search-open]')");
    expect(read('chrome/PlaceMenu.astro')).toContain('data-search-open');
  });

  it('leaves one Listen button on a page that brings its own reader', () => {
    for (const page of [
      'lap/codex/CodexIdentidad.astro',
      'lap/codex/CodexShell.astro',
      'legal/LegalPage.astro',
      // The sign-in door is a modal panel: nothing sits over it.
      'lap/SessionPage.astro',
    ]) {
      expect(read(page), page).toContain('listen={false}');
    }
  });

  it('moves the single Listen button from the frame to the reader toolbar, on its body only', () => {
    for (const page of [
      'lap/codex/CodexHomePage.astro',
      'lap/codex/CodexCapituloPage.astro',
      'lap/codex/CodexGlosarioPage.astro',
      'communities/CommunityTermsPage.astro',
    ]) {
      expect(read(page), page).toMatch(/<BaseLayout\b[^>]*listen=\{false\}/);
      expect(read(page), page).not.toContain('SpeechPlayer');
    }
    const reader = read('archive/UniversalReader.astro');
    expect(reader).not.toContain('SpeechPlayer');
    expect(reader).toContain('listen = true');
    expect(reader).toMatch(/<article\b[^>]*data-reader-body/);
    expect(reader).toMatch(/<ReaderToolbar\b[^>]*listen=\{listen\}/);
    const toolbar = read('archive/ReaderToolbar.astro');
    expect(toolbar.match(/<SpeechPlayer\b/g)).toHaveLength(1);
    expect(toolbar).toMatch(
      /\{listen && \(\s*<div[^>]*slot="tools">\s*<SpeechPlayer\s+textSelector="\[data-reader-body\]"/,
    );
    // A veiled chapter has nothing to read.
    expect(read('lap/codex/CodexCapituloPage.astro')).toMatch(
      /<UniversalReader\s+listen=\{!veiled\}/,
    );
  });
});

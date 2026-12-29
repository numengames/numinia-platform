/**
 * What keeps a page light (the budgets of scripts/bundle-budget.mjs): repeated
 * icons travel once and carry no namespace.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHARED_ICONS, drawIcon, inlineSvg } from '../svg-sprite';

const read = (path: string): Promise<string> => readFile(join(process.cwd(), path), 'utf8');

describe('the icons of a page', () => {
  it('travel once when the page draws them again and again', () => {
    for (const name of [
      'users',
      'map-pin',
      'game-controller',
      'coins',
      'package',
      'flask',
      'question',
    ]) {
      expect(SHARED_ICONS).toContain(name);
    }
  });

  it('carry no namespace attribute inside the HTML', async () => {
    const icon = await read('src/components/chrome/Icon.astro');
    expect(icon).toContain('set:html={drawIcon(name, ICONS[name])}');
    const card = await read('src/components/lap/admin/CartaBaraja.astro');
    expect(card).toContain('drawIcon(n, ICONOS[n])');
  });
});

describe('inlineSvg', () => {
  it('drops the namespace and keeps the drawing', () => {
    expect(
      inlineSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path/></svg>'),
    ).toBe('<svg viewBox="0 0 8 8"><path/></svg>');
  });
});

describe('drawIcon', () => {
  const raw = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path/></svg>';

  it('points a shared icon at the sprite and writes any other one out', () => {
    expect(drawIcon('users', raw)).toContain('<use href="#i-users">');
    expect(drawIcon('cube', raw)).toBe('<svg viewBox="0 0 256 256"><path/></svg>');
  });
});

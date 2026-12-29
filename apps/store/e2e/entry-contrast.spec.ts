/**
 * Contrast while the page enters (benchmark 2026-12-12, «Accesibilidad»).
 *
 * The entrance fades each block in (`entrada`: opacity 0 → 1 over 600 ms), so
 * an axe pass in the first frames blends the ink with the surface and reports
 * contrast ≈ 1:1 on a perfectly good page. That is a false positive of the
 * measurement, not a defect of the colors — and the proof is here:
 *
 *  1. with reduced motion nothing animates, so axe finds zero violations on
 *     the very first pass (the real contrast gate);
 *  2. with motion, once the entrance is over (1.1 s) axe finds zero too, in
 *     both modes and at phone and desktop width;
 *  3. whatever axe reports during the entrance sits only on elements that an
 *     animation brought in. The starts are written down as they happen: on a
 *     slow machine an entrance can end between axe's measure and our question.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/es/', '/es/communities/', '/support/'];
const MODES = [
  { name: 'diurno', colorScheme: 'light' as const },
  { name: 'nocturno', colorScheme: 'dark' as const },
];
const WIDTHS = [390, 1440];

async function contrast(page: import('@playwright/test').Page) {
  const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  return r.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')));
}

for (const mode of MODES) {
  for (const width of WIDTHS) {
    test.describe(`${mode.name} · ${width}px`, () => {
      test.use({ colorScheme: mode.colorScheme, viewport: { width, height: 900 } });
      for (const path of PAGES) {
        test(`reduced motion: clean on entry · ${path}`, async ({ page }) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.goto(path, { waitUntil: 'domcontentloaded' });
          expect(await contrast(page)).toEqual([]);
        });

        test(`motion: clean after the entrance; transient only while animating · ${path}`, async ({
          page,
        }) => {
          await page.emulateMedia({ reducedMotion: 'no-preference' });
          await page.addInitScript(() => {
            document.addEventListener(
              'animationstart',
              ({ target }) => {
                if (target instanceof Element) target.setAttribute('data-e2e-entered', '');
              },
              true,
            );
          });
          await page.goto(path, { waitUntil: 'domcontentloaded' });
          const early = await contrast(page);
          for (const target of early) {
            const animating = await page.evaluate((sel) => {
              const el = document.querySelector(sel);
              if (!el) return true; // already gone from the DOM: nothing to blame
              if (el.closest('[data-e2e-entered]')) return true;
              return document
                .getAnimations()
                .some(
                  (a) =>
                    a.playState === 'running' &&
                    a.effect instanceof KeyframeEffect &&
                    a.effect.target instanceof Element &&
                    a.effect.target.contains(el),
                );
            }, target);
            expect(animating, `${target} fails contrast with no entrance to blame`).toBe(true);
          }
          await page.waitForTimeout(1100);
          expect(await contrast(page)).toEqual([]);
        });
      }
    });
  }
}

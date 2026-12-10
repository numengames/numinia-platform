/**
 * Personal settings, one page read top to bottom: how others see you (session
 * only), look and language, notices, your account, privacy. No tabs; look and
 * language moved here from the menu's foot (02feb180), so the menu keeps a
 * globe; the rank is in your summary.
 */

import { expect, test } from '@playwright/test';

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`the settings are one page with its four blocks (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/es/lap/settings/');
    const main = page.locator('[data-lap-settings]');
    // Signed out, the profile block (session only) stays hidden.
    await expect(main.getByRole('heading', { level: 2 })).toHaveText([
      'Aspecto e idioma',
      'Avisos',
      'Tu cuenta',
      'Privacidad',
    ]);
    for (const gone of ['.pestanas', '#avisos', '#saldo', '[data-rank-ladder]']) {
      await expect(main.locator(gone)).toHaveCount(0);
    }
  });
}

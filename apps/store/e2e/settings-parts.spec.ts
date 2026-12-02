/**
 * Personal settings in two parts: your account and your data. Notices, balance,
 * appearance and language left the page: the menu carries each of them.
 */

import { expect, test } from '@playwright/test';

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`the settings show the account and the data, nothing the menu repeats (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/es/lap/settings/');
    const main = page.locator('[data-lap-settings]');
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Cuenta', 'Tus datos']);
    for (const gone of ['#avisos', '#aspecto', '#saldo']) {
      await expect(page.locator(gone)).toHaveCount(0);
    }
    await expect(main.locator('[data-set-mode], [data-section-toggle]')).toHaveCount(0);
  });
}

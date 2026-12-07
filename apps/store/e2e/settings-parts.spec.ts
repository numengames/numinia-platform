/**
 * Personal settings, one page read top to bottom (no tabs, no side
 * navigation): how others see you (session only), notices, your account,
 * privacy, and look and language — day/night and the language each with
 * «Sistema» first.
 */

import { expect, test } from '@playwright/test';

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`the settings are one page of blocks, with no tabs (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/es/lap/settings/');
    const main = page.locator('[data-lap-settings]');
    // Signed out, «Cómo te ven los demás» (session only) stays hidden.
    await expect(main.getByRole('heading', { level: 2 })).toHaveText([
      'Avisos',
      'Tu cuenta',
      'Privacidad',
      'Aspecto e idioma',
    ]);
    await expect(main.getByRole('navigation', { name: 'Tus ajustes' })).toHaveCount(0);
    await expect(main.getByRole('tab')).toHaveCount(0);
    await expect(main.getByRole('link', { name: 'Ir a Avisos' })).toHaveAttribute(
      'href',
      '/es/notifications/',
    );
  });
}

test('look and language sit in the settings, «Sistema» first, with the five languages', async ({
  page,
}) => {
  await page.goto('/es/lap/settings/');
  const look = page.locator('#aspecto');
  const mode = look.getByRole('group', { name: 'Día o noche' });
  await expect(mode.getByRole('button')).toHaveText(['Sistema', 'Noche', 'Día']);
  const language = look.getByRole('group', { name: 'Idioma' });
  await expect(language.getByRole('button', { name: 'Sistema' })).toBeVisible();
  const codes = look.getByRole('navigation').getByRole('link');
  await expect(codes).toHaveCount(5);
  await expect(look.locator('a[lang="es"]')).toHaveAttribute('href', '/es/lap/settings/');
  await expect(look.locator('a[lang="pt-br"]')).toHaveAttribute('href', '/pt-br/lap/settings/');
});

test('choosing Noche in the settings sticks; «Sistema» gives the choice back', async ({
  browser,
}) => {
  const context = await browser.newContext({ colorScheme: 'light' });
  const page = await context.newPage();
  await page.goto('/es/lap/settings/');
  const look = page.locator('#aspecto');
  await look.getByRole('button', { name: 'Noche' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-modo', 'nocturno');
  expect(await page.evaluate(() => localStorage.getItem('numinia-modo'))).toBe('nocturno');
  await look
    .getByRole('group', { name: 'Día o noche' })
    .getByRole('button', { name: 'Sistema' })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-modo', 'diurno');
  await context.close();
});

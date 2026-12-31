/**
 * Personal settings: a list of sections that open inside the page (`#id`). Without a session there
 * is only the door; with one, look, language, sessions, your data and deleting your account. The
 * deletion shows only where the site says it is open (`/api/personal-data/erasure`). The
 * name and the portrait are edited on your sheet, where the old `#nombre` leads.
 */

import { expect, test, type Page } from '@playwright/test';

const erasure = (page: Page, open: boolean) =>
  page.route('**/api/personal-data/erasure', (route) => route.fulfill({ json: { open } }));

const SECTIONS = ['aspecto', 'idioma', 'sesiones', 'tus-datos', 'borrar-cuenta'];

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`signed out the settings are only a door (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/es/lap/settings/');
    await expect(page.locator('[data-settings-door]')).toBeVisible();
    for (const id of SECTIONS) await expect(page.locator(`#${id}`)).toBeHidden();
  });

  test(`signed in each section opens inside the page and fits (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/api/auth/session', (route) =>
      route.fulfill({ json: { address: `0x${'ab'.repeat(20)}`, rank: 'nomad' } }),
    );
    await erasure(page, true);
    await page.goto('/es/lap/settings/');
    await expect(page.locator('[data-settings-door]')).toBeHidden();
    for (const id of SECTIONS) {
      await page.goto(`/es/lap/settings/#${id}`);
      await expect(page.locator(`#${id}`)).toBeVisible();
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(over).toBeLessThanOrEqual(0);
    }
  });
}

test('deleting your data is asked first: refusing sends nothing', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/personal-data')) sent.push(request.method());
  });
  await erasure(page, true);
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ json: { address: `0x${'ab'.repeat(20)}`, rank: 'nomad' } }),
  );
  await page.goto('/es/lap/settings/#borrar-cuenta');
  let asked = 0;
  page.on('dialog', (dialog) => {
    asked += 1;
    return dialog.dismiss();
  });
  await page.locator('[data-erasure]').click();
  await expect.poll(() => asked).toBe(1);
  expect(sent.filter((method) => method !== 'GET')).toEqual([]);
});

test('while the deletion is closed nothing offers it, and its old address opens the list', async ({
  page,
}) => {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ json: { address: `0x${'ab'.repeat(20)}`, rank: 'nomad' } }),
  );
  await erasure(page, false);
  await page.goto('/es/lap/settings/#borrar-cuenta');
  await expect(page.locator('.ajustes-lista a[href="#tus-datos"]').first()).toBeVisible();
  await expect(page.locator('[data-erasure]')).toBeHidden();
  for (const link of await page.locator('[href="#borrar-cuenta"]').all())
    await expect(link).toBeHidden();
  await page.goto('/es/lap/settings/#tus-datos');
  await expect(page.locator('#tus-datos')).toBeVisible();
});

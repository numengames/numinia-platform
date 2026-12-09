/**
 * «Tu agenda» and «Tus mundos» in your own menu (the 'you' place of the left
 * menu): the two lines sit between «Tus comunidades» and the foot (balance,
 * settings) — in the menu and in the phone's «Tú» sheet — in five languages,
 * each to its page and lit on its own page. The counters that once hung from
 * them are gone on purpose; what stays pinned is that, signed out, nothing is
 * asked. The e2e server has no auth secrets, so the session and the reads are
 * played by the browser (`page.route`).
 */

import { expect, test } from '@playwright/test';

const LOCALES = [
  { path: '/es/', agenda: 'Tu agenda', worlds: 'Tus mundos' },
  { path: '/', agenda: 'Your agenda', worlds: 'Your worlds' },
  { path: '/ja/', agenda: 'あなたの予定', worlds: 'あなたのワールド' },
  { path: '/ko/', agenda: '내 일정', worlds: '내 월드' },
  { path: '/pt-br/', agenda: 'Sua agenda', worlds: 'Seus mundos' },
] as const;

test.describe('the two places, in five languages', () => {
  test('in your menu, between «Tus comunidades» and the foot, each to its page', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    for (const locale of LOCALES) {
      const prefix = locale.path === '/' ? '' : locale.path.slice(0, -1);
      // Your own menu is the place of /agenda/ (and of the other pages that are yours).
      await page.goto(`${prefix}/agenda/`);
      const menu = page.locator('[data-place-menu][data-kind="you"]');
      const agenda = menu.locator('[data-metric="menu-you-agenda"]');
      const worlds = menu.locator('[data-metric="menu-you-your-worlds"]');
      await expect(agenda, locale.path).toContainText(locale.agenda);
      await expect(worlds, locale.path).toContainText(locale.worlds);
      await expect(agenda).toHaveAttribute('href', `${prefix}/agenda/`);
      await expect(worlds).toHaveAttribute('href', `${prefix}/mis-mundos/`);
    }
    const metrics = await page
      .locator('[data-place-menu][data-kind="you"] a[data-metric^="menu-you-"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('data-metric')));
    expect(metrics).toEqual([
      'menu-you-notices',
      'menu-you-summary',
      'menu-you-your-communities',
      'menu-you-agenda',
      'menu-you-your-worlds',
      'menu-you-balance',
      'menu-you-settings',
    ]);
  });

  test('in the phone\u2019s «Tú» sheet', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const locale of LOCALES) {
      await page.goto(locale.path);
      await page.locator('[data-metric="tab-you"]').click();
      await expect(page.locator('#hoja-tu [data-metric="sheet-agenda"]')).toContainText(
        locale.agenda,
      );
      await expect(page.locator('#hoja-tu [data-metric="sheet-worlds"]')).toContainText(
        locale.worlds,
      );
      await page.keyboard.press('Escape');
    }
  });

  test('«Tu agenda» is lit on /agenda/ and «Tus mundos» on /mis-mundos/', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/es/agenda/');
    const lit = page.locator('[data-place-menu][data-kind="you"] a.rail-item[aria-current]');
    await expect(lit).toHaveCount(1);
    await expect(lit).toHaveAttribute('data-metric', 'menu-you-agenda');
    await page.goto('/es/mis-mundos/');
    await expect(lit).toHaveCount(1);
    await expect(lit).toHaveAttribute('data-metric', 'menu-you-your-worlds');
  });
});

test.describe('signed out', () => {
  test('signed out nothing is asked', async ({ page }) => {
    const asked: string[] = [];
    await page.route('**/api/rsvp**', (route) => {
      asked.push('rsvp');
      return route.fulfill({ status: 401, json: { error: 'signed-out' } });
    });
    await page.route('**/api/mundos/mine', (route) => {
      asked.push('mine');
      return route.fulfill({ status: 401, json: { error: 'signed-out' } });
    });
    await page.route('**/api/follow**', (route) => {
      asked.push('follow');
      return route.fulfill({ status: 401, json: { error: 'signed-out' } });
    });
    await page.goto('/es/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-session', 'out');
    expect(asked).toEqual([]);
  });
});

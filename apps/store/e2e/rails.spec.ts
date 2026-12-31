/**
 * The app shell's frame against the built site: the strip of places (64 px)
 * and the one menu beside it (240 px) on the left, the page taking the rest;
 * the strip's tooltips; the signed-out and signed-in strip; the appearance
 * in Settings; a phone on its side keeping both; and the phone's bottom bar
 * with the «Tú» sheet. The e2e server has no auth secrets, so a session is
 * played by the browser.
 */

import { expect, test, type Page } from '@playwright/test';

const box = async (page: Page, selector: string) => {
  const rect = await page.locator(selector).first().boundingBox();
  if (!rect) throw new Error(`${selector} has no box`);
  return rect;
};

/** A person who is in (the strip shows you and «+»). */
const signedIn = async (page: Page, rank = 'nomad'): Promise<void> => {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({
      status: 200,
      json: { address: '0x42e6000000000000000000000000000000ca26', rank },
    }),
  );
};

const STRIP = '[data-place-strip]';
const MENU = '[data-place-menu]';

test.describe('desktop', () => {
  test('1600: the strip and the menu on the left, no right rail, the page takes the width', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page);
    await page.goto('/es/communities/');
    const strip = await box(page, STRIP);
    expect(strip.x).toBe(0);
    expect(strip.width).toBe(64);
    const menu = await box(page, MENU);
    expect(menu.x).toBe(64);
    expect(menu.width).toBe(240);
    await expect(page.locator('aside.rail-tu')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-rail-you', /.*/);
    // The old band at the page's top right is gone: nothing of it shows.
    await expect(page.locator('.cabeza-tu')).toBeHidden();
    const main = await box(page, 'main#contenido');
    expect(main.x).toBe(304);
    expect(main.x + main.width).toBe(1600);
    // You and «+» close the strip, at its bottom.
    const you = await box(page, '[data-metric="strip-you"]');
    expect(you.x + you.width).toBeLessThanOrEqual(64);
    expect(you.y).toBeGreaterThan(900 / 2);
    // The place you are in is lit on the strip, and the page you are on in the menu.
    await expect(page.locator('[data-metric="strip-city"]')).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(page.locator(`${MENU} [data-metric="menu-city-communities"]`)).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('the strip and the menu stay at the top while the page scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 500 });
    await page.goto('/es/');
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    for (const selector of [STRIP, MENU]) {
      const rect = await box(page, selector);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeLessThanOrEqual(2);
    }
    await expect(page.locator('[data-metric="strip-city"]')).toBeInViewport();
  });

  test('a line of the menu has its icon first, then its word', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/es/');
    const item = page.locator(`${MENU} [data-metric="menu-city-communities"]`);
    const row = await item.boundingBox();
    const icon = await item.locator('svg').first().boundingBox();
    const word = await item.locator('.rail-t').boundingBox();
    expect(icon!.x - row!.x).toBeLessThanOrEqual(24);
    expect(word!.x - (icon!.x + icon!.width)).toBeGreaterThanOrEqual(0);
    expect(word!.x - (icon!.x + icon!.width)).toBeLessThanOrEqual(16);
    await expect(item.locator('.rail-t')).toHaveText('Comunidades');
  });

  test('1280: the strip and the menu are both open, and nothing folds', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/es/');
    await expect(page.locator('[data-metric="nav-collapse"]')).toHaveCount(0);
    await expect(page.locator('[data-rail-fold="you"], [data-metric="you-collapse"]')).toHaveCount(
      0,
    );
    expect((await box(page, STRIP)).width).toBe(64);
    expect((await box(page, MENU)).width).toBe(240);
    await expect(page.locator(`${MENU} [data-metric="menu-city-worlds"] .rail-t`)).toBeVisible();
    await expect(page.locator(`${MENU} [data-metric="menu-city-worlds"] .rail-t`)).toHaveText(
      'Mundos',
    );
    // The page takes the width the strip and the menu leave.
    const main = await box(page, 'main#contenido');
    expect(main.x).toBe(304);
    expect(main.x + main.width).toBe(1280);
    await page.reload();
    expect((await box(page, MENU)).width).toBe(240);
  });

  test('a place of the strip shows its name beside it on hover and on focus; Escape hides it (WCAG 1.4.13)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await signedIn(page);
    await page.goto('/es/');
    const tip = page.locator('#rail-tip');
    const city = page.locator('[data-metric="strip-city"]');
    await city.hover();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('Numinia, la ciudad');
    const cityBox = await box(page, '[data-metric="strip-city"]');
    const tipBox = await tip.boundingBox();
    expect(tipBox!.x).toBeGreaterThanOrEqual(cityBox.x + cityBox.width - 1);
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    // «You» and «+» name themselves the same way, by keyboard.
    await expect(page.locator('[data-metric="strip-you"]')).toBeVisible();
    await page.locator('[data-metric="strip-you"]').focus();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('Tú');
    await page.locator('[data-metric="strip-more"]').focus();
    await expect(tip).toHaveText('Crear');
    const more = await box(page, '[data-metric="strip-more"]');
    const moreTip = await tip.boundingBox();
    expect(moreTip!.x).toBeGreaterThanOrEqual(more.x + more.width - 1);
    expect(moreTip!.x + moreTip!.width).toBeLessThanOrEqual(1000);
    expect(moreTip!.y).toBeGreaterThanOrEqual(0);
    expect(moreTip!.y + moreTip!.height).toBeLessThanOrEqual(800);
  });

  test('signed out the strip has only the city, and the menu’s foot has the door, the help and the language', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/es/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-metric="strip-city"]')).toBeVisible();
    await expect(page.locator('[data-metric="strip-you"]')).toBeHidden();
    await expect(page.locator('[data-metric="strip-more"]')).toBeHidden();
    await expect(page.locator('[data-metric="strip-org"]')).toHaveCount(0);
    const foot = page.locator(`${MENU} .rail-pie`);
    await expect(foot.locator('[data-metric="menu-sign-in"]')).toBeVisible();
    await expect(foot.locator('[data-metric="menu-sign-in"]')).toHaveText('Entrar');
    await expect(foot.locator('[data-metric="menu-help"]')).toHaveText('Cómo funciona');
    await expect(foot.locator('[data-lang-menu] summary')).toBeVisible();
    // What is yours is for people who are in.
    await expect(foot.locator('[data-metric="menu-sign-out"]')).toHaveCount(0);
    await expect(page.locator(`${MENU} [data-metric="menu-city-platform"]`)).toBeHidden();
    await expect(page.locator('[data-metric="menu-you-notices"]')).toHaveCount(0);
  });

  test('signed in, the strip leads to you and to «Crear» (real destinations), and no one is offered the door', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page);
    await page.goto('/es/');
    const you = page.locator('[data-metric="strip-you"]');
    const more = page.locator('[data-metric="strip-more"]');
    await expect(you).toBeVisible();
    await expect(more).toBeVisible();
    await expect(page.locator('[data-metric="menu-sign-in"]')).toBeHidden();
    await expect(you).toHaveAttribute('href', '/es/lap/');
    await expect(more).toHaveAttribute('href', '/es/crear/');
    // Entering your place opens its menu beside the strip, and lights the strip's square.
    await you.click();
    await page.waitForURL('**/es/lap/');
    await expect(page.locator(`${MENU}[data-kind="you"]`)).toBeVisible();
    await expect(you).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('[data-metric="strip-city"]')).not.toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('«Gestión» hangs at the city menu’s foot for an Oracle only', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page, 'nomad');
    await page.goto('/es/');
    await expect(page.locator('[data-metric="strip-you"]')).toBeVisible();
    await expect(page.locator(`${MENU} [data-metric="menu-city-platform"]`)).toBeHidden();

    const oracle = await page.context().newPage();
    await signedIn(oracle, 'oracle');
    await oracle.setViewportSize({ width: 1600, height: 900 });
    await oracle.goto('/es/');
    const manage = oracle.locator(`${MENU} [data-metric="menu-city-platform"]`);
    await expect(manage).toBeVisible();
    await expect(manage).toHaveText('Gestión');
    // An Oracle's first room is the communities' (d158c447, d421a72a); an Archon's is the census.
    await expect(manage).toHaveAttribute('href', '/es/lap/admin/communities/');
    await oracle.close();
  });

  test('«/» opens the search from anywhere but a field', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/es/');
    // The search is a dialog over the page (SearchDialog.astro): «/» opens it once
    // the page's scripts are in, and the keyboard lands in its box.
    await page.waitForLoadState('networkidle');
    await page.keyboard.press('/');
    await expect(page.locator('[data-search-dialog]')).toBeVisible();
    await expect(page.locator('[data-search-box]')).toBeFocused();
  });

  test('the appearance is a segmented control in Settings that remembers', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.route('**/api/auth/session', (route) =>
      route.fulfill({ json: { address: `0x${'ab'.repeat(20)}`, rank: 'nomad' } }),
    );
    await page.goto('/es/lap/settings/#aspecto');
    await page.locator('[data-metric="settings-mode-day"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-modo', 'diurno');
    await expect(page.locator('[data-metric="settings-mode-day"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-modo', 'diurno');
  });

  test('a phone on its side keeps the strip and the menu, and no bottom bar', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/es/');
    await expect(page.locator('html')).not.toHaveAttribute('data-rail-you', /.*/);
    await expect(page.locator('[data-metric="strip-city"]')).toBeVisible();
    await expect(page.locator(MENU)).toBeVisible();
    await expect(page.locator('nav.barra-movil')).toBeHidden();
    expect((await box(page, STRIP)).width).toBe(64);
    // Short on height and width, the menu starts folded to its icons.
    await expect(page.locator('html')).toHaveAttribute('data-rail-city', 'collapsed');
    expect((await box(page, MENU)).width).toBe(72);
  });
});

test.describe('phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('the strip, the menu and the old band give way to a header and a bottom bar of four places and «Tú»', async ({
    page,
  }) => {
    await page.goto('/es/communities/');
    await expect(page.locator(STRIP)).toBeHidden();
    await expect(page.locator(MENU)).toBeHidden();
    await expect(page.locator('.cabeza-tu')).toBeHidden();
    // The Bazar is hidden (BAZAAR_VISIBLE): the header keeps only the search.
    await expect(page.locator('header.borde-movil [data-metric="phone-bazaar"]')).toHaveCount(0);
    const tabs = page.locator('nav.barra-movil a, nav.barra-movil button');
    await expect(tabs).toHaveCount(5);
    for (const tab of await tabs.all()) {
      const rect = await tab.boundingBox();
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      expect(rect!.width).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator('[data-metric="tab-communities"]')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('«Tú» opens the sheet above the bar, focus goes in, Escape brings it back', async ({
    page,
  }) => {
    await page.goto('/es/');
    const you = page.locator('[data-metric="tab-you"]');
    await you.click();
    const sheet = page.locator('#hoja-tu');
    await expect(sheet).toBeVisible();
    await expect(you).toHaveAttribute('aria-expanded', 'true');
    // Focus goes into the sheet; signed out, the door is there.
    expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expect(page.locator('[data-metric="sheet-sign-in"]')).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    const bar = await box(page, 'nav.barra-movil');
    expect(sheetBox!.y + sheetBox!.height).toBeLessThanOrEqual(bar.y + 1);
    await expect(page.locator('[data-metric="sheet-create-community"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(you).toBeFocused();
  });

  test('the sheet speaks every language', async ({ page }) => {
    for (const [path, word] of [
      ['/', 'Notices'],
      ['/pt-br/', 'Avisos'],
      ['/ja/', 'お知らせ'],
      ['/ko/', '알림'],
    ] as const) {
      await page.goto(path);
      await page.locator('[data-metric="tab-you"]').click();
      await expect(page.locator('#hoja-tu [data-metric="sheet-notices"]')).toContainText(word);
      await page.keyboard.press('Escape');
    }
  });
});

/**
 * v3 «Ahora y Mundos» (cut C): the front page as «Ahora» in five locales,
 * one list of what is happening, the index of worlds
 * and its filters, and the Bazar's shelves per community (never «· 0»).
 * Run against the fixture build: the fleet is fleet.json, the placements
 * homes.json (three worlds of Numen Games, one of Reset, one being deleted).
 */

import { expect, test } from '@playwright/test';
import type { ListToolbarElement } from '../src/scripts/list-toolbar';

const HOMES = ['/', '/es/', '/ja/', '/ko/', '/pt-br/'];

test.describe('Ahora, the front page', () => {
  for (const path of HOMES) {
    test(`${path}: one list, encounters first, and no Bazar`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('h1')).toHaveCount(1);
      const cards = page.locator('#now > .pz-item');
      await expect(page.locator('#now > [data-id^="encounter-"]').first()).toBeVisible();
      // Signed out, the welcome opens the list and the nearest encounter follows it.
      await expect(cards.nth(0)).toHaveAttribute('data-id', 'welcome');
      await expect(cards.nth(1)).toHaveAttribute('data-id', /^encounter-/);
      const alive = page.locator('#now > [data-id^="community-"]');
      expect(await alive.count()).toBeGreaterThanOrEqual(1);
      expect(await alive.count()).toBeLessThanOrEqual(3);
      for (const card of await alive.all())
        await expect(card.locator('a.pz-titulo, .pz-titulo a').first()).toHaveAttribute(
          'href',
          /\/communities\/[^/]+\/$/,
        );
      await expect(page.locator('#bazaar')).toHaveCount(0);
    });
  }

  test('without the list the page says so and offers to retry', async ({ page }) => {
    await page.route('**/api/now**', (route) => route.fulfill({ status: 503, json: {} }));
    await page.goto('/es/');
    await expect(page.locator('[data-now-failed]')).toBeVisible();
    await page.unroute('**/api/now**');
    await page.locator('[data-metric="now-retry"]').click();
    await expect(page.locator('#now > [data-id^="encounter-"]').first()).toBeVisible();
    await expect(page.locator('[data-now-failed]')).toBeHidden();
  });

  test('an address that is not of the web never becomes a link', async ({ page }) => {
    const item = { kind: 'world', of: 'x', id: 'world-x', name: 'X', cells: {} };
    await page.route('**/api/now**', (route) =>
      route.fulfill({
        json: { ok: true, complete: true, items: [{ ...item, href: 'javascript:alert(1)' }] },
      }),
    );
    await page.goto('/es/');
    await expect(page.locator('#now > [data-id="world-x"]')).toBeVisible();
    await expect(page.locator('#now a[href^="javascript"]')).toHaveCount(0);
  });

  test('on the phone it fits 390', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/es/');
    await expect(page.locator('#now > [data-id^="encounter-"]').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});

test.describe('Mundos, the index of worlds', () => {
  test('lists the placed worlds with their cards, never one being deleted', async ({ page }) => {
    await page.goto('/es/mundos/');
    await expect(page.locator('h1')).toHaveText('Mundos');
    const cards = page.locator('[data-world-card]');
    await expect(cards).toHaveCount(3);
    await expect(page.locator('[data-world-card="old-plaza"]')).toHaveCount(0);
    // «bosque» belongs to an organization that is no community of the city:
    // the public list leaves it out (lib/world-index.ts).
    await expect(page.locator('[data-world-card="bosque"]')).toHaveCount(0);
    await expect(page.locator('[data-world-card="agora-plaza"] .chip').first()).toHaveText(
      /Encendido/,
    );
    // A card names its world; it never prints the raw id.
    await expect(
      page.locator('[data-world-card="agora-plaza"] [data-metric="worlds-card-title"]'),
    ).toHaveText('Agora Plaza');
    await expect(
      page.locator('[data-world-card="alchemists-tower"] [data-metric="worlds-card-title"]'),
    ).toHaveText('Alchemists Tower');
    await expect(
      page.locator('[data-world-card="agora-plaza"] [data-metric="worlds-card-title"]'),
    ).toHaveAttribute('href', '/es/mundos/agora-plaza/');
    // Every card's community leads to its page.
    await expect(
      page.locator('[data-world-card="agora-plaza"] [data-metric="worlds-card-community"]'),
    ).toHaveAttribute('href', '/es/communities/numen-games/');
    // No count the worlds did not give, no capacity.
    await expect(page.locator('[data-world-card] .mt-datos')).toHaveCount(0);
  });

  test('filters, shareable order and the list head use one toolbar state', async ({ page }) => {
    await page.goto('/es/mundos/');
    const bar = page.locator('[data-list-toolbar]');
    await bar.getByRole('button', { name: 'Filtro', exact: true }).click();
    await expect(bar.locator('input[value="people"]')).toBeDisabled();
    await bar.locator('input[value="city"]').check();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-world-card]:visible')).toHaveCount(
      await page.locator('[data-world-card][data-filters~="city"]').count(),
    );
    await bar.locator('[data-sort-open]').click();
    await bar.locator('[data-order="world"]').click();
    await page.reload();
    await expect(bar.locator('[data-remove="city"]')).toBeVisible();
    await bar.getByRole('button', { name: 'Lista', exact: true }).click();
    const head = page.locator('[data-sort="world"]');
    await expect(head).toHaveAttribute('data-dir', 'up');
    await head.click();
    await expect(bar.locator('[data-sort-open]')).toHaveText('Z–A');
    await bar.locator('[data-remove="city"]').click();
    // As a list each world is a row, and its card is put away.
    await expect(page.locator('.pz-fila:visible')).toHaveCount(
      await page.locator('[data-world-card]').count(),
    );
    await expect(page.locator('[data-world-card]:visible')).toHaveCount(0);
  });

  test('the phone previews filters and the element API reports the applied state', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/es/mundos/');
    const bar = page.locator('[data-list-toolbar]');
    await bar.locator('[data-filter-open]').click();
    await bar.locator('input[value="city"]').check();
    await expect(bar.locator('[data-remove="city"]')).toBeHidden();
    expect(new URL(page.url()).searchParams.has('filter')).toBe(false);
    await bar.locator('[data-apply]').click();
    await expect(bar.locator('[data-remove="city"]')).toBeVisible();
    const detail = await bar.evaluate((element) => {
      const root = element as ListToolbarElement;
      const api = root.listToolbar;
      api.setQuery('Agora');
      return { query: api.query, filters: api.filters };
    });
    expect(detail).toEqual({ query: 'Agora', filters: ['city'] });
    await expect(page.locator('[data-world-card]:visible')).toHaveCount(1);
    await page.reload();
    await expect(bar.locator('input[type="search"]')).toHaveValue('Agora');
    await bar.locator('[data-clear]').click();
    await expect(bar.locator('input[type="search"]')).toHaveValue('');
    await expect(bar.locator('[data-remove="city"]')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });

  test('a state is a word in the list, and the card explains it', async ({ page }) => {
    await page.goto('/es/mundos/');
    await expect(page.locator('[data-world-card="agora-plaza"]')).toContainText('Encendido');
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    const row = page.locator('.pz-fila:visible', { hasText: 'Agora Plaza' });
    await expect(row.locator('[data-col="state"]')).toHaveText('Encendido');
    await expect(row.locator('[data-col="owner"]')).toHaveText('Numen Games');
  });

  for (const path of ['/mundos/', '/ja/mundos/', '/ko/mundos/', '/pt-br/mundos/']) {
    test(`${path} exists in its language`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('[data-world-card]')).toHaveCount(3);
    });
  }

  test('a world’s page says the same as its card — its name, its state, its community — in its head, no card', async ({
    page,
  }) => {
    await page.goto('/es/mundos/agora-plaza/');
    await expect(page.locator('h1')).toHaveText('Agora Plaza');
    // Running, its state is the door itself.
    await expect(page.locator('[data-world-state="on"]')).toHaveText('Entrar');
    await expect(page.locator('[data-world-org]')).toHaveText('Numen Games');
    await expect(page.locator('[data-world-card]')).toHaveCount(0);
    await expect(page.locator('[data-metric="worlds-card-enter"]')).toHaveCount(0);
  });
});

test('the Bazar shows a shelf per community with objects, never «· 0»', async ({ page }) => {
  await page.goto('/es/bazaar/');
  const shelves = page.locator('[data-bazaar-shelves] a');
  await expect(shelves).toHaveCount(1);
  await expect(shelves.first()).toHaveText(/^Numen Games · [1-9]\d*$/);
  for (const text of await shelves.allTextContents()) expect(text.trim()).not.toMatch(/· 0$/);
});

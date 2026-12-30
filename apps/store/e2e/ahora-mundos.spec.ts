/**
 * v3 «Ahora y Mundos» (cut C): the front page as «Ahora» in five locales,
 * its featured frame that moves only with its arrows, the index of worlds
 * and its filters, and the Bazar's shelves per community (never «· 0»).
 * Run against the fixture build: the fleet is fleet.json, the placements
 * homes.json (three worlds of Numen Games, one of Reset, one being deleted).
 */

import { expect, test } from '@playwright/test';
import type { ListToolbarElement } from '../src/scripts/list-toolbar';

const HOMES = ['/', '/es/', '/ja/', '/ko/', '/pt-br/'];

test.describe('Ahora, the front page', () => {
  for (const path of HOMES) {
    test(`${path}: the frame, the encounters, the communities, the doors (the Bazar is hidden)`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator('#destacado')).toBeVisible();
      await expect(page.locator('#destacado [data-featured-slide]:visible')).toHaveCount(1);
      for (const id of ['#rituals', '#alive']) {
        await expect(page.locator(id)).toBeVisible();
      }
      await expect(page.locator('#bazaar')).toHaveCount(0);
      // Which communities have life ahead depends on the date (a ritual that
      // ended is held): at least one, at most three, each a door to its community.
      const alive = page.locator('#alive [data-com-carta]');
      const found = await alive.count();
      expect(found).toBeGreaterThanOrEqual(1);
      expect(found).toBeLessThanOrEqual(3);
      for (const card of await alive.all()) {
        expect(await card.getAttribute('data-com-href')).toMatch(/\/communities\/[^/]+\/$/);
        await expect(card.locator('.bj-anverso [data-cat-abrir]').first()).toBeVisible();
      }
      await expect(page.locator('section.final')).toBeVisible();
      await expect(page.locator('h1')).toHaveCount(1);
    });
  }

  test('the arrows change the featured item, and nothing moves by itself', async ({ page }) => {
    await page.goto('/es/');
    const frame = page.locator('#destacado');
    const title = frame.locator('[data-featured-slide]:visible h2');
    const first = await title.innerText();
    const count = frame.locator('[data-featured-count]');
    await expect(count).toHaveText(/^1 \/ \d$/);
    // No autoplay (WCAG 2.2.2): the same slide after a while.
    await page.waitForTimeout(4000);
    await expect(title).toHaveText(first);
    await frame.locator('[data-metric="home-featured-next"]').click();
    await expect(title).not.toHaveText(first);
    await expect(count).toHaveText(/^2 \/ \d$/);
    await frame.locator('[data-metric="home-featured-prev"]').click();
    await expect(title).toHaveText(first);
    // Wrapping: back from the first is the last.
    await frame.locator('[data-metric="home-featured-prev"]').click();
    const total = (await count.innerText()).split(' / ')[1];
    await expect(count).toHaveText(`${total} / ${total}`);
    await expect(frame.locator('[data-featured-slide]:visible')).toHaveCount(1);
  });

  test('the encounters say the visitor’s time zone', async ({ page }) => {
    await page.goto('/es/');
    await expect(page.locator('#rituals [data-tz]')).toHaveText(/^: .+\.$/);
  });

  test('on the phone, no list of worlds with people while nobody is inside', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/es/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.vivo-movil')).toBeHidden();
    // The fixture's live count is zero everywhere: no world slide either.
    await expect(page.locator('#destacado [data-live-slide]:visible')).toHaveCount(0);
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

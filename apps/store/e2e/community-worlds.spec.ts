/**
 * «Mundos» of a community (/communities/<id>/mundos/), in a real browser against the built
 * site and the fixture fleet (which lists none of the register's worlds).
 *
 * The page wears the city's own list (WorldsList.astro, 715695e5): the platform's one world card
 * for each of the community's worlds, home first. What is under test: a community whose home has a
 * live address in the register (TRGCON) shows its world as a card whose «Entrar» works; a world
 * the fleet does not list but the register gives an address (Arcasiles) is a card that enters at
 * that address, never one on this machine (a community with no world at all says «Por abrir»,
 * covered by the lib's unit tests); a community with several
 * worlds (Active Inference) lists its home first and the others after it; nothing on any of
 * these pages links to this machine; a community that does not exist is a 404; at 390 px the page
 * does not overflow.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('a community whose home is live in the register opens its world', async ({ page }) => {
  await page.goto('/es/communities/trgcon/mundos/');
  await expect(page.locator('h1')).toHaveText('Mundos de TRGCON');
  await expect(page.locator('[data-community-worlds="trgcon"]')).toHaveCount(1);
  const world = page.locator('[data-world-card="trgcon"]');
  await expect(world).toHaveCount(1);
  await expect(page.locator('[data-world-card]')).toHaveCount(1);
  await expect(world.locator('[data-metric="worlds-card-enter"]:visible')).toBeEnabled();
  await expect(page.locator('[data-community-world-none]')).toBeHidden();
});

test('a world the fleet does not list is a card that enters at its own address', async ({
  page,
}) => {
  await page.goto('/es/communities/arcasiles/mundos/');
  const cards = page.locator('[data-world-card]');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Arcasiles');
  // The register gives it an address of its own; «Entrar» uses that one and no address on this machine.
  const enter = cards.locator('[data-metric="worlds-card-enter"]:visible');
  await expect(enter).toBeEnabled();
  await expect(enter).toHaveAttribute('data-world-url', 'https://arcasiles.numinia.com/');
  const hrefs = await cards
    .locator('a[href]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  expect(hrefs.filter((href) => /127\.0\.0\.1|localhost/.test(href))).toEqual([]);
});

test('a community with three worlds lists them, none of them an address on this machine', async ({
  page,
}) => {
  await page.goto('/es/communities/active-inference/mundos/');
  const worlds = page.locator('[data-world-card]');
  await expect(worlds).toHaveCount(3);
  await expect(worlds.first()).toHaveAttribute('data-world-card', 'lemuria-academy');
  await expect(worlds.first()).toContainText('Lemuria Academy');
  const hrefs = await page
    .locator('a[href]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  expect(hrefs.filter((href) => /127\.0\.0\.1|localhost|:\d{4}\//.test(href))).toEqual([]);
});

test('a community that does not exist is a 404', async ({ request }) => {
  const response = await request.get('/es/communities/nobody-here/mundos/');
  expect(response.status()).toBe(404);
});

test('at 390 px the page does not overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['trgcon', 'arcasiles', 'active-inference']) {
    await page.goto(`/es/communities/${id}/mundos/`);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(wide, id).toBe(false);
  }
});

test('is clean for axe with an open world, one at its own address and three of them', async ({
  page,
}) => {
  for (const id of ['trgcon', 'arcasiles', 'active-inference']) {
    await page.goto(`/es/communities/${id}/mundos/`);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(result.violations.map((v) => `${id}: ${v.id}`)).toEqual([]);
  }
});

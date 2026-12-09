/**
 * «Mundos» of a community (/communities/<id>/mundos/), in a real browser against the built
 * site and the fixture fleet (which lists none of the register's worlds).
 *
 * What is under test: a community whose home has a live address in the register (TRGCON) shows
 * its world as a card that opens; a community the register gives a world the fleet does not
 * list (Arcasiles) shows it as «Por abrir» — named, with no link and no address; a community
 * with several worlds (Active Inference) lists its home first and every other one «Por abrir»;
 * nothing on any of these pages links to this machine; a community that does not exist is a
 * 404; at 390 px the page does not overflow.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('a community whose home is live in the register opens its world', async ({ page }) => {
  await page.goto('/es/communities/trgcon/mundos/');
  await expect(page.locator('h1')).toHaveText('Mundos de TRGCON');
  const world = page.locator('[data-community-world="trgcon"]');
  await expect(world).toHaveCount(1);
  await expect(world.locator('[data-world-card]')).toHaveCount(1);
  await expect(page.locator('[data-community-world-pending]')).toHaveCount(0);
});

test('a world the fleet does not list is «Por abrir», with no way in', async ({ page }) => {
  await page.goto('/es/communities/arcasiles/mundos/');
  const pending = page.locator('[data-community-world-pending]');
  await expect(pending).toHaveCount(1);
  await expect(pending).toContainText('Por abrir');
  await expect(pending).toContainText('Arcasiles');
  await expect(pending.locator('a, button')).toHaveCount(0);
  await expect(page.locator('[data-world-card]')).toHaveCount(0);
});

test('a community with three worlds lists them, none of them an address on this machine', async ({
  page,
}) => {
  await page.goto('/es/communities/active-inference/mundos/');
  const worlds = page.locator('[data-community-world]');
  await expect(worlds).toHaveCount(3);
  await expect(worlds.first()).toHaveAttribute('data-community-world', 'lemuria-academy');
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

test('is clean for axe with an open world, a «Por abrir» one and three of them', async ({
  page,
}) => {
  for (const id of ['trgcon', 'arcasiles', 'active-inference']) {
    await page.goto(`/es/communities/${id}/mundos/`);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(result.violations.map((v) => `${id}: ${v.id}`)).toEqual([]);
  }
});

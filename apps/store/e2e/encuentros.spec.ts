/**
 * «Encuentros» (/calendar/) in a real browser against the built site: the cards are what a person
 * sees first (as on the other two lists), «Lista» puts the encounters by month, «Mes» swaps them
 * for the month grid, each card and row opens its encounter, and the bar searches both.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Encuentros opens on the cards, «Lista» puts them by month and «Mes» swaps them for the grid', async ({
  page,
}) => {
  await page.goto('/es/calendar/');
  await expect(page.locator('h1')).toHaveText('Encuentros');

  const cards = page.locator('[data-enc-panel="grid"]');
  const list = page.locator('[data-enc-panel="list"]');
  const grid = page.locator('[data-enc-panel="month"]');
  await expect(cards).toBeVisible();
  await expect(list).toBeHidden();
  await expect(grid).toBeHidden();
  expect(await cards.locator('[data-enc-row]').count()).toBeGreaterThan(0);

  const cardsButton = page.locator('[data-metric="encuentros-view-grid"]');
  const listButton = page.locator('[data-metric="encuentros-view-list"]');
  const monthButton = page.locator('[data-metric="encuentros-view-month"]');
  await expect(cardsButton).toHaveAttribute('aria-pressed', 'true');
  await listButton.click();
  await expect(listButton).toHaveAttribute('aria-pressed', 'true');
  await expect(cardsButton).toHaveAttribute('aria-pressed', 'false');
  await expect(list).toBeVisible();
  await expect(cards).toBeHidden();
  await expect(list.locator('.mes-lista h2').first()).toHaveText(/de 20\d\d$/);
  const rows = list.locator('[data-enc-row]');
  expect(await rows.count()).toBeGreaterThan(0);

  await monthButton.click();
  await expect(monthButton).toHaveAttribute('aria-pressed', 'true');
  await expect(listButton).toHaveAttribute('aria-pressed', 'false');
  await expect(grid).toBeVisible();
  await expect(list).toBeHidden();
  await expect(grid.locator('.ev').first()).toBeVisible();

  await listButton.click();
  await expect(list).toBeVisible();
  await expect(grid).toBeHidden();

  // A row opens its encounter.
  const first = rows.first().locator('h3 a');
  const href = await first.getAttribute('href');
  await first.click();
  await page.waitForURL(`**${href}`);
});

test('the bar searches the cards and the list, and hides a month left empty', async ({ page }) => {
  await page.goto('/es/calendar/');
  const box = page.locator('#enc-q');
  const cards = page.locator('[data-enc-panel="grid"] [data-enc-row]');
  const allCards = await cards.count();
  expect(allCards).toBeGreaterThan(1);
  await box.fill('zzzz-nothing-called-this');
  await expect(page.locator('[data-enc-panel="grid"] [data-enc-row]:visible')).toHaveCount(0);
  await expect(page.locator('[data-enc-none]')).toBeVisible();
  await box.fill('');
  await expect(page.locator('[data-enc-panel="grid"] [data-enc-row]:visible')).toHaveCount(
    allCards,
  );

  await page.locator('[data-metric="encuentros-view-list"]').click();
  const rows = page.locator('[data-enc-panel="list"] [data-enc-row]');
  const all = await rows.count();
  expect(all).toBeGreaterThan(1);
  const name = (await rows.first().locator('h3 a').innerText()).trim();
  await box.fill(name);
  const found = await page.locator('[data-enc-panel="list"] [data-enc-row]:visible').count();
  expect(found).toBeGreaterThan(0);
  expect(found).toBeLessThanOrEqual(all);
  await box.fill('zzzz-nothing-called-this');
  await expect(page.locator('[data-enc-panel="list"] [data-enc-row]:visible')).toHaveCount(0);
  await expect(page.locator('.mes-lista:visible')).toHaveCount(0);
  await expect(page.locator('[data-enc-none]')).toBeVisible();
  await box.fill('');
  await expect(page.locator('[data-enc-panel="list"] [data-enc-row]:visible')).toHaveCount(all);
  await expect(page.locator('[data-enc-none]')).toBeHidden();
});

test('the months are put in order from their head, mixed by name and back by date', async ({
  page,
}) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-metric="encuentros-view-list"]').click();
  const head = page.locator('.lista-cabecera');
  await expect(head).toBeVisible();
  const titles = async (): Promise<string[]> =>
    (await page.locator('[data-enc-row]:visible h3').allInnerTexts()).map((n) => n.trim());
  const byDate = await titles();
  expect(byDate.length).toBeGreaterThan(1);
  const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

  await head.locator('[data-sort="encounter"]').click();
  const byName = await titles();
  expect(byName).toEqual([...byName].sort(collator.compare));
  expect([...byName].sort()).toEqual([...byDate].sort());
  await head.locator('[data-sort="encounter"]').click();
  expect(await titles()).toEqual([...byName].reverse());

  // Back to the months, as they came.
  await head.locator('[data-sort="date"]').click();
  expect(await titles()).toEqual(byDate);
});

test('without JavaScript the cards are there and no dead switch shows', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/calendar/');
  await expect(page.locator('h1')).toHaveText('Gatherings');
  await expect(page.locator('[data-enc-panel="grid"] [data-enc-row]').first()).toBeVisible();
  await expect(page.locator('[data-enc-views]')).toBeHidden();
  await context.close();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`Encuentros passes axe in its three views (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/es/calendar/');
    const cards = await new AxeBuilder({ page }).analyze();
    expect(cards.violations).toEqual([]);
    await page.locator('[data-metric="encuentros-view-list"]').click();
    const list = await new AxeBuilder({ page }).analyze();
    expect(list.violations).toEqual([]);
    await page.locator('[data-metric="encuentros-view-month"]').click();
    const grid = await new AxeBuilder({ page }).analyze();
    expect(grid.violations).toEqual([]);
  });
}

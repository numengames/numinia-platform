import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Encuentros opens on cards, with synchronized list and month views', async ({ page }) => {
  await page.goto('/es/calendar/');
  await expect(page.locator('h1')).toHaveText('Encuentros');
  const cards = page.locator('[data-enc-panel="grid"]');
  const list = page.locator('[data-enc-panel="list"]');
  const grid = page.locator('[data-enc-panel="month"]');
  const bar = page.locator('[data-list-toolbar]');
  await expect(bar).toHaveCount(1);
  await expect(cards).toBeVisible();
  await expect(list).toBeHidden();
  await expect(grid).toBeHidden();
  const listButton = bar.locator('[data-layout="list"]');
  const monthButton = bar.locator('[data-layout="month"]');
  await listButton.click();
  await expect(listButton).toHaveAttribute('aria-pressed', 'true');
  await expect(list).toBeVisible();
  await expect(list.locator('.mes-lista h2').first()).toHaveText(/de 20\d\d$/);
  const rows = list.locator('[data-enc-row]');
  expect(await rows.count()).toBeGreaterThan(0);
  await monthButton.click();
  await expect(monthButton).toHaveAttribute('aria-pressed', 'true');
  await expect(listButton).toHaveAttribute('aria-pressed', 'false');
  await expect(grid).toBeVisible();
  await expect(list).toBeHidden();
  // One month at a time; the encounters hang on their days, in this month or a later one.
  await expect(grid.locator('section[data-cal-month]:visible')).toHaveCount(1);
  expect(await grid.locator('.ev[data-enc-event]').count()).toBeGreaterThan(0);
  await listButton.click();
  await bar.locator('[data-sort-open]').click();
  await bar.locator('[data-order="-encounter"]').click();
  await page.reload();
  await expect(list).toBeVisible();
  await expect(grid).toBeHidden();
  await expect(list.locator('[data-sort="encounter"]')).toHaveAttribute('data-dir', 'down');
  const first = rows.first().locator('h3 a');
  const href = await first.getAttribute('href');
  await first.click();
  await page.waitForURL(`**${href}`);
});

test('without JavaScript the cards are there and no dead switch shows', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/calendar/');
  await expect(page.locator('h1')).toHaveText('Gatherings');
  await expect(page.locator('[data-enc-panel="grid"] [data-enc-row]').first()).toBeVisible();
  await expect(page.locator('[data-list-toolbar]')).toBeHidden();
  await context.close();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`Encuentros passes axe in all views (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/es/calendar/');
    for (const view of ['grid', 'list', 'month']) {
      await page.locator(`[data-layout="${view}"]`).click();
      const result = await new AxeBuilder({ page }).analyze();
      expect(result.violations).toEqual([]);
    }
  });
}

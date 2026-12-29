import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const items = (page: Page) => page.locator('#encuentros > [data-id]');
const shown = (page: Page) => page.locator('#encuentros > [data-id]:visible');
const names = async (page: Page): Promise<string[]> =>
  (await shown(page).locator('.pz-fila [data-pz-name]').allInnerTexts()).map((n) => n.trim());

test('the calendar opens on the month, with cards and a list of the same encounters', async ({
  page,
}) => {
  await page.goto('/es/calendar/');
  await expect(page.locator('h1')).toHaveText('Calendario');
  const list = page.locator('#encuentros');
  const month = page.locator('[data-list-panel="encuentros"][data-view="month"]');
  const bar = page.locator('[data-list-toolbar]');
  await expect(bar).toHaveCount(1);
  await expect(month).toBeVisible();
  await expect(list).toBeHidden();
  await expect(bar.locator('[data-layout="month"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(month.locator('[data-month-page]:visible')).toHaveCount(1);
  await expect(month.locator('[data-enc-event]').first()).toBeAttached();

  await bar.locator('[data-layout="grid"]').click();
  await expect(list).toHaveAttribute('data-view', 'grid');
  await expect(shown(page).first()).toBeVisible();
  await expect(month).toBeHidden();

  const listButton = bar.locator('[data-layout="list"]');
  await listButton.click();
  await expect(listButton).toHaveAttribute('aria-pressed', 'true');
  await expect(list).toHaveAttribute('data-view', 'list');
  await expect(month).toBeHidden();
  await bar.locator('[data-layout="month"]').click();
  await expect(listButton).toHaveAttribute('aria-pressed', 'false');
  await expect(month).toBeVisible();
  await expect(list).toBeHidden();

  await listButton.click();
  await bar.locator('[data-sort-open]').click();
  await bar.locator('[data-order="-name"]').click();
  await page.reload();
  await expect(list).toBeVisible();
  await expect(month).toBeHidden();
  await expect(page.locator('[data-list-head="#encuentros"] [data-sort="name"]')).toHaveAttribute(
    'data-dir',
    'down',
  );
  const first = shown(page).first().locator('.pz-fila [data-pz-name]');
  const href = await first.getAttribute('href');
  expect(href).toMatch(/^\/es\/rituals\/.+\/$/);
  await first.click();
  await page.waitForURL(`**${href}`);
});

test('it starts on what is coming; without that filter the past ones show too', async ({
  page,
}) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-layout="list"]').click();
  await expect(page.locator('[data-remove="coming"]')).toBeVisible();
  await expect(page.locator('#encuentros > [data-filters~="past"]:visible')).toHaveCount(0);
  const coming = await shown(page).count();
  expect(coming).toBeGreaterThan(0);
  await page.locator('[data-remove="coming"]').click();
  await expect(shown(page)).toHaveCount(await items(page).count());
  expect(await items(page).count()).toBeGreaterThan(coming);
});

test('the bar searches the cards, the list and the month', async ({ page }) => {
  await page.goto('/es/calendar/');
  const box = page.locator('#enc-q');
  const none = page.locator('[data-list-state="encuentros"][data-when="results"]');
  for (const view of ['grid', 'list']) {
    await page.locator(`[data-layout="${view}"]`).click();
    const all = await shown(page).count();
    expect(all).toBeGreaterThan(1);
    await box.fill('zzzz-nothing-called-this');
    await expect(shown(page)).toHaveCount(0);
    await expect(none).toBeVisible();
    await box.fill('');
    await expect(shown(page)).toHaveCount(all);
    await expect(none).toBeHidden();
  }
  const name = (await names(page))[0]!;
  const all = await shown(page).count();
  await box.fill(name);
  const found = await shown(page).count();
  expect(found).toBeGreaterThan(0);
  expect(found).toBeLessThanOrEqual(all);
  await page.locator('[data-layout="month"]').click();
  await expect(page.locator('td [data-enc-event]:visible').first()).toHaveAttribute('title', name);
});

test('the list is put in order from its head, by name and back by date', async ({ page }) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-layout="list"]').click();
  const head = page.locator('[data-list-head="#encuentros"]');
  await expect(head).toBeVisible();
  const byDate = await names(page);
  expect(byDate.length).toBeGreaterThan(1);
  const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

  await head.locator('[data-sort="name"]').click();
  const byName = await names(page);
  expect(byName).toEqual([...byName].sort(collator.compare));
  expect([...byName].sort()).toEqual([...byDate].sort());
  await head.locator('[data-sort="name"]').click();
  expect(await names(page)).toEqual([...byName].reverse());
  await head.locator('[data-sort="date"]').click();
  expect(await names(page)).toEqual(byDate);
});

test('without JavaScript the cards are there and no dead switch shows', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/calendar/');
  await expect(page.locator('h1')).toHaveText('Calendar');
  await expect(items(page).first()).toBeVisible();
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

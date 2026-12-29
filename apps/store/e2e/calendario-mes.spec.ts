/**
 * The shared month view (Calino look, 2026-12-12) on «Encuentros»: a framed
 * grid, today marked, every event still a link, no clipping on a phone, and
 * no accessibility violation.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the month grid is framed, marks today and keeps its links', async ({ page }) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-metric="encuentros-view-month"]').click();
  const grid = page.locator('[data-enc-panel="month"]');
  await expect(grid).toBeVisible();
  await expect(grid).toHaveClass(/cal-calino/);

  const table = grid.locator('table.cal').first();
  await expect(table.locator('caption')).toHaveCount(1);
  expect(await table.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('10px');

  const chips = grid.locator('a.ev');
  expect(await chips.count()).toBeGreaterThan(0);
  const first = chips.first();
  await expect(first).toHaveAttribute('href', /\/rituals\/.+\//);
  await expect(first).toHaveAttribute('aria-label', /.+/);

  // Today, when this month is on the grid, wears the disc and aria-current.
  const today = grid.locator('td[data-hoy]');
  if ((await today.count()) > 0) {
    await expect(today.first()).toHaveAttribute('aria-current', 'date');
    const disc = await today
      .first()
      .locator('.n')
      .evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
    expect(parseFloat(disc)).toBeGreaterThan(8);
  }

  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(scan.violations).toEqual([]);
});

test('on a phone the month fits and an event is a bar with its name kept', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/es/calendar/');
  await page.locator('[data-metric="encuentros-view-month"]').click();
  const grid = page.locator('[data-enc-panel="month"]');
  await expect(grid).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const chip = grid.locator('a.ev:visible').first();
  const box = await chip.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(24);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(24);
  await expect(chip).toHaveAttribute('aria-label', /.+/);
});

test('one visible month, keyboard day changes and a filtered agenda', async ({ page }) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-metric="encuentros-view-month"]').click();
  const calendar = page.locator('[data-enc-grid]');
  const picker = calendar.locator('[data-month-picker]');
  await expect(calendar.locator('[data-month-page]:visible')).toHaveCount(1);
  const start = await picker.inputValue();
  await calendar.locator('[data-month-next]').click();
  await expect(picker).not.toHaveValue(start);
  await calendar.locator('[data-month-today]').click();
  await expect(picker).toHaveValue(start);
  const button = calendar.locator('[data-selected-day] button');
  const label = await button.getAttribute('aria-label');
  await button.press('ArrowRight');
  await expect(button).not.toHaveAttribute('aria-label', label!);
  const first = calendar.locator('a.ev').first();
  const title = await first.getAttribute('title');
  await page.locator('#enc-q').fill(title!);
  await expect(calendar.locator('[data-day-list] a').first()).toContainText(title!);
  await page.locator('#enc-q').fill('zz-unmatched-qa');
  await expect(calendar.locator('a.ev:visible')).toHaveCount(0);
  await expect(calendar.locator('[data-day-list]')).toHaveText('Sin encuentros este día');
});

test('the grid is one tab stop, PageUp and PageDown turn the month and it is said aloud', async ({
  page,
}) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-metric="encuentros-view-month"]').click();
  const calendar = page.locator('[data-enc-grid]');
  const picker = calendar.locator('[data-month-picker]');
  await expect(calendar.locator('[data-pick-day][tabindex="0"]')).toHaveCount(1);
  await expect(calendar.locator('[data-month-announce]')).toHaveText('');
  const start = await picker.inputValue();
  await calendar.locator('[data-selected-day] [data-pick-day]').press('PageDown');
  await expect(picker).not.toHaveValue(start);
  await expect(calendar.locator('[data-month-announce]')).not.toHaveText('');
  await expect(calendar.locator('[data-selected-day] [data-pick-day]')).toBeFocused();
  await expect(calendar.locator('[data-pick-day][tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('PageUp');
  await expect(picker).toHaveValue(start);
});

test('a month button that disables itself hands the keyboard to the picker', async ({ page }) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-metric="encuentros-view-month"]').click();
  const calendar = page.locator('[data-enc-grid]');
  const next = calendar.locator('[data-month-next]');
  const total = await calendar.locator('[data-month-page]').count();
  for (let i = 0; i < total && (await next.isEnabled()); i += 1) await next.press('Enter');
  await expect(next).toBeDisabled();
  await expect(calendar.locator('[data-month-picker]')).toBeFocused();
});

test('the search says how many results came back, and when there are none', async ({ page }) => {
  await page.goto('/es/calendar/');
  await page.locator('[data-search-open]:visible').first().click();
  const dialog = page.locator('dialog:has([data-search-box])');
  await expect(dialog).toBeVisible();
  const spoken = dialog.locator('[data-search-count]');
  await dialog.locator('[data-search-box]').fill('numen');
  await expect(spoken).toHaveText(/^\d+ resultados?$/);
  await dialog.locator('[data-search-box]').fill('zz-unmatched-qa');
  await expect(spoken).toHaveText('Nada con ese nombre.');
});

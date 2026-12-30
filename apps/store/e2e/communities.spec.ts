/**
 * The communities pages of the app shell (v0.83.0), in a real browser
 * against the built server: «Seguir» without a session is the door to sign
 * in (nothing is followed and no false state is shown), «Perteneces» shows
 * its empty «Sigues» to a visitor without a session (the list lives in the
 * account since cut «Seguir»: e2e/follows.spec.ts), the door «Perteneces a» shows a visitor without
 * a session, and the retired city addresses landing on «Cómo funciona» in
 * their own locale.
 */

import { expect, test } from '@playwright/test';

test('without a session, «Seguir» is the door to sign in and nothing is followed', async ({
  page,
}) => {
  await page.goto('/es/communities/trgcon/');
  const follow = page.locator('[data-metric="community-follow"]');
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  await expect(follow).toContainText('Seguir');
  await follow.click();
  // The same door the rest of the site uses, coming back to this page.
  await expect(page).toHaveURL(
    `/es/lap/session/?vuelta=${encodeURIComponent('/es/communities/trgcon/')}`,
  );
  expect(await page.evaluate(() => localStorage.getItem('numinia-follows'))).toBeNull();

  // And back on the page: no «Sigues» that followed nobody.
  await page.goto('/es/communities/trgcon/');
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  await expect(follow).toContainText('Seguir');
});

test('the communities list has the shared bar: search, filter and the grid-or-list switch', async ({
  page,
}) => {
  await page.goto('/es/communities/');
  const bar = page.locator('[data-list-toolbar]');
  await expect(bar.locator('input[type="search"]')).toBeVisible();
  // The city's own community is in the page but only shown on «Yours»: the list is what is in sight.
  const cards = page.locator('#communities [data-search]:visible');
  await expect(page.locator('#communities > [data-mine-only]')).toBeHidden();
  const all = await cards.count();
  expect(all).toBeGreaterThan(1);

  // The search narrows the cards and the count follows.
  const first = ((await cards.first().locator('[data-f="name"]').textContent()) ?? '').trim();
  await bar.locator('input[type="search"]').fill(first);
  const found = await page.locator('#communities [data-search]:visible').count();
  expect(found).toBeGreaterThan(0);
  expect(found).toBeLessThanOrEqual(all);
  await bar.locator('input[type="search"]').fill('zzzz-nothing-called-this');
  await expect(page.locator('[data-list-state="communities"][data-when="results"]')).toBeVisible();
  await bar.locator('input[type="search"]').fill('');
  await expect(page.locator('#communities [data-search]:visible')).toHaveCount(all);

  // One place narrows the list to the number its option announces, and «clear» brings the rest back.
  await bar.locator('[data-filter-open]').click();
  const options = bar.locator('.lt-groups label:has(input:enabled):visible');
  const counts = await options.locator('[data-count]').allInnerTexts();
  const narrower = counts.findIndex((n) => Number(n) > 0 && Number(n) < all);
  if (narrower >= 0) {
    await options.nth(narrower).locator('input').check();
    await expect(page.locator('#communities [data-search]:visible')).toHaveCount(
      Number(counts[narrower]),
    );
    await expect(bar.locator('[data-filter-open]')).toContainText('· 1');
    await bar.locator('[data-reset]').click();
    await expect(page.locator('#communities [data-search]:visible')).toHaveCount(all);
  }
  await page.keyboard.press('Escape');
  await expect(bar.locator('.lt-filters')).toBeHidden();

  // The switch draws the same cards as rows.
  const grid = page.locator('#communities');
  await bar.locator('[data-layout="list"]').click();
  await expect(grid).toHaveAttribute('data-view', 'list');
  await expect(bar.locator('[data-layout="list"]')).toHaveAttribute('aria-pressed', 'true');
  await bar.locator('[data-layout="grid"]').click();
  await expect(grid).toHaveAttribute('data-view', 'grid');
});

test('the communities rows are put in order from their head, and a second press turns them round', async ({
  page,
}) => {
  await page.goto('/es/communities/');
  const head = page.locator('.lista-cabecera');
  // The head stands only over the rows.
  await expect(head).toBeHidden();
  await page.locator('[data-layout="list"]').click();
  await expect(head).toBeVisible();
  const names = async (): Promise<string[]> =>
    (await page.locator('#communities [data-search]:visible [data-f="name"]').allInnerTexts()).map(
      (n) => n.trim(),
    );
  const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

  await head.locator('[data-sort="name"]').click();
  const up = await names();
  expect(up).toEqual([...up].sort(collator.compare));
  await expect(head.locator('[data-sort="name"]')).toHaveAttribute('data-dir', 'up');
  await head.locator('[data-sort="name"]').click();
  expect(await names()).toEqual([...up].reverse());
  await expect(head.locator('[data-sort="name"]')).toHaveAttribute('data-dir', 'down');

  // The search still narrows what is ordered.
  await page.locator('[data-list-toolbar] input[type="search"]').fill('zzzz-nothing-called-this');
  await expect(page.locator('#communities [data-search]:visible')).toHaveCount(0);
  await page.locator('[data-list-toolbar] input[type="search"]').fill('');
  await expect(page.locator('#communities [data-search]:visible')).toHaveCount(up.length);
});

test('without a session, «Sigues» is empty and the browser list is not read', async ({ page }) => {
  await page.goto('/es/belong/');
  await page.evaluate(() => localStorage.setItem('numinia-follows', '["trgcon"]'));
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#communities [data-search]:visible')).toHaveCount(0);
  await expect(page.locator('#communities [data-mine]')).toHaveCount(0);
  // Not carried over either: that takes a session.
  expect(await page.evaluate(() => localStorage.getItem('numinia-follows'))).toBe('["trgcon"]');
  await page.evaluate(() => localStorage.removeItem('numinia-follows'));
});

test('without a session, «Perteneces a» is a door to sign in that comes back here', async ({
  page,
}) => {
  await page.goto('/belong/');
  await page.waitForLoadState('networkidle');
  // The old address is the communities' list opened on yours.
  await expect(page).toHaveURL('/communities/?tuyas=1');
  const door = page.locator('[data-metric="communities-sign-in"]');
  await expect(door).toBeVisible();
  await expect(door).toHaveAttribute('href', '/lap/session/?vuelta=%2Fcommunities%2F%3Ftuyas%3D1');
  await expect(page.locator('#communities [data-search]:visible')).toHaveCount(0);
});

test('the retired city addresses open «Cómo funciona» in their own locale', async ({ page }) => {
  for (const [from, to] of [
    ['/city/', '/how-it-works/'],
    ['/es/city/', '/es/how-it-works/'],
    ['/ja/city/districts/', '/ja/how-it-works/'],
  ] as const) {
    const response = await page.goto(from);
    expect(new URL(page.url()).pathname).toBe(to);
    expect(response?.status()).toBe(200);
  }
});

/**
 * Sorting the strip of places by dragging (2026-12-09) in a real browser against the built site.
 * As in face-menu.spec.ts the session and the till's overview are played by the browser; so is
 * `/api/strip-layout`, with a one-slot store that stands for the account. What is under test: a
 * square dragged below another moves, the move is sent to the account and survives a reload (the
 * account's copy wins even over an empty browser), a square dropped on another's middle makes a
 * folder, and the sorting code is fetched only once someone is signed in (the landing carries
 * none of it).
 */

import { expect, test, type Page } from '@playwright/test';

const WALLET = '0x42e6000000000000000000000000000000ca26';
const PERSONAL = { id: 'acc_p', kind: 'personal', name: null, role: 'owner', balanceCents: 1840 };
const team = (id: string, name: string): object => ({
  id,
  kind: 'team',
  name,
  role: 'member',
  balanceCents: 0,
});
const ACCOUNTS = [
  PERSONAL,
  team('acc_t_games', 'Numen Games'),
  team('acc_t_tarugo', 'La Tarugo'),
  team('acc_t_zeta', 'Zeta'),
];

interface Account {
  layout: unknown;
  readonly posts: unknown[];
}

/** Signs in and stands in for the account's strip layout; returns what it holds. */
async function signedIn(page: Page): Promise<Account> {
  const account: Account = { layout: null, posts: [] };
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, json: { address: WALLET, rank: 'nomad' } }),
  );
  await page.route('**/api/saldo', (route) => route.fulfill({ json: { accounts: ACCOUNTS } }));
  await page.route('**/api/strip-layout', async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      const sent = (request.postDataJSON() as { layout: unknown }).layout;
      account.layout = sent;
      account.posts.push(sent);
      await route.fulfill({ json: { layout: sent } });
      return;
    }
    await route.fulfill({ json: { layout: account.layout } });
  });
  return account;
}

const SQUARES = '[data-place-strip] [data-metric="strip-org"]';
const names = (page: Page): Promise<(string | null)[]> =>
  page.locator(SQUARES).evaluateAll((els) => els.map((el) => el.getAttribute('data-rail-tip')));

test.describe('sorting the strip by dragging', () => {
  test('the sorting code is fetched only once someone is signed in', async ({ page }) => {
    const fetched: string[] = [];
    page.on('request', (request) => {
      if (/strip-sort/.test(request.url())) fetched.push(request.url());
    });
    await page.goto('/es/');
    await page.waitForLoadState('networkidle');
    expect(fetched).toEqual([]);

    await signedIn(page);
    await page.goto('/es/communities/');
    await expect(page.locator(SQUARES)).toHaveCount(3);
    expect(fetched).toHaveLength(1);
  });

  test('a square dragged below another moves, goes to the account and survives a reload', async ({
    page,
  }) => {
    const account = await signedIn(page);
    await page.goto('/es/communities/');
    await expect(page.locator(SQUARES)).toHaveCount(3);
    expect(await names(page)).toEqual(['Numen Games', 'La Tarugo', 'Zeta']);

    // La Tarugo's lower quarter: «after» Zeta's, not into it.
    const zeta = page.locator(SQUARES).nth(2);
    await page
      .locator(SQUARES)
      .nth(1)
      .dragTo(zeta, { targetPosition: { x: 10, y: (await zeta.boundingBox())!.height - 3 } });
    await expect.poll(() => names(page)).toEqual(['Numen Games', 'Zeta', 'La Tarugo']);
    await expect.poll(() => account.posts.length).toBe(1);
    expect(account.layout).toEqual(['acc_t_games', 'acc_t_zeta', 'acc_t_tarugo']);

    // The account's copy follows the person to a browser that kept nothing.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator(SQUARES)).toHaveCount(3);
    await expect.poll(() => names(page)).toEqual(['Numen Games', 'Zeta', 'La Tarugo']);
  });

  test('a square dropped on another one’s middle makes a folder that survives a reload', async ({
    page,
  }) => {
    const account = await signedIn(page);
    await page.goto('/es/communities/');
    await expect(page.locator(SQUARES)).toHaveCount(3);

    await page.locator(SQUARES).nth(2).dragTo(page.locator(SQUARES).nth(1));
    await expect(page.locator('[data-folder]')).toHaveCount(1);
    await expect.poll(() => account.posts.length).toBe(1);
    expect(account.layout).toEqual([
      'acc_t_games',
      { folder: expect.any(String), name: '', items: ['acc_t_tarugo', 'acc_t_zeta'] },
    ]);

    await page.reload();
    await expect(page.locator('[data-folder] [data-strip-key]')).toHaveCount(2);
    await expect(page.locator('[data-folder-head]')).toBeVisible();
  });

  test('Alt+ArrowDown moves the focused square down, from the keyboard', async ({ page }) => {
    const account = await signedIn(page);
    await page.goto('/es/communities/');
    await expect(page.locator(SQUARES)).toHaveCount(3);
    await page.locator(SQUARES).first().focus();
    await page.keyboard.press('Alt+ArrowDown');
    await expect.poll(() => names(page)).toEqual(['La Tarugo', 'Numen Games', 'Zeta']);
    await expect.poll(() => account.posts.length).toBe(1);
    await expect(page.locator(SQUARES).nth(1)).toBeFocused();
  });
});

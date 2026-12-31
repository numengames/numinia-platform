/**
 * The strip of places and the «Tú» place menu (it replaced the face popover
 * at the top right) in a real browser against the built site. As in
 * session-chrome.spec.ts the e2e server has no auth secrets, so the session
 * and the till's overview are played by the browser (`page.route`), shaped
 * as the routes send them. What is under test: the strip (signed out it
 * shows only the city; signed in it adds you, «+» and one square per
 * community you are in, never the ones the house only enters) and your own
 * menu (the bell beside the name, the lines in order, the foot with the
 * balance, the settings and the way out, the five languages behind the
 * globe, the keyboard's order, axe on a desktop, and the «Tú» sheet on a
 * phone).
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WALLET = '0x42e6000000000000000000000000000000ca26';
const PERSONAL = { id: 'acc_p', kind: 'personal', name: null, role: 'owner', balanceCents: 1840 };
const GAMES = {
  id: 'acc_t_games',
  kind: 'team',
  name: 'Numen Games',
  role: 'admin',
  balanceCents: 0,
};
const TARUGO = {
  id: 'acc_t_tarugo',
  kind: 'team',
  name: 'La Tarugo',
  role: 'member',
  balanceCents: 0,
};
const HOUSE = {
  id: 'acc_t_other',
  kind: 'team',
  name: 'Otra',
  role: 'admin',
  balanceCents: 0,
  as: 'house',
};

async function signedIn(
  page: Page,
  accounts: object[] = [PERSONAL],
  rank = 'nomad',
): Promise<void> {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, json: { address: WALLET, rank } }),
  );
  await page.route('**/api/saldo', (route) => route.fulfill({ json: { accounts } }));
}

const MENU = '[data-place-menu]';
const STRIP = '[data-place-strip]';
/** Your own menu lives on the account's rooms: the summary is its first line. */
const YOU_PATH = '/es/lap/';

/** The lines of your menu, top to bottom, as the page draws them (bell and foot included). */
const LINES = [
  'menu-you-notices',
  'menu-you-summary',
  'menu-you-your-communities',
  'menu-you-agenda',
  'menu-you-your-worlds',
  'menu-you-balance',
  'menu-you-settings',
  'menu-sign-out',
];

test.describe('the strip of places', () => {
  test('signed out it shows only the city', async ({ page }) => {
    await page.goto('/es/communities/');
    await page.waitForLoadState('networkidle');
    const strip = page.locator(STRIP);
    await expect(strip.locator('[data-metric="strip-city"]')).toBeVisible();
    await expect(strip.locator('[data-metric="strip-city"]')).toHaveAttribute('href', '/es/');
    await expect(strip.locator('[data-metric="strip-you"]')).toBeHidden();
    await expect(strip.locator('[data-metric="strip-more"]')).toBeHidden();
    await expect(strip.locator('[data-metric="strip-org"]')).toHaveCount(0);
    // Nothing of yours in the menu beside it either: the city's menu, with the door.
    await expect(page.locator(`${MENU}[data-kind="city"]`)).toBeVisible();
    await expect(page.locator('[data-metric="menu-sign-in"]')).toBeVisible();
    await expect(page.locator('[data-metric="menu-sign-out"]')).toHaveCount(0);
  });

  test('signed in it adds you, «+» and a square per community, the house’s own entries left out', async ({
    page,
  }) => {
    await signedIn(page, [PERSONAL, HOUSE, GAMES, TARUGO]);
    await page.goto('/es/communities/');
    const strip = page.locator(STRIP);
    await expect(strip.locator('[data-metric="strip-city"]')).toBeVisible();
    const you = strip.locator('[data-metric="strip-you"]');
    await expect(you).toBeVisible();
    await expect(you).toHaveAttribute('href', '/es/lap/');
    await expect(you).toHaveAttribute('aria-label', 'Tú');
    const more = strip.locator('[data-metric="strip-more"]');
    await expect(more).toBeVisible();
    await expect(more).toHaveAttribute('href', '/es/crear/');
    await expect(more).toHaveAttribute('aria-label', 'Crear');
    const squares = strip.locator('[data-metric="strip-org"]');
    await expect(squares).toHaveCount(2);
    await expect(squares.nth(0)).toHaveAttribute('data-rail-tip', 'Numen Games');
    await expect(squares.nth(1)).toHaveAttribute('data-rail-tip', 'La Tarugo');
    await expect(squares.nth(0)).toContainText('NG');
    // The house's own entry is not «yours».
    await expect(strip.locator('[aria-label="Otra"]')).toHaveCount(0);
    // The fixture's till accounts name no community of the register: a square opens its panel.
    await expect(squares.nth(0)).toHaveAttribute('href', '/es/panel/?org=acc_t_games');
    await expect(squares.nth(1)).toHaveAttribute('href', '/es/panel/?org=acc_t_tarugo');
  });

  test('is axe clean on a desktop, with its squares', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signedIn(page, [PERSONAL, GAMES, TARUGO]);
    await page.goto(YOU_PATH);
    await expect(page.locator('[data-metric="strip-org"]')).toHaveCount(2);
    const results = await new AxeBuilder({ page }).include(STRIP).analyze();
    expect(results.violations).toEqual([]);
  });

  test('the place you are in is the one lit: the city, you, «+»', async ({ page }) => {
    await signedIn(page);
    const strip = page.locator(STRIP);
    await page.goto('/es/communities/');
    await expect(strip.locator('[data-metric="strip-city"]')).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(strip.locator('[data-metric="strip-you"]')).not.toHaveAttribute(
      'aria-current',
      'true',
    );
    await page.goto(YOU_PATH);
    await expect(strip.locator('[data-metric="strip-you"]')).toHaveAttribute(
      'aria-current',
      'true',
    );
    // «+» leads to /crear/; its places (the encounter's form here) keep it lit.
    await page.goto('/es/crear/encuentro/');
    await expect(strip.locator('[data-metric="strip-more"]')).toHaveAttribute(
      'aria-current',
      'true',
    );
  });
});

test.describe('the «Tú» place menu', () => {
  test('the bell sits beside your name, then the lines in order, then the foot', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page);
    await page.goto(YOU_PATH);
    const menu = page.locator(`${MENU}[data-kind="you"]`);
    await expect(menu).toBeVisible();
    const name = menu.locator('[data-menu-name]');
    await expect(name).toHaveText('Tú');
    const bell = menu.locator('[data-metric="menu-you-notices"]');
    await expect(bell).toBeVisible();
    await expect(bell).toHaveAttribute('href', '/es/notifications/');
    await expect(bell).toHaveAttribute('aria-label', 'Avisos');
    // Beside the name: the same row, to its right.
    const nameBox = await name.boundingBox();
    const bellBox = await bell.boundingBox();
    expect(bellBox!.x).toBeGreaterThanOrEqual(nameBox!.x + nameBox!.width - 1);
    expect(bellBox!.y).toBeLessThanOrEqual(nameBox!.y + nameBox!.height);
    expect(bellBox!.y + bellBox!.height).toBeGreaterThanOrEqual(nameBox!.y);

    // What is going on with you, then what is yours, then the account's two rooms.
    const lines = menu.locator('nav a.rail-item');
    await expect(lines).toHaveCount(4);
    await expect(lines.nth(0)).toHaveText('Resumen');
    await expect(lines.nth(0)).toHaveAttribute('href', '/es/lap/');
    await expect(lines.nth(1)).toHaveText('Tus comunidades');
    await expect(lines.nth(1)).toHaveAttribute('href', '/es/communities/?tuyas=1');
    await expect(lines.nth(2)).toHaveText('Tu agenda');
    await expect(lines.nth(2)).toHaveAttribute('href', '/es/agenda/');
    await expect(lines.nth(3)).toHaveText('Tus mundos');
    await expect(lines.nth(3)).toHaveAttribute('href', '/es/mis-mundos/');
    // The page you are on is the lit one.
    await expect(lines.nth(0)).toHaveAttribute('aria-current', 'page');

    const foot = menu.locator('.rail-pie a.pie-link:visible');
    await expect(foot).toHaveText(['Saldo', 'Ajustes', 'Cerrar sesión']);
    await expect(foot.nth(0)).toHaveAttribute('href', '/es/saldo/');
    await expect(foot.nth(1)).toHaveAttribute('href', '/es/lap/settings/');
    await expect(foot.nth(2)).toHaveAttribute('href', '/es/lap/session/?salir=1');
    // Whole menu, top to bottom, in the order the page draws it.
    const order = await menu
      .locator('a[data-metric^="menu-"]:visible')
      .evaluateAll((links) => links.map((link) => link.getAttribute('data-metric')));
    expect(order).toEqual(LINES);
  });

  test('has no presence, no character sheet, no dead control; signed out it offers the door, not the way out', async ({
    page,
  }) => {
    await signedIn(page);
    await page.goto(YOU_PATH);
    const menu = page.locator(`${MENU}[data-kind="you"]`);
    await expect(menu.getByText(/estado|en línea|online/i)).toHaveCount(0);
    await expect(menu.locator('[disabled], [aria-disabled="true"]')).toHaveCount(0);
    // The character sheet hangs from the city's game group, not from here.
    await expect(menu.locator('[data-metric="menu-you-character"]')).toHaveCount(0);
    await expect(menu.locator('[data-metric="menu-sign-in"]')).toBeHidden();
    await expect(menu.locator('[data-metric="menu-sign-out"]')).toBeVisible();

    const out = await page.context().newPage();
    await out.goto(YOU_PATH);
    await out.waitForLoadState('networkidle');
    const door = out.locator(`${MENU} [data-metric="menu-sign-in"]`);
    await expect(door).toBeVisible();
    await expect(door).toHaveText('Entrar');
    await expect(out.locator(`${MENU} [data-metric="menu-sign-out"]`)).toBeHidden();
    await out.close();
  });

  test('the five languages sit behind the globe, and choosing one is kept in the address', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page);
    await page.goto(YOU_PATH);
    const fold = page.locator(`${MENU} [data-lang-menu]`);
    await expect(fold.locator('summary')).toBeVisible();
    await expect(fold.locator('summary')).toContainText('Español');
    await expect(fold).not.toHaveAttribute('open', /.*/);
    await fold.locator('summary').click();
    const codes = ['es', 'en', 'ja', 'ko', 'pt-br'];
    for (const code of codes)
      await expect(fold.locator(`[data-metric="lang-${code}"]`)).toBeVisible();
    await expect(fold.locator('a')).toHaveCount(5);
    await expect(fold.locator('[data-metric="lang-es"]')).toHaveAttribute('aria-current', 'true');
    await expect(fold.locator('[data-metric="lang-ja"]')).toHaveText('日本語');
    await expect(fold.locator('[data-metric="lang-ja"]')).toHaveAttribute('href', '/ja/lap/');
    await fold.locator('[data-metric="lang-ja"]').click();
    await page.waitForURL('**/ja/lap/');
    await expect(page.locator(`${MENU} [data-menu-name]`)).toHaveText('あなた');
  });

  test('the keyboard walks it in order: the bell, the lines, the foot, then the globe and its five languages', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await signedIn(page);
    await page.goto(YOU_PATH);
    await page.locator('[data-metric="menu-you-notices"]').focus();
    const metrics: string[] = [];
    const walk = async (until: string): Promise<void> => {
      for (let step = 0; step < 20 && metrics.at(-1) !== until; step += 1) {
        metrics.push(
          await page.evaluate(() => document.activeElement?.getAttribute('data-metric') ?? 'none'),
        );
        if (metrics.at(-1) === until) return;
        await page.keyboard.press('Tab');
      }
    };
    await walk('menu-sign-out');
    // The fold button sits beside the bell, at the head.
    const [bell, ...rest] = LINES;
    expect(metrics).toEqual([bell, 'menu-fold', ...rest]);
    // The globe is the next stop; Enter opens it and its languages follow.
    await page.keyboard.press('Tab');
    await expect(page.locator(`${MENU} [data-metric="menu-language-open"]`)).toBeFocused();
    await page.keyboard.press('Enter');
    const languages: string[] = [];
    for (let step = 0; step < 5; step += 1) {
      await page.keyboard.press('Tab');
      languages.push(
        await page.evaluate(() => document.activeElement?.getAttribute('data-metric') ?? 'none'),
      );
    }
    expect(languages).toEqual(['lang-en', 'lang-es', 'lang-pt-br', 'lang-ja', 'lang-ko']);
  });

  test('every language says it in its own words', async ({ page }) => {
    await signedIn(page);
    const words: Array<[string, string, string[], string]> = [
      ['/lap/', 'You', ['Overview', 'Your communities', 'Your agenda', 'Your worlds'], 'Sign out'],
      [
        '/ja/lap/',
        'あなた',
        ['概要', 'あなたのコミュニティ', 'あなたの予定', 'あなたのワールド'],
        'ログアウト',
      ],
      ['/ko/lap/', '나', ['개요', '내 커뮤니티', '내 일정', '내 월드'], '로그아웃'],
      [
        '/pt-br/lap/',
        'Você',
        ['Resumo', 'Suas comunidades', 'Sua agenda', 'Seus mundos'],
        'Encerrar sessão',
      ],
    ];
    for (const [path, name, lines, signOut] of words) {
      await page.goto(path);
      const menu = page.locator(`${MENU}[data-kind="you"]`);
      await expect(menu.locator('[data-menu-name]')).toHaveText(name);
      await expect(menu.locator('nav a.rail-item')).toHaveText(lines);
      await expect(menu.locator('[data-metric="menu-sign-out"]')).toHaveText(signOut);
    }
  });

  test('is axe clean on a desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signedIn(page, [PERSONAL, GAMES, TARUGO]);
    await page.goto(YOU_PATH);
    await expect(page.locator('[data-metric="menu-sign-out"]')).toBeVisible();
    const results = await new AxeBuilder({ page }).include(MENU).analyze();
    expect(results.violations).toEqual([]);
  });

  test('on a phone the same is yours in the «Tú» sheet, axe clean', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signedIn(page, [PERSONAL, GAMES], 'oracle');
    await page.goto('/es/communities/');
    await page.locator('[data-metric="tab-you"]').click();
    const sheet = page.locator('#hoja-tu');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-metric="sheet-card"]')).toContainText('0x42e6…ca26');
    await expect(sheet.locator('[data-metric="sheet-card"]')).toContainText('Oráculo');
    await expect(sheet.locator('[data-metric="sheet-sign-out"]')).toBeVisible();
    const results = await new AxeBuilder({ page }).include('#hoja-tu').analyze();
    expect(results.violations).toEqual([]);
  });
});

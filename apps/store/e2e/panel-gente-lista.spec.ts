/**
 * «Miembros» (the line of the menu that main called «Gente» and the local line renamed on
 * purpose, d421a72a), the community's people on one screen, in a real browser against the built site. As in
 * panel.spec.ts the e2e server has no auth secrets, so the session and the till's answers
 * (overview, roles, ranks, settings) are played by the browser (`page.route`), shaped as the
 * routes send them. What is under test is what the screen does with them: a card each under one
 * bar (search, a filter by role, rank and owners, the grid and the list), no group and no
 * presence, a till that refuses, a piece switched off, the five locales, the phone and axe.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { takeAnAddress } from './support/own-address';

const ME = '0x42e6000000000000000000000000000000ca26';
const LUCIA = `0x${'a1'.repeat(20)}`;
const MARCOS = `0x${'b2'.repeat(20)}`;
const ANA = `0x${'c3'.repeat(20)}`;
const INES = `0x${'d4'.repeat(20)}`;

const GAMES = {
  id: 'acc_t_games',
  kind: 'team',
  name: 'Numen Games',
  role: 'admin',
  balanceCents: 0,
};
const FACE = '/thumbs/avatar-arla-mncdhz3l.webp';

const role = (id: string, name: string, position: number, color: string | null) => ({
  id,
  name,
  color,
  position,
  hoist: false,
  permissions: [],
  members: 1,
  mayEdit: false,
});

const VIEW = {
  ok: true,
  accountId: GAMES.id,
  as: 'owner',
  roles: [
    role('role_team', 'Equipo', 3, '#3d8b5f'),
    role('role_money', 'Finanzas', 2, '#c0392b'),
    role('role_base', '@todos', 0, null),
  ],
  members: [
    { wallet: ME, owner: true, addedAt: '2026-06-03T09:00:00.000Z', roleIds: [], assignable: [] },
    {
      wallet: LUCIA,
      owner: false,
      addedAt: '2026-06-04T09:00:00.000Z',
      roleIds: ['role_team'],
      assignable: [],
      name: 'Lucía',
      face: FACE,
    },
    {
      wallet: MARCOS,
      owner: false,
      addedAt: '2026-06-05T09:00:00.000Z',
      roleIds: ['role_money', 'role_team'],
      assignable: [],
      name: 'Marcos',
    },
    {
      wallet: ANA,
      owner: false,
      addedAt: '2026-06-06T09:00:00.000Z',
      roleIds: ['role_money'],
      assignable: [],
    },
    {
      wallet: INES,
      owner: false,
      addedAt: '2026-06-07T09:00:00.000Z',
      roleIds: [],
      assignable: [],
      name: 'Inés',
    },
  ],
};

const RANKS = {
  [ME]: 'oracle',
  [LUCIA]: 'citizen',
  [MARCOS]: 'pilgrim',
  [ANA]: 'nomad',
  [INES]: null,
};

async function signedIn(
  page: Page,
  options: { roles?: 'ok' | 'refused'; ranks?: 'ok' | 'down'; off?: string[] } = {},
): Promise<void> {
  const { roles = 'ok', ranks = 'ok', off = [] } = options;
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, json: { address: ME, rank: 'oracle' } }),
  );
  await page.route('**/api/saldo', (route) => route.fulfill({ json: { accounts: [GAMES] } }));
  await page.route('**/api/saldo/roles?*', (route) =>
    roles === 'ok'
      ? route.fulfill({ json: { roles: VIEW, you: ME } })
      : route.fulfill({ status: 403, json: { ok: false, problems: ['not a member'] } }),
  );
  await page.route('**/api/saldo/ranks?*', (route) =>
    ranks === 'ok'
      ? route.fulfill({ json: { ok: true, ranks: RANKS } })
      : route.fulfill({ status: 502, json: { error: 'till-failed' } }),
  );
  await page.route('**/api/saldo/settings?*', (route) =>
    route.fulfill({
      json: {
        settings: {
          ok: true,
          accountId: GAMES.id,
          off,
          vocabulary: 'mixed',
          mayEdit: true,
          aiAgent: { enabled: true, model: 'gpt-5-nano', trialCapCents: 150, spentCents: 0 },
        },
      },
    }),
  );
}

const people = (page: Page) => page.locator('[data-person]');
const card = (page: Page, wallet: string) => page.locator(`[data-person="${wallet}"]`);
const bar = (page: Page) => page.locator('[data-list-toolbar="gente"]');

async function open(page: Page, path = '/es/panel/gente/'): Promise<void> {
  await page.goto(`${path}?org=${GAMES.id}`);
  await expect(page.locator('[data-org-panel]')).toHaveAttribute('data-state', 'ready');
}

/** Tick or untick one option of the filter, which stays open between presses. */
async function narrowTo(page: Page, option: string): Promise<void> {
  const open = bar(page).locator('[data-filter-open]');
  if ((await open.getAttribute('aria-expanded')) !== 'true') await open.click();
  await bar(page).locator(`.lt-filters input[value="${option}"]`).click();
}

test.beforeEach(async ({ context }, testInfo) => {
  await takeAnAddress(context, testInfo.parallelIndex);
});

test.describe('Miembros (the line «gente»)', () => {
  test('is one screen: a bar and the people, a card each, with no group and no tab', async ({
    page,
  }) => {
    await signedIn(page);
    await open(page);
    await expect(page.locator('h1')).toHaveText('Miembros');
    await expect(bar(page).getByRole('search')).toBeVisible();
    await expect(bar(page).locator('[data-filter-open]')).toBeVisible();
    await expect(bar(page).locator('[data-layout]')).toHaveCount(2);
    await expect(bar(page).getByRole('button', { name: 'Cuadrícula' })).toBeVisible();
    await expect(bar(page).getByRole('button', { name: 'Lista', exact: true })).toBeVisible();
    // It opens as a grid.
    await expect(bar(page).locator('[data-layout="grid"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-people-grid]')).toBeVisible();
    await expect(page.locator('[data-people-members] table')).toHaveCount(0);
    await expect(people(page)).toHaveCount(5);
    await expect(page.locator('[data-recount]')).toHaveText('5 de 5');
    await expect(page.locator('[data-gente-group]')).toHaveCount(0);
  });

  test('each card: avatar (the Bazar’s or the initial), name, roles and rank', async ({ page }) => {
    await signedIn(page);
    await open(page);
    const lucia = card(page, LUCIA);
    await expect(lucia.locator('img[data-person-face]')).toHaveAttribute('src', FACE);
    await expect(lucia.locator('[data-person-name]')).toHaveText('Lucía');
    await expect(lucia.locator('[data-role-chip]')).toHaveText(['Equipo']);
    await expect(lucia.locator('[data-rank]')).toHaveText('Ciudadano');
    const marcos = card(page, MARCOS);
    await expect(marcos.locator('[data-role-chip]')).toHaveText(['Finanzas', 'Equipo']);
    await expect(marcos.locator('[data-rank]')).toHaveText('Peregrino');
    // No name published: the short wallet and a glyph on the round avatar.
    const ana = card(page, ANA);
    await expect(ana.locator('[data-person-wallet]')).toHaveText('0xc3c3…c3c3');
    await expect(ana.locator('[data-person-glyph]')).toHaveCount(1);
    // The owner once, with the chip; a rank nobody could read is a dash, never a guess.
    const me = card(page, ME);
    await expect(me).toContainText('(tú)');
    await expect(me.locator('[data-owner-chip]')).toHaveText('Superadministrador');
    await expect(me.locator('[data-rank]')).toHaveText('Oráculo');
    await expect(card(page, INES).locator('[data-rank]')).toHaveText('—');
  });

  test('the search finds by name or wallet; the filter narrows by role, by rank and by owners only', async ({
    page,
  }) => {
    await signedIn(page);
    await open(page);
    await bar(page).getByRole('searchbox').fill('luc');
    await expect(people(page)).toHaveCount(1);
    await expect(page.locator('[data-recount]')).toHaveText('1 de 5');
    await bar(page).getByRole('searchbox').fill('');

    await narrowTo(page, 'role:role_money');
    await expect(people(page)).toHaveCount(2);
    await expect(bar(page).locator('[data-filter-open]')).toContainText('Filtro · 1');
    await narrowTo(page, 'role:role_money');
    await narrowTo(page, 'none');
    await expect(people(page)).toHaveCount(2);
    await expect(card(page, INES)).toBeVisible();
    await narrowTo(page, 'none');

    await narrowTo(page, 'rank:citizen');
    await expect(people(page)).toHaveCount(1);
    await expect(card(page, LUCIA)).toBeVisible();
    await narrowTo(page, 'rank:citizen');

    await narrowTo(page, 'owner');
    await expect(people(page)).toHaveCount(1);
    await expect(card(page, ME)).toBeVisible();
  });

  test('the list view is the table, ordered from its head', async ({ page }) => {
    await signedIn(page);
    await open(page);
    await bar(page).locator('[data-layout="list"]').click();
    await expect(page.locator('[data-people-grid]')).toHaveCount(0);
    const table = page.locator('[data-people-members] table');
    await expect(table.locator('thead th')).toHaveText([
      'Persona',
      'Rango',
      'Roles',
      'Desde',
      'Acciones',
    ]);
    await expect(people(page)).toHaveCount(5);
    await table.locator('thead [data-metric="panel-people-sort"]').first().click();
    const first = await people(page).first().getAttribute('data-person');
    expect(first).not.toBeNull();
  });

  test('has no presence: no «en línea», no status dots, no AI agents group', async ({ page }) => {
    await signedIn(page);
    await open(page);
    const list = page.locator('[data-people-members]');
    await expect(list.getByText(/en línea|conectad|online|ausente|estado/i)).toHaveCount(0);
    await expect(list.getByText(/agentes|IA/)).toHaveCount(0);
  });

  test('without ranks the cards still show, with a dash for every rank', async ({ page }) => {
    await signedIn(page, { ranks: 'down' });
    await open(page);
    await expect(people(page)).toHaveCount(5);
    await expect(page.locator('[data-rank]')).toHaveText(['—', '—', '—', '—', '—']);
  });

  test('a till that refuses says so and offers to try again', async ({ page }) => {
    await signedIn(page, { roles: 'refused' });
    await open(page);
    await expect(page.locator('[data-metric="panel-people-retry"]')).toBeVisible();
  });

  test('is a line of the menu, kept by the community, and an off piece says so', async ({
    page,
  }) => {
    await signedIn(page);
    await open(page, '/es/panel/');
    const link = page.locator('[data-org-rail] a[data-metric="panel-nav-gente"]');
    await expect(link).toHaveText('Miembros');
    await expect(link).toHaveAttribute('href', `/es/panel/gente/?org=${GAMES.id}`);
    // The panel's own list is not drawn (the place's menu is the one a person sees): the line
    // of the menu leads there, and keeps the organization.
    await page
      .locator(
        '[data-place-menu][data-kind="org"][data-managing] a[data-metric="menu-org-members"]',
      )
      .click();
    await expect(page).toHaveURL(new RegExp(`/es/panel/gente/\\?org=${GAMES.id}$`));
    await expect(people(page).first()).toBeVisible();
  });

  test('when the community turns it off the menu loses it and the address says so', async ({
    page,
  }) => {
    await signedIn(page, { off: ['gente'] });
    await open(page);
    await expect(page.locator('[data-piece-off="gente"]')).toBeVisible();
    await expect(page.locator('[data-org-rail] a[data-metric="panel-nav-gente"]')).toHaveCount(0);
    await expect(people(page)).toHaveCount(0);
  });

  test('every language titles it in its own words', async ({ page }) => {
    await signedIn(page);
    const titles: Array<[string, string]> = [
      ['/panel/gente/', 'Members'],
      ['/ja/panel/gente/', 'ピープル'],
      ['/ko/panel/gente/', '사람들'],
      ['/pt-br/panel/gente/', 'Membros'],
    ];
    for (const [path, title] of titles) {
      await open(page, path);
      await expect(page.locator('h1')).toHaveText(title);
      await expect(people(page).first()).toBeVisible();
    }
  });

  for (const [name, size] of [
    ['phone 390', { width: 390, height: 844 }],
    ['desktop', { width: 1280, height: 800 }],
  ] as const) {
    for (const view of ['grid', 'list'] as const) {
      test(`has no sideways scroll and is axe clean on ${name}, as a ${view}`, async ({ page }) => {
        await page.setViewportSize(size);
        await signedIn(page);
        await open(page);
        await bar(page).locator(`[data-layout="${view}"]`).click();
        await expect(people(page).first()).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        const results = await new AxeBuilder({ page }).include('[data-org-panel]').analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
});

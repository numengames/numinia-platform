/**
 * «El panel» (/panel/) in a real browser against the built site: from the
 * account menu to the organization's pieces. As in saldo.spec.ts and
 * members.spec.ts the e2e server has no auth secrets, so the session and the
 * till's answers are played by the browser (`page.route`), shaped as the
 * routes send them; the fixture desk is not touched. What is under test is
 * what the panel does with each answer: the door in the menu, the
 * organization in the address, the switcher, what each person is in each
 * organization, the pieces built and not, the Oracle's rooms, the phone.
 *
 * One skeleton (2026-12-01): the place's menu beside the strip is the panel's menu on a
 * desktop, and a phone upright wears the community's tabs under its header. The panel's own
 * list of pieces (`[data-org-rail]`) and its switcher stay in the page for the screens and the
 * tests but are drawn only where nothing else says the same: the rail never, the switcher on
 * a phone upright. Their texts and links are checked attached; what a person sees is checked
 * in the menu and in the tabs.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { takeAnAddress } from './support/own-address';

const WALLET = '0x42e6000000000000000000000000000000ca26';
const OTHER = `0x${'cd'.repeat(20)}`;

const PERSONAL = { id: 'acc_p', kind: 'personal', name: null, role: 'owner', balanceCents: 420 };
const GAMES = {
  id: 'acc_t_games',
  kind: 'team',
  name: 'Numen Games',
  role: 'admin',
  balanceCents: 14_280,
};
const ACTIVE = {
  id: 'acc_t_active',
  kind: 'team',
  name: 'Active Inference Institute',
  role: 'member',
  balanceCents: 6_420,
};
const TARUGO = {
  id: 'acc_t_tarugo',
  kind: 'team',
  name: 'La Tarugo',
  role: 'member',
  balanceCents: 3_650,
};
const TEAMS = [GAMES, ACTIVE, TARUGO];

/** What the person is in each organization: owner, a member with a role, or the house. */
const STANDING: Record<string, { as: 'owner' | 'member' | 'house'; held: string[] }> = {
  [GAMES.id]: { as: 'owner', held: [] },
  [ACTIVE.id]: { as: 'member', held: ['role_finance'] },
  [TARUGO.id]: { as: 'house', held: [] },
};

const role = (id: string, name: string, position: number, extra: object = {}) => ({
  id,
  name,
  color: null,
  position,
  hoist: false,
  permissions: [],
  members: 0,
  mayEdit: position > 0,
  ...extra,
});

function organization(id: string) {
  const { as, held } = STANDING[id] ?? { as: 'member' as const, held: [] };
  return {
    ok: true,
    accountId: id,
    as,
    roles: [
      role('role_admin', 'Administración', 2, { permissions: ['administrator'], members: 1 }),
      role('role_finance', 'Finanzas', 1, { permissions: ['manage-balance'], members: 1 }),
      role('role_base', '@todos', 0, { permissions: ['enter-worlds', 'top-up'], members: 2 }),
    ],
    members: [
      {
        wallet: OTHER,
        owner: true,
        addedAt: '2026-09-01T00:00:00.000Z',
        roleIds: [],
        assignable: [],
      },
      ...(as === 'house'
        ? []
        : [
            {
              wallet: WALLET,
              owner: as === 'owner',
              addedAt: '2026-09-02T00:00:00.000Z',
              roleIds: held,
              assignable: [],
            },
          ]),
    ],
  };
}

function statementOf(account: (typeof TEAMS)[number]) {
  return {
    statement: {
      account,
      balanceCents: account.balanceCents,
      lowBalance: false,
      lots: [],
      spend: [],
      spendTotalCents: 0,
      lines: [],
      members: [],
    },
    you: WALLET,
    access: {
      as: STANDING[account.id]?.as ?? 'member',
      permissions: ['enter-worlds', 'top-up', 'view-balance'],
      holders: {},
    },
  };
}

interface Seen {
  /** Every address under /api/saldo that the page asked for. */
  readonly saldo: string[];
  /** The `cuenta` of each roles request, in order. */
  readonly roles: string[];
  /** The `cuenta` of each statement request, in order. */
  readonly statements: string[];
}

/** A session of this rank, and the till answering for these accounts. */
async function signedIn(page: Page, rank: string, accounts: object[] = [PERSONAL, ...TEAMS]) {
  const seen: Seen = { saldo: [], roles: [], statements: [] };
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/saldo')) seen.saldo.push(`${url.pathname}${url.search}`);
  });
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, json: { address: WALLET, rank } }),
  );
  await page.route('**/api/saldo/roles?*', (route: Route) => {
    const id = new URL(route.request().url()).searchParams.get('cuenta') ?? '';
    seen.roles.push(id);
    return route.fulfill({ json: { roles: organization(id), you: WALLET } });
  });
  await page.route('**/api/saldo/statement?*', (route: Route) => {
    const id = new URL(route.request().url()).searchParams.get('cuenta') ?? '';
    seen.statements.push(id);
    const account = [PERSONAL, ...TEAMS].find((entry) => entry.id === id) ?? GAMES;
    return route.fulfill({ json: statementOf(account as (typeof TEAMS)[number]) });
  });
  await page.route('**/api/saldo/log?*', (route: Route) =>
    route.fulfill({ json: { log: { ok: true, accountId: GAMES.id, lines: [] } } }),
  );
  await page.route('**/api/saldo', (route: Route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { accounts } })
      : route.fulfill({ json: { result: { ok: true } } }),
  );
  // An Oracle's strip also reads the register of every community (the e2e server has no secrets).
  await page.route('**/api/admin/communities', (route: Route) =>
    route.fulfill({ json: { communities: [] } }),
  );
  return seen;
}

const panel = (page: Page) => page.locator('[data-org-panel]');
const rail = (page: Page) => page.locator('[data-org-rail]');

async function ready(page: Page): Promise<void> {
  await expect(panel(page)).toHaveAttribute('data-state', 'ready');
}

const BUILT = [
  'summary',
  'gente',
  'gatherings',
  'venues',
  'agents',
  'balance',
  'lab',
  'settings',
] as const;

/** The till's account of the community «numen-games» in the register: the strip and the menu know it by it. */
const NUMEN_GAMES = {
  id: 'acc_t_2e2dd18c880ba974da1512dc7cde2431',
  kind: 'team',
  name: 'Numen Games',
  role: 'admin',
  balanceCents: 14_280,
};

test.beforeEach(async ({ context }, testInfo) => {
  await takeAnAddress(context, testInfo.parallelIndex);
});

test.describe('the door', () => {
  // «Gestión» is no line of its own any more: whoever runs the community finds, under «La llevas
  // tú» in its menu, the lines of its management — the first of them its summary.
  test('whoever runs a community finds its management under «La llevas tú» in its menu, and the way to its panel', async ({
    page,
  }) => {
    await signedIn(page, 'nomad', [PERSONAL, NUMEN_GAMES]);
    await page.goto('/es/communities/numen-games/');
    const door = page.locator(
      '[data-place-menu][data-kind="org"] .menu-own [data-metric="menu-org-summary"]',
    );
    await expect(door).toBeVisible();
    await expect(door).toHaveText('Resumen');
    await expect(page.locator('[data-place-menu][data-kind="org"] [data-runs-label]')).toHaveText(
      'La llevas tú',
    );
    await expect(door).toHaveAttribute('href', `/es/panel/?org=${NUMEN_GAMES.id}`);
    // The strip carries a square for the community, lit while you are on it.
    const square = page.locator('[data-place-strip] [data-metric="strip-org"]');
    await expect(square).toHaveCount(1);
    await expect(square).toHaveAttribute('href', '/es/communities/numen-games/');
    await expect(square).toHaveAttribute('aria-current', 'true');
    await door.click();
    await expect(page).toHaveURL(new RegExp(`/es/panel/\\?org=${NUMEN_GAMES.id}$`));
    await ready(page);
  });

  test('signed out the menu offers no «Gestión», and signing in is one line of it', async ({
    page,
  }) => {
    await page.goto('/es/communities/numen-games/');
    await expect(page.locator('[data-metric="menu-org-summary"]')).toBeHidden();
    await expect(page.locator('[data-metric="strip-org"]')).toHaveCount(0);
    await expect(page.locator('[data-place-menu] [data-metric="menu-sign-in"]')).toBeVisible();
  });

  test('someone who does not run the community has no «Gestión» on its menu', async ({ page }) => {
    await signedIn(page, 'nomad', [PERSONAL, ACTIVE]);
    await page.goto('/es/communities/numen-games/');
    await expect(page.locator('[data-place-strip] [data-metric="strip-org"]')).toHaveCount(1);
    await expect(page.locator('[data-metric="menu-org-summary"]')).toBeHidden();
  });

  test('the strip asks the till for your communities, a square each, and a square opens the panel of one that has no cover', async ({
    page,
  }) => {
    const seen = await signedIn(page, 'nomad');
    await page.goto('/es/communities/');
    const squares = page.locator('[data-place-strip] [data-metric="strip-org"]');
    await expect(squares).toHaveCount(TEAMS.length);
    expect(
      await squares.evaluateAll((all) => all.map((a) => a.getAttribute('data-rail-tip'))),
    ).toEqual(TEAMS.map((team) => team.name));
    await expect(squares.first()).toHaveAttribute('href', `/es/panel/?org=${GAMES.id}`);
    expect(seen.saldo.length).toBeGreaterThan(0);
    expect(new Set(seen.saldo)).toEqual(new Set(['/api/saldo']));
    await squares.nth(1).click();
    await expect(page).toHaveURL(/\/es\/panel\/\?org=acc_t_active$/);
    await ready(page);
    await expect(page.locator('[data-org-name]')).toHaveText('Active Inference Institute');
  });

  test('signed out nothing asks the till', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/saldo')) asked.push(request.url());
    });
    await page.goto('/es/communities/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-session', 'out');
    expect(asked).toEqual([]);
  });

  // The list of communities reads the till too, on purpose: «Todas | Tuyas» draws your
  // role and your panel's door on your own cards, and that is what the till knows
  // (own-communities.ts). It shares the one read with the strip and the menu
  // (lib/saldo-once.ts), so the till is asked once and the page settles.
  test('the list of communities asks the till once, for the strip, the menu and the cards of yours, and settles', async ({
    page,
  }) => {
    const seen = await signedIn(page, 'oracle');
    await page.goto('/es/communities/');
    await page.waitForLoadState('networkidle');
    expect(seen.saldo).toEqual(['/api/saldo']);
  });

  // The menu speaks all five languages (lib/place-menu.ts reads APP_SHELL_UI), and the door
  // leads to the panel of the same language.
  test('every language leads its menu’s summary line to the panel of the same language', async ({
    page,
  }) => {
    await signedIn(page, 'nomad', [PERSONAL, NUMEN_GAMES]);
    const words: Array<[string, string, string]> = [
      ['/es/communities/numen-games/', 'Resumen', '/es/panel/'],
      ['/communities/numen-games/', 'Overview', '/panel/'],
      ['/ja/communities/numen-games/', '概要', '/ja/panel/'],
      ['/ko/communities/numen-games/', '개요', '/ko/panel/'],
      ['/pt-br/communities/numen-games/', 'Resumo', '/pt-br/panel/'],
    ];
    for (const [path, word, href] of words) {
      await page.goto(path);
      const door = page.locator('[data-place-menu] .menu-own [data-metric="menu-org-summary"]');
      await expect(door).toBeVisible();
      await expect(door).toContainText(word);
      await expect(door).toHaveAttribute('href', `${href}?org=${NUMEN_GAMES.id}`);
    }
  });
});

test.describe('without a session, or without an organization', () => {
  test('signed out, every screen asks you to sign in and comes back to itself', async ({
    page,
  }) => {
    for (const path of [
      '/es/panel/',
      '/es/panel/miembros/',
      '/es/panel/roles/',
      '/es/panel/saldo/',
    ]) {
      await page.goto(path);
      const door = page.locator('[data-org-signed-out] a');
      await expect(door).toBeVisible();
      await expect(door).toHaveAttribute(
        'href',
        `/es/lap/session/?vuelta=${encodeURIComponent(path)}`,
      );
      await expect(door).toHaveAttribute('data-metric', 'panel-sign-in');
      // Nothing of the panel is offered to someone who is out.
      await expect(rail(page)).toBeHidden();
    }
  });

  test('with no organization: one sentence and the way to Saldo, where one is created', async ({
    page,
  }) => {
    await signedIn(page, 'nomad', [PERSONAL]);
    await page.goto('/es/panel/');
    const none = page.locator('[data-org-none]');
    await expect(none).toContainText('Todavía no estás en ninguna comunidad');
    await expect(none.locator('a')).toHaveAttribute('href', '/es/saldo/');
    await expect(none.locator('a')).toHaveAttribute('data-metric', 'panel-none-saldo');
    await expect(panel(page)).toHaveAttribute('data-state', 'empty');
    await expect(rail(page)).toBeHidden();
  });

  test('when the till does not answer it says so and offers to try again', async ({ page }) => {
    await page.route('**/api/auth/session', (route) =>
      route.fulfill({ status: 200, json: { address: WALLET, rank: 'nomad' } }),
    );
    await page.route('**/api/saldo', (route) => route.fulfill({ status: 502, json: {} }));
    await page.goto('/es/panel/');
    await expect(page.locator('[data-org-failed]')).toContainText('La caja no ha respondido');
    await expect(page.locator('[data-org-failed] button')).toBeVisible();
  });
});

test.describe('the organization in the address', () => {
  test('with one organization the panel shows it, with no switcher to choose', async ({ page }) => {
    await signedIn(page, 'nomad', [PERSONAL, GAMES]);
    await page.goto('/es/panel/');
    await ready(page);
    await expect(page.locator('[data-org-switch]')).toContainText('Panel de');
    await expect(page.locator('[data-org-switch]')).toContainText('Numen Games');
    await expect(page.locator('#org-switch')).toHaveCount(0);
    await expect(page.locator('[data-org-name]')).toHaveText('Numen Games');
    await expect(page.locator('h1')).toHaveText('Resumen');
  });

  test('with several, a labelled selector lists them (never the personal account) and changes ?org=', async ({
    page,
  }) => {
    // The selector is drawn on a phone upright; a desktop changes community from the strip.
    await page.setViewportSize({ width: 390, height: 844 });
    await signedIn(page, 'nomad');
    await page.goto('/es/panel/');
    await ready(page);
    const select = page.getByLabel('Panel de');
    await expect(select).toBeVisible();
    await expect(select.locator('option')).toHaveText([
      'Numen Games',
      'Active Inference Institute',
      'La Tarugo',
    ]);
    await expect(select).toHaveValue(GAMES.id);
    await expect(select).toHaveAttribute('data-metric', 'panel-org');

    await select.selectOption(ACTIVE.id);
    await expect(page).toHaveURL(/\/es\/panel\/\?org=acc_t_active$/);
    await expect(page.locator('[data-org-name]')).toHaveText('Active Inference Institute');
    await expect(select).toHaveValue(ACTIVE.id);
  });

  test('opens on the organization the address names, and says so for one that is not yours', async ({
    page,
  }) => {
    await signedIn(page, 'nomad');
    await page.goto(`/es/panel/?org=${TARUGO.id}`);
    await ready(page);
    await expect(page.locator('[data-org-name]')).toHaveText('La Tarugo');

    // Never another community's panel under the asked one's name.
    await page.goto('/es/panel/?org=acc_t_ffffffff');
    await expect(page.locator('[data-org-elsewhere]')).toContainText(
      'no está entre las que llevas',
    );
    await expect(page.locator('[data-org-elsewhere] a')).toHaveAttribute(
      'href',
      '/es/communities/?tuyas=1',
    );
    await expect(panel(page)).toHaveAttribute('data-state', 'elsewhere');
    await expect(page.locator('[data-org-name]')).toHaveCount(0);

    // An address that is no account id names nothing: the first stands in.
    await page.goto('/es/panel/?org=%3Cscript%3E');
    await ready(page);
    await expect(page.locator('[data-org-name]')).toHaveText('Numen Games');
  });

  test('every link of the rail keeps it, and following one lands on the same organization', async ({
    page,
  }) => {
    await signedIn(page, 'oracle');
    await page.goto(`/es/panel/?org=${ACTIVE.id}`);
    await ready(page);
    const paths: Record<string, string> = {
      summary: '/es/panel/',
      gente: '/es/panel/gente/',
      settings: '/es/panel/ajustes/',
      balance: '/es/panel/saldo/',
    };
    for (const [id, path] of Object.entries(paths)) {
      await expect(rail(page).locator(`a[data-metric="panel-nav-${id}"]`)).toHaveAttribute(
        'href',
        `${path}?org=${ACTIVE.id}`,
      );
    }
    // The house's rooms are the city's, not the community's: none of them in its menu.
    await expect(rail(page).locator('a[data-metric^="panel-room-"]')).toHaveCount(0);
    // The place's menu is the one a person sees: its lines keep the organization too.
    const menu = page.locator('[data-place-menu][data-kind="org"][data-managing]');
    await expect(menu.locator('a[data-metric="menu-org-summary"]')).toHaveAttribute(
      'href',
      `/es/panel/?org=${ACTIVE.id}`,
    );
    await menu.locator('a[data-metric="menu-org-members"]').click();
    await expect(page).toHaveURL(new RegExp(`/es/panel/gente/\\?org=${ACTIVE.id}$`));
    await ready(page);
    await expect(page.locator('[data-org-name]')).toHaveText('Active Inference Institute');
  });

  test('changing the organization on a screen keeps the screen and the rail', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signedIn(page, 'nomad');
    await page.goto('/es/panel/saldo/');
    await ready(page);
    await page.getByLabel('Panel de').selectOption(TARUGO.id);
    await expect(page).toHaveURL(/\/es\/panel\/saldo\/\?org=acc_t_tarugo$/);
    await expect(rail(page).locator('a[data-metric="panel-nav-gente"]')).toHaveAttribute(
      'href',
      `/es/panel/gente/?org=${TARUGO.id}`,
    );
    await expect(page.locator('[data-saldo-balance]')).toHaveText(/36,50\s€/);
    await page.goBack();
    await expect(page).toHaveURL(/\/es\/panel\/saldo\/$/);
    await expect(page.locator('[data-org-name]')).toHaveText('Numen Games');
  });

  test('the management menu lights «Resumen» and the strip lights the community while you are in the panel, and «Tú» on a phone', async ({
    page,
  }) => {
    await signedIn(page, 'nomad');
    await page.goto(`/es/panel/?org=${GAMES.id}`);
    await ready(page);
    const menu = page.locator('[data-place-menu][data-kind="org"][data-managing]');
    await expect(menu.locator('a.rail-item[aria-current]')).toHaveAttribute(
      'data-metric',
      'menu-org-summary',
    );
    // The community's square in the strip is the lit one.
    await expect(
      page.locator('[data-place-strip] [data-metric="strip-org"][aria-current]'),
    ).toHaveAttribute('data-rail-tip', 'Numen Games');
    await expect(page.locator('[data-metric="tab-you"]')).toHaveAttribute('aria-current', 'true');
    // The city is not the place you are in.
    await expect(page.locator('[data-metric="strip-city"]')).not.toHaveAttribute('aria-current');
  });
});

test.describe('Resumen', () => {
  test('has no card per piece and no «Tu lugar aquí»: the menu already says where everything is', async ({
    page,
  }) => {
    await signedIn(page, 'nomad');
    await page.goto(`/es/panel/?org=${ACTIVE.id}`);
    await ready(page);
    await expect(page.locator('[data-org-cards]')).toHaveCount(0);
    await expect(page.locator('[data-org-card]')).toHaveCount(0);
    await expect(page.locator('[data-org-you]')).toHaveCount(0);
    await expect(page.locator('[data-org-rooms]')).toHaveCount(0);
  });

  test('says «comunidad», not «organización», in the Spanish management strings', async ({
    page,
  }) => {
    await signedIn(page, 'nomad');
    await page.goto(`/es/panel/?org=${ACTIVE.id}`);
    await ready(page);
    await expect(rail(page)).toHaveAttribute('aria-label', 'Piezas de la comunidad');
    await expect(page.locator('main')).not.toContainText(/organizaci[óo]n/i);
  });
});

test.describe('the pieces of the rail', () => {
  test('eight lines, in the menu’s order, each a link keeping the organization', async ({
    page,
  }) => {
    await signedIn(page, 'nomad');
    await page.goto('/es/panel/');
    await ready(page);
    await expect(rail(page).locator('.etiqueta').first()).toHaveText('Piezas · 8');
    expect(
      await rail(page)
        .locator('[data-piece-list] > li')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-piece'))),
    ).toEqual(BUILT);
    await expect(rail(page).locator('[data-piece-list] a')).toHaveCount(8);
    // The people are one line («Miembros»); the roles are a tab of the settings; the rooms are the city's.
    await expect(rail(page).locator('a[data-metric="panel-nav-gente"]')).toHaveText('Miembros');
    await expect(rail(page).locator('a[data-metric="panel-nav-gatherings"]')).toHaveText(
      'Encuentros',
    );
    await expect(rail(page).locator('a[data-metric="panel-nav-venues"]')).toHaveText('Mundos');
    await expect(rail(page).locator('a[data-metric="panel-nav-agents"]')).toHaveText('Agentes');
    for (const gone of ['members', 'roles', 'memory', 'bazaar']) {
      await expect(rail(page).locator(`[data-piece="${gone}"]`)).toHaveCount(0);
    }
    await expect(rail(page).locator('a[aria-current="page"]')).toHaveCount(1);
    await expect(rail(page).locator('a[aria-current="page"]')).toHaveAttribute(
      'data-metric',
      'panel-nav-summary',
    );
  });

  test('«Miembros» is lit under its line and «Roles» under «Ajustes»', async ({ page }) => {
    await signedIn(page, 'nomad');
    for (const [path, lit] of [
      ['/es/panel/miembros/', 'panel-nav-gente'],
      ['/es/panel/roles/', 'panel-nav-settings'],
    ] as const) {
      await page.goto(`${path}?org=${ACTIVE.id}`);
      await ready(page);
      await expect(rail(page).locator('a[aria-current="page"]')).toHaveAttribute(
        'data-metric',
        lit,
      );
    }
  });

  test('nobody sees the house’s rooms in a community’s menu, the Oracle included', async ({
    page,
  }) => {
    for (const rank of ['citizen', 'oracle'] as const) {
      await signedIn(page, rank);
      await page.goto('/es/panel/');
      await ready(page);
      await expect(rail(page).locator('a[data-metric^="panel-room-"]')).toHaveCount(0);
      await expect(page.locator('[data-org-rooms]')).toHaveCount(0);
    }
  });

  test('every control the panel itself draws carries a data-metric', async ({ page }) => {
    await signedIn(page, 'oracle');
    await page.goto('/es/panel/');
    await ready(page);
    const bare = await page
      .locator(
        '[data-org-rail] a, [data-org-switch] select, [data-org-cards] a, [data-org-none] a, [data-org-signed-out] a',
      )
      .evaluateAll((all) =>
        all.filter((element) => !element.getAttribute('data-metric')).map((e) => e.outerHTML),
      );
    expect(bare).toEqual([]);
  });
});

test.describe('the screens that already exist, inside the panel', () => {
  test('Miembros hosts the people of the chosen organization, with no second picker', async ({
    page,
  }) => {
    const seen = await signedIn(page, 'nomad');
    await page.goto(`/es/panel/miembros/?org=${ACTIVE.id}`);
    await ready(page);
    await expect(page.locator('h1')).toHaveText('Miembros');
    await expect(page.locator('[data-people-members]')).toBeVisible();
    await expect(page.locator('[data-person]')).toHaveCount(2);
    // The panel's own selector is the only one: the island's is gone.
    await expect(page.locator('#panel-org')).toHaveCount(0);
    await expect(page.getByLabel('Panel de')).toHaveValue(ACTIVE.id);
    // Only the chosen organization was read, never the first one in the list.
    expect(new Set(seen.roles)).toEqual(new Set([ACTIVE.id]));
  });

  test('Roles hosts the roles of the chosen organization, from the top down', async ({ page }) => {
    const seen = await signedIn(page, 'nomad');
    await page.goto(`/es/panel/roles/?org=${ACTIVE.id}`);
    await ready(page);
    await expect(page.locator('h1')).toHaveText('Roles');
    await expect(page.locator('[data-roles-list] [data-role-name]')).toHaveText([
      'Administración',
      'Finanzas',
      '@todos',
    ]);
    await expect(page.getByLabel('Panel de')).toHaveValue(ACTIVE.id);
    expect(new Set(seen.roles)).toEqual(new Set([ACTIVE.id]));
  });

  test('entering as the house shows the strip the screen already draws', async ({ page }) => {
    await signedIn(page, 'oracle');
    for (const path of ['/es/panel/miembros/', '/es/panel/roles/']) {
      await page.goto(`${path}?org=${TARUGO.id}`);
      await ready(page);
      await expect(page.locator('[data-panel-house]')).toContainText('Entras como la casa');
    }
  });

  test('Saldo hosts the balance of the chosen organization, with no second picker', async ({
    page,
  }) => {
    const seen = await signedIn(page, 'nomad');
    await page.goto(`/es/panel/saldo/?org=${ACTIVE.id}`);
    await ready(page);
    await expect(page.locator('h1')).toHaveText('Saldo');
    await expect(page.locator('[data-saldo-balance]')).toHaveText(/64,20\s€/);
    await expect(page.locator('#saldo-cuenta')).toHaveCount(0);
    await expect(page.locator('[data-metric="saldo-new-team"]')).toHaveCount(0);
    await expect(page.getByLabel('Panel de')).toHaveValue(ACTIVE.id);
    expect(new Set(seen.statements)).toEqual(new Set([ACTIVE.id]));
  });

  // /saldo/ is the person's own account alone (redrawn 2026-12-02): the communities' balances
  // are in their panels, so it has no picker and no «Nueva organización».
  test('/saldo/ is your own account alone, and /saldo/miembros/ sends you to the panel’s Miembros', async ({
    page,
  }) => {
    await signedIn(page, 'nomad');
    // The server draws the figures for its own session only (panel-dinero.spec.ts); this one lives
    // in the browser's stub, so what is checked here is that no community shows.
    await page.goto('/es/saldo/');
    await expect(page.locator('h1')).toHaveText('Saldo');
    await expect(page.locator('#saldo-cuenta')).toHaveCount(0);
    await expect(page.locator('[data-metric="saldo-new-team"]')).toHaveCount(0);
    await expect(page.locator('[data-org-panel]')).toHaveCount(0);
    await page.goto('/es/saldo/miembros/');
    await expect(page).toHaveURL(/\/es\/panel\/miembros\/$/);
    await ready(page);
    await expect(page.locator('h1')).toHaveText('Miembros');
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of [
    '/es/panel/',
    '/es/panel/miembros/',
    '/es/panel/roles/',
    '/es/panel/saldo/',
  ]) {
    test(`${path} has no sideways scroll, and the rail scrolls inside itself`, async ({ page }) => {
      await signedIn(page, 'oracle');
      await page.goto(`${path}?org=${ACTIVE.id}`);
      await ready(page);
      await page.waitForLoadState('networkidle');
      const widths = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth,
        window: window.innerWidth,
      }));
      expect(widths.page, `${path} is ${widths.page}px wide`).toBeLessThanOrEqual(widths.window);
      // A phone upright has no rail: the community's tabs under the header are the strip, and
      // they scroll inside themselves, the page does not.
      const strip = await page.locator('[data-place-tabs]').evaluate((list) => ({
        scrolls: list.scrollWidth > list.clientWidth,
        inside: list.clientWidth,
      }));
      expect(strip.scrolls).toBe(true);
      expect(strip.inside).toBeLessThanOrEqual(390);
      // The switcher and the screen are in view, one under the other.
      await page.getByLabel('Panel de').scrollIntoViewIfNeeded();
      await expect(page.getByLabel('Panel de')).toBeVisible();
    });
  }
});

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`axe, ${colorScheme}`, () => {
    for (const path of [
      '/es/panel/',
      '/es/panel/miembros/',
      '/es/panel/roles/',
      '/es/panel/saldo/',
    ]) {
      test(`${path} with an Oracle and three organizations passes WCAG A/AA`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await signedIn(page, 'oracle');
        await page.goto(`${path}?org=${ACTIVE.id}`);
        await ready(page);
        // The panel's own list is not drawn (the place's menu is the one a person sees), and a
        // hidden list takes no part in the audit: it is still the page's, attached.
        await expect(rail(page)).toBeAttached();
        await expect(
          page.locator('[data-place-menu][data-kind="org"][data-managing]'),
        ).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() =>
          Promise.race([
            Promise.all(
              document
                .getAnimations()
                .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))
                .map((a) => a.finished.catch(() => undefined)),
            ),
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]),
        );
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .exclude('.binaria')
          .analyze();
        expect(
          results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
        ).toEqual([]);
      });
    }
  });
}

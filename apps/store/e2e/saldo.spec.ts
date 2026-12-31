/**
 * «Saldo» (v0.87.0) in a real browser against the built site. The e2e
 * server runs without auth secrets, so /api/saldo answers 401 there; the
 * till's answers are played by the browser (`page.route`), shaped as the
 * route sends them. What is under test is what the screen does with each.
 *
 * An organization's balance is its panel's «Saldo» (/panel/saldo/?org=…). Your own, at /saldo/,
 * is drawn by the server for a session: panel-dinero.spec.ts covers it, with the way back from Stripe.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { takeAnAddress } from './support/own-address';

const WALLET = '0x42e6000000000000000000000000000000ca26';
const OTHER = '0x' + 'cd'.repeat(20);

const PERSONAL = { id: 'acc_p', kind: 'personal', name: null, role: 'owner', balanceCents: 420 };
const TEAM = { id: 'acc_t', kind: 'team', name: 'Numen Games', role: 'admin', balanceCents: 1880 };

function today(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

/** What the till says an ordinary member may do: enter and top up, nothing else. */
const MEMBER_ACCESS = {
  as: 'member',
  permissions: ['enter-worlds', 'top-up', 'view-balance'],
  holders: {
    'manage-organization': ['Administration'],
    'invite-members': ['Administration', 'Finance'],
    'manage-roles': ['Administration'],
    'remove-members': ['Administration'],
    'top-up': ['Administration', '@everyone'],
  },
};
/** A person who holds nothing here, not even the top-up (the base role was narrowed). */
const NO_TOPUP_ACCESS = {
  ...MEMBER_ACCESS,
  permissions: ['enter-worlds'],
};

function statementOf(account: typeof PERSONAL | typeof TEAM, access: object | null = null) {
  const team = account.kind === 'team';
  return {
    statement: {
      account,
      balanceCents: account.balanceCents,
      lowBalance: account.balanceCents < 1000,
      lots: [],
      spend: [
        { bucket: today(2), cents: 60 },
        { bucket: today(1), cents: 60 },
      ],
      spendTotalCents: 120,
      lines: [
        {
          kind: 'world_day',
          at: `${today(1)}T00:30:00.000Z`,
          amountCents: -60,
          day: today(1),
          worldId: 'agora',
          size: '2g',
        },
        { kind: 'topup', at: `${today(20)}T10:00:00.000Z`, amountCents: 1000, vatCents: 210 },
      ],
      ...(team
        ? {
            members: [
              { wallet: WALLET, role: 'admin', addedAt: `${today(30)}T00:00:00.000Z` },
              { wallet: OTHER, role: 'member', addedAt: `${today(10)}T00:00:00.000Z` },
            ],
          }
        : {}),
    },
    you: WALLET,
    access: account.kind === 'team' ? access : null,
  };
}

async function signedIn(page: Page, access: object | null = null): Promise<void> {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, json: { address: WALLET, rank: 'nomad' } }),
  );
  await page.route('**/api/saldo/statement?*', (route: Route) => {
    const id = new URL(route.request().url()).searchParams.get('cuenta');
    return route.fulfill({ json: statementOf(id === TEAM.id ? TEAM : PERSONAL, access) });
  });
  await page.route('**/api/saldo', (route: Route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { accounts: [PERSONAL, TEAM] } });
    }
    return route.fulfill({ json: { result: { ok: true, members: [] } } });
  });
}

test.beforeEach(async ({ context }, testInfo) => {
  await takeAnAddress(context, testInfo.parallelIndex);
});

test('switching to an organization shows its balance and the way to its members, not a Team section', async ({
  page,
}) => {
  await signedIn(page);
  await page.goto('/es/panel/saldo/?org=acc_t');
  await expect(page.locator('[data-saldo-balance]')).toHaveText(/18,80\s€/);
  await expect(page.locator('[data-saldo-low]')).toHaveCount(0);
  await expect(page.locator('[data-saldo-team]')).toHaveCount(0);
  const link = page.locator('[data-saldo-members-link] a');
  await expect(link).toHaveText('Gente');
  await expect(link).toHaveAttribute('href', '/es/panel/gente/?org=acc_t');
});

/** A just-opened organization at 0 €: the till says it has nothing that costs. */
const FRESH = { id: 'acc_f', kind: 'team', name: 'Ateneo', role: 'owner', balanceCents: 0 };

async function withFresh(page: Page): Promise<void> {
  await signedIn(page, MEMBER_ACCESS);
  await page.route('**/api/saldo/statement?*', (route: Route) => {
    const id = new URL(route.request().url()).searchParams.get('cuenta');
    if (id !== FRESH.id) {
      return route.fulfill({ json: statementOf(PERSONAL, null) });
    }
    const empty = statementOf(TEAM, MEMBER_ACCESS);
    return route.fulfill({
      json: {
        ...empty,
        statement: {
          ...empty.statement,
          account: FRESH,
          balanceCents: 0,
          lowBalance: true,
          hasCosts: false,
          spend: [],
          spendTotalCents: 0,
          lines: [],
          pace: { sevenDaysCents: 0, monthCents: 0, monthWorlds: 0 },
        },
      },
    });
  });
  await page.route('**/api/saldo', (route: Route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { accounts: [PERSONAL, FRESH] } });
    }
    return route.fulfill({ json: { result: { ok: true, members: [] } } });
  });
}

test('an organization with nothing that costs shows no low-balance warning: the free line, and the top-up as a secondary act', async ({
  page,
}) => {
  await withFresh(page);
  await page.goto('/es/panel/saldo/?org=acc_f');
  await expect(page.locator('[data-saldo-balance]')).toHaveText(/0,00\s€/);
  await expect(page.locator('[data-saldo-low]')).toHaveCount(0);
  await expect(page.locator('[data-saldo-runway]')).toHaveCount(0);
  await expect(page.locator('[data-saldo-free]')).toHaveText(
    'Esta comunidad no gasta nada todavía. Pagarás solo cuando tenga un mundo encendido.',
  );
  await expect(page.locator('[data-saldo-topup]')).toHaveAttribute('data-saldo-topup', 'secondary');
  await expect(page.locator('[data-saldo-optional]')).toBeVisible();
  await expect(page.locator('[data-metric="saldo-pay"]')).toHaveClass(/btn-fantasma/);
  await expect(page.locator('[data-saldo-panel] .btn-primario')).toHaveCount(0);
});

test('a member who may top up sees the top-up, and the members of the organization are a link away', async ({
  page,
}) => {
  await signedIn(page, MEMBER_ACCESS);
  await page.goto('/es/panel/saldo/?org=acc_t');
  await expect(page.locator('[data-saldo-kpi="balance"] [data-metric="saldo-pay"]')).toBeVisible();
  await expect(page.locator('[data-metric="saldo-rename"]')).toHaveCount(0);
  await expect(page.locator('[data-metric="saldo-member-add"]')).toHaveCount(0);
  await expect(page.locator('[data-saldo-members-link]')).toBeVisible();
});

test('without the top-up permission the form is replaced by the sentence that says who has it', async ({
  page,
}) => {
  await signedIn(page, NO_TOPUP_ACCESS);
  await page.goto('/es/panel/saldo/?org=acc_t');
  await expect(page.locator('[data-saldo-no-topup]')).toContainText('«Recargar saldo»');
  await expect(page.locator('[data-metric="saldo-pay"]')).toHaveCount(0);
});

for (const colorScheme of ['dark', 'light'] as const) {
  test(`the signed-in panel, for an organization, passes axe (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await signedIn(page);
    await page.goto('/es/panel/saldo/?org=acc_t');
    await expect(page.locator('[data-saldo-members-link]')).toBeVisible();
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))
          .map((a) => a.finished),
      ),
    );
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
    ).toEqual([]);
  });
}

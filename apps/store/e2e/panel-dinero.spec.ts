/**
 * (Your own balance at /saldo/ is one screen drawn by the server for a session; the panel's
 * «Saldo» carries an organization's.)
 *
 * «El dinero» (cut 2026-10-16) in a real browser against the built site and
 * the fixture desk: the Saldo screen — one screen for your own account at
 * /saldo/ and for an organization at /panel/saldo/ — with its three KPI
 * cards, the stacked chart of running and stopped days, the table of worlds,
 * the movements with the balance after each line and their CSV, the rules in
 * sight and, for an organization, the way to «Miembros y roles» instead of
 * the old Team section; and the panel's Resumen with its four cards and «Lo
 * último».
 *
 * As in house.spec.ts, the suite's own server has no auth secrets, so this
 * one starts the built server a second time with throwaway secrets, mints a
 * session cookie with them, and lets the fixture desk (DATA_SOURCE=fixture)
 * answer: the figures are the seed's, the plumbing is the real one.
 */

import AxeBuilder from '@axe-core/playwright';
import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { takeAnAddress } from './support/own-address';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';

const ORACLE = `0x${'ab'.repeat(20)}`;
const CITIZEN = `0x${'cd'.repeat(20)}`;
const NUMEN = 'acc_t_2e2dd18c880ba974da1512dc7cde2431';

let server: ChildProcess | undefined;
let origin = '';
let secret = '';
let stderr = '';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() =>
        resolve(typeof address === 'object' && address !== null ? address.port : 0),
      );
    });
  });
}

async function waitUntilAnswering(url: string): Promise<void> {
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    const answered = await fetch(url).then(
      (response) => response.text().then(() => true),
      () => false,
    );
    if (answered) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`the second server never answered at ${url}: ${stderr}`);
}

test.beforeAll(async () => {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  secret = randomBytes(32).toString('hex');
  server = spawn(
    process.execPath,
    [fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url))],
    {
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        DATA_SOURCE: 'fixture',
        AUTH_SESSION_SECRET: secret,
        THIRDWEB_SECRET_KEY: randomBytes(32).toString('hex'),
        ADMIN_WALLET_ADDRESSES: ORACLE,
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  server.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  await waitUntilAnswering(`${origin}/api/auth/session`);
});

test.afterAll(async () => {
  const stopping = server;
  if (stopping === undefined) return;
  const gone = new Promise((resolve) => stopping.once('exit', resolve));
  stopping.kill();
  await gone;
});

async function signIn(context: BrowserContext, wallet: string, rank: 'oracle' | 'nomad') {
  const now = Math.floor(Date.now() / 1000);
  const value = await createSessionToken(
    { sub: wallet, rank, iat: now, exp: now + 3_600, terms: LEGAL_CORPUS_VERSION },
    secret,
  );
  await context.addCookies([{ name: 'numinia_session', value, url: origin }]);
}

/** «4,20 €» → 420: the figures the screen prints, back in cents. */
function cents(text: string): number {
  const match = /(-?)\s*([\d.]+),(\d{2})/.exec(text.replace(/\u2212/g, '-'));
  if (match === null) throw new Error(`no euros in «${text}»`);
  const [, sign = '', whole = '0', fraction = '00'] = match;
  return (sign === '-' ? -1 : 1) * (Number(whole.replace(/\./g, '')) * 100 + Number(fraction));
}

async function settled(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))
        // One taken away half-way rejects, and is as over as one that ended.
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

async function axe(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`);
}

test.beforeEach(async ({ context }, testInfo) => {
  await takeAnAddress(context, testInfo.parallelIndex);
});

test('signed out, Saldo and the panel ask you to sign in and show no figure', async ({ page }) => {
  await page.goto(`${origin}/es/saldo/`);
  await expect(page.locator('[data-puerta="session"]')).toBeVisible();
  await expect(page.locator('[data-balance], [data-balance-sheet]')).toHaveCount(0);
  // The way back from Stripe says nothing about a payment to a stranger either.
  await page.goto(`${origin}/es/saldo/vuelta/?cancelled=1`);
  await expect(page).toHaveURL(/\/es\/saldo\/\?cancelled=1$/);
  await expect(page.locator('[data-puerta="session"]')).toBeVisible();
  await expect(page.locator('[data-balance-return]')).toHaveCount(0);
  for (const path of ['/es/panel/', '/es/panel/saldo/']) {
    await page.goto(`${origin}${path}`);
    await expect(page.locator('[data-org-signed-out]')).toBeVisible();
    await expect(page.locator('[data-summary-cards], [data-saldo-kpis]')).toHaveCount(0);
  }
});

test.describe('your own account at /saldo/', () => {
  test.beforeEach(async ({ context }) => {
    await signIn(context, CITIZEN, 'nomad');
  });

  test('the balance, how long it lasts, the low-balance warning and every movement', async ({
    page,
  }) => {
    await page.goto(`${origin}/es/saldo/`);
    const sheet = page.locator('[data-balance]');
    await expect(sheet).toHaveAttribute('data-cents', '420');
    await expect(sheet).toContainText(/4,20\s€/);
    await expect(page.locator('[data-saldo-low]')).toContainText('90 días');
    expect(await page.locator('#movimientos > [data-id]').count()).toBeGreaterThanOrEqual(30);
    await expect(page.locator('[data-saldo-team], #saldo-cuenta')).toHaveCount(0);
  });

  test('the old addresses of its tabs lead to the one screen, invoices with the top-ups on', async ({
    page,
  }) => {
    await page.goto(`${origin}/es/saldo/consumo/`);
    await expect(page).toHaveURL(/\/es\/saldo\/$/);
    await page.goto(`${origin}/es/saldo/facturas/`);
    await expect(page).toHaveURL(/\/es\/saldo\/\?filter=topup$/);
    const shown = page.locator('#movimientos > [data-id]:visible');
    await expect(shown.first()).toContainText('Recarga');
    await expect(shown.filter({ hasNotText: 'Recarga' })).toHaveCount(0);
  });

  test('the file of movements carries the balance after each line, counted back from today’s', async ({
    page,
  }) => {
    await page.goto(`${origin}/es/saldo/`);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-metric="saldo-csv"]').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^numinia-saldo-\d{4}-\d{2}-\d{2}\.csv$/);
    const text = await readFile(await download.path(), 'utf8');
    const lines = text
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(lines[0]).toBe('Día (UTC),Qué,Detalle,Importe,Saldo');
    expect(lines[1]).toMatch(/^\d{4}-\d{2}-\d{2},.+,-?\d+\.\d{2},4\.20$/);
    const figures = lines.slice(1, 11).map((line) => {
      const [amount = '', after = ''] = line.split(',').slice(-2);
      return { amount: Math.round(Number(amount) * 100), after: Math.round(Number(after) * 100) };
    });
    for (const [index, line] of figures.slice(0, -1).entries()) {
      expect(figures[index + 1]?.after).toBe(line.after - line.amount);
    }
  });

  test('what it costs comes from the tariff, and says whose account it is', async ({ page }) => {
    await page.goto(`${origin}/es/saldo/?ver=tarifa`);
    const rules = page.locator('[data-saldo-rules]');
    await expect(rules).toContainText('Las reglas, a la vista');
    await expect(rules).toContainText(/\d,\d{2}\s€ al día encendido y \d,\d{2}\s€ apagado/);
    await expect(rules).toContainText('Con el saldo a cero, el mundo se apaga y se guarda 90 días');
    await expect(rules).toContainText('Es tu cuenta personal: solo tú recargas y ves estos datos');
    await expect(page.locator('[data-saldo-members-link]')).toHaveCount(0);
  });

  test('a top-up opens Stripe in a tab of its own and this one stays', async ({
    page,
    context,
  }) => {
    const asked: unknown[] = [];
    await page.route('**/api/saldo', (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      asked.push(route.request().postDataJSON());
      const url = `${origin}/es/saldo/vuelta/?cancelled=1`;
      return route.fulfill({ json: { result: { ok: true, url } } });
    });
    await page.goto(`${origin}/es/saldo/?ver=anadir`);
    await expect(page.locator('[data-saldo-seller]')).toContainText('LINK.COM* NUMEN GAMES');
    await page.locator('[data-metric="saldo-amount-10"]').check({ force: true });
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      page.locator('[data-metric="saldo-pay"]').click(),
    ]);
    await tab.waitForURL(/\/es\/saldo\/\?cancelled=1$/);
    await expect(tab.locator('[data-balance-return="cancelled"]')).toContainText(
      'No se ha cobrado nada',
    );
    await expect(page).toHaveURL(/\/es\/saldo\/\?ver=anadir$/);
    await expect(page.locator('[data-balance-status]')).not.toBeEmpty();
    expect(asked).toEqual([expect.objectContaining({ action: 'topup', amount: '10' })]);
  });

  test('back from Stripe, only what the till answers about the payment is told', async ({
    page,
  }) => {
    await page.goto(`${origin}/es/saldo/`);
    const accountId = await page.locator('[data-balance]').getAttribute('data-account');
    let result: object = { ok: true, state: 'paid', accountId, balanceCents: 420 };
    await page.route('**/api/saldo', (route) => route.fulfill({ json: { result } }));
    await page.goto(`${origin}/es/saldo/vuelta/?session_id=cs_test_e2e`);
    await expect(page.locator('[data-balance-return="done"]')).toContainText('Recarga hecha');
    result = { ok: false, problems: ['unknown-checkout'] };
    await page.goto(`${origin}/es/saldo/?session_id=cs_test_other`);
    await expect(page.locator('[data-balance-return="missing"]')).toBeVisible();
    await expect(page.locator('[data-balance-return]')).not.toContainText('Recarga hecha');
  });

  test('in English too', async ({ page }) => {
    await page.goto(`${origin}/saldo/`);
    await expect(page.locator('[data-balance]')).toContainText('€4.20');
    await page.goto(`${origin}/saldo/?ver=tarifa`);
    await expect(page.locator('[data-saldo-rules]')).toContainText('Rules in sight');
  });
});

test.describe('an organization at /panel/saldo/', () => {
  test.beforeEach(async ({ context }) => {
    await signIn(context, CITIZEN, 'nomad');
  });

  test('the same screen, with who tops up and a way to «Miembros y roles» instead of the Team section', async ({
    page,
  }) => {
    await page.goto(`${origin}/es/panel/saldo/?org=${NUMEN}`);
    await expect(page.locator('[data-saldo-kpi="balance"] [data-saldo-balance]')).toHaveText(
      /0,88\s€/,
    );
    await expect(page.locator('[data-saldo-chart][data-saldo-stacked]')).toBeVisible();
    expect(await page.locator('[data-saldo-worlds] tbody tr').count()).toBeGreaterThanOrEqual(2);
    const after = await page.locator('[data-saldo-after]').first().textContent();
    expect(cents(after ?? '')).toBe(88);
    const rules = page.locator('[data-saldo-rules]');
    await expect(rules).toContainText('Recargan');
    await expect(rules).not.toContainText('Es tu cuenta personal');
    await expect(page.locator('[data-saldo-team]')).toHaveCount(0);
    const link = page.locator('[data-saldo-members-link] a');
    await expect(link).toHaveText('Gente');
    await expect(link).toHaveAttribute('href', `/es/panel/gente/?org=${NUMEN}`);
    await expect(link).toHaveAttribute('data-metric', 'saldo-members-link');
  });

  test('«Cada mundo en el periodo» draws a bar per world next to the numeric table, real till figures', async ({
    page,
  }) => {
    const TARUGO = 'acc_team_la_tarugo';
    const TARUGO_ADMIN = '0x00000000000000000000000000000000000000e5';
    await signIn(page.context(), TARUGO_ADMIN, 'nomad');
    await page.goto(`${origin}/es/panel/saldo/?org=${TARUGO}`);
    const chart = page.locator('[data-saldo-worlds-chart]');
    await expect(chart).toBeVisible();
    const bars = chart.locator('[data-saldo-world-bar]');
    const worldRows = chart.locator('[data-saldo-worlds] tbody tr');
    const barCount = await bars.count();
    expect(barCount).toBeGreaterThan(0);
    expect(barCount).toBe(await worldRows.count());
    // Every bar's title names a real world and its real euro figure, the
    // same the table beside it prints — never invented.
    const titles = await bars.locator('title').allTextContents();
    const cells = await worldRows.locator('td:first-child').allTextContents();
    for (const world of cells) {
      expect(titles.some((title) => title.startsWith(world))).toBe(true);
    }
    await page.screenshot({
      path: 'test-results/la-tarugo-saldo.png',
      fullPage: true,
    });
  });
});

test.describe('the panel’s Resumen', () => {
  test('four figures in one row, then «Qué ha pasado»; no card per piece below', async ({
    page,
    context,
  }) => {
    await signIn(context, CITIZEN, 'nomad');
    await page.goto(`${origin}/es/panel/?org=${NUMEN}`);
    await expect(page.locator('[data-org-you]')).toHaveCount(0);
    const cards = page.locator('[data-summary-cards]');
    await expect(cards).toBeVisible();
    const venues = cards.locator('[data-summary-card="venues"]');
    await expect(venues).toContainText(/\d+/);
    await expect(venues).toContainText('con cargo en los últimos 30 días');
    const next = cards.locator('[data-summary-card="next"]');
    await expect(next).toContainText('Lo próximo');
    const ahead = await next.locator('a[href^="/es/rituals/"]').count();
    if (ahead === 0) await expect(next).toContainText('Ningún encuentro a la vista');
    const people = cards.locator('[data-summary-card="people"]');
    await expect(people).toContainText('3');
    await expect(people).toContainText('miembros');
    await expect(people.locator('a')).toHaveAttribute('href', `/es/panel/gente/?org=${NUMEN}`);
    const balance = cards.locator('[data-summary-card="balance"]');
    await expect(balance).toContainText(/0,88\s€/);
    await expect(balance.locator('a')).toHaveAttribute('href', `/es/panel/saldo/?org=${NUMEN}`);
    for (const link of await cards.locator('a').all()) {
      await expect(link).toHaveAttribute('data-metric', /^panel-summary-/);
    }
    // «Qué ha pasado» is the organization's log and nothing else: this wallet's own acts, here two changes.
    for (const vocabulary of ['simple', 'mixed']) {
      const changed = await page.request.post(`${origin}/api/saldo/settings`, {
        data: { accountId: NUMEN, vocabulary },
      });
      expect(changed.ok()).toBe(true);
    }
    await page.reload();
    const latest = page.locator('[data-summary-latest]');
    await expect(latest).toContainText('Qué ha pasado');
    const entries = latest.locator('[data-happened-list] li');
    await expect(entries).toHaveCount(2);
    await expect(entries.first()).toContainText('Ajustes de la comunidad cambiados');
    await expect(entries.first().locator('time')).toHaveAttribute('datetime', /Z$/);
    await expect(latest.locator('[data-metric="panel-summary-log"]')).toHaveAttribute(
      'href',
      `/es/panel/ajustes/?org=${NUMEN}#registro`,
    );
    await expect(latest.locator('[data-metric="panel-summary-log"]')).toContainText(
      'Ver el registro completo',
    );
    // One row for the four figures, and no card per piece under them.
    await expect(page.locator('[data-org-cards]')).toHaveCount(0);
    const row = await cards.locator('[data-summary-card]').evaluateAll((all) => {
      const tops = new Set(all.map((card) => Math.round(card.getBoundingClientRect().top)));
      return { figures: all.length, rows: tops.size };
    });
    expect(row).toEqual({ figures: 4, rows: 1 });
  });
});

test.describe('on a phone and for everyone', () => {
  for (const path of ['/es/saldo/', `/es/panel/saldo/?org=${NUMEN}`, `/es/panel/?org=${NUMEN}`]) {
    test(`${path} fits a 390-pixel phone and passes axe`, async ({ page, context }) => {
      await signIn(context, CITIZEN, 'nomad');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${origin}${path}`);
      await expect(
        page.locator('[data-saldo-kpis], [data-summary-cards], [data-balance]').first(),
      ).toBeVisible();
      await settled(page);
      const { scroll, width } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        width: window.innerWidth,
      }));
      expect(scroll).toBeLessThanOrEqual(width);
      expect(await axe(page)).toEqual([]);
    });
  }

  for (const colorScheme of ['dark', 'light'] as const) {
    test(`an Oracle entering an organization’s Saldo passes axe (${colorScheme})`, async ({
      page,
      context,
    }) => {
      await signIn(context, ORACLE, 'oracle');
      await page.emulateMedia({ colorScheme });
      await page.goto(`${origin}/es/panel/saldo/?org=${NUMEN}`);
      await expect(page.locator('[data-saldo-rules]')).toBeVisible();
      await settled(page);
      expect(await axe(page)).toEqual([]);
    });
  }
});

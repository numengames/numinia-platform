/**
 * The servers room (/lap/admin/servers/) in a real browser against the built
 * site: the Oracle reads the fleet as a server first and its worlds inside
 * it (a grid, a list and charts), anyone else gets the refusal and no
 * server, and the room only reads — no button in it acts on a machine. Like
 * e2e/mundos.spec.ts it starts the built server a second time on a free port
 * with throwaway secrets and mints the cookies with the same secret; the
 * fixture fleet is the data.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';

const HOUSE = `0x${'99'.repeat(20)}`;
const CITIZEN = `0x${'cd'.repeat(20)}`;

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
        // The Oracles' allowlist: only the house's wallet.
        ADMIN_WALLET_ADDRESSES: HOUSE,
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

async function signIn(context: BrowserContext, wallet: string, rank: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const value = await createSessionToken(
    { sub: wallet, rank, iat: now, exp: now + 3_600, terms: LEGAL_CORPUS_VERSION } as never,
    secret,
  );
  await context.addCookies([{ name: 'numinia_session', value, url: origin }]);
}

const room = (prefix = '/es') => `${origin}${prefix}/lap/admin/servers/`;
// The platform's one card (scripts/card-dom.ts): an article whose name is its link.
const cards = (page: Page) => page.locator('#servers > article.tarjeta');
const serverCard = (page: Page, id: string) =>
  cards(page).filter({ has: page.locator('h3', { hasText: id }) });

test.describe('who may read it', () => {
  test('signed out: the refusal alone, no search, no server', async ({ page }) => {
    await page.goto(room());
    const refusal = page.locator('[data-servers-room] [data-servers-note]');
    await expect(refusal).toContainText('Zona de Oráculos');
    await expect(page.locator('[data-servers-room]')).toHaveAttribute('data-state', 'forbidden');
    await expect(page.locator('#q')).toBeHidden();
    await expect(page.locator('#servers')).toBeHidden();
    await expect(page.locator('[data-servers-room]')).not.toContainText('open-1');
    expect((await page.request.get(`${origin}/api/admin/worlds`)).status()).toBe(403);
  });

  test('a citizen who is not an Oracle gets the same refusal', async ({ page, context }) => {
    await signIn(context, CITIZEN, 'citizen');
    await page.goto(room());
    await expect(page.locator('[data-servers-room] [data-servers-note]')).toContainText(
      'Zona de Oráculos',
    );
    await expect(cards(page)).toHaveCount(0);
    await expect(page.locator('[data-metric$="-house-servers"]:visible')).toHaveCount(0);
  });
});

test.describe('the Oracle reads the fleet, a server first', () => {
  test('the door is in the menu, and the servers are drawn with their worlds inside', async ({
    page,
    context,
  }) => {
    await signIn(context, HOUSE, 'oracle');
    await page.goto(room());
    await expect(page.locator('[data-servers-room]')).toHaveAttribute('data-state', 'ready');
    // The platform's rooms hang in the one place menu beside the strip (b3905983, d421a72a).
    const door = page.locator('[data-place-menu] [data-metric$="-house-servers"]');
    await expect(door).toBeVisible();
    await expect(door).toHaveAttribute('href', '/es/lap/admin/servers/');
    await expect(door).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('h1')).toHaveText('Servidores');

    const names = await cards(page).locator('h3').allTextContents();
    // The room puts the servers in order by name, as every list of the city does (046cf7ed).
    expect(names.slice(0, 4)).toEqual(['bronte-xs-ca-003', 'legacy-1', 'open-1', 'open-2']);
    const first = serverCard(page, 'open-1');
    await expect(first).toContainText('Encendidos');
    // The disk this machine's door measures is drawn as a bar; the one that does not say still
    // has its line, which reads «Falta el dato» and has no bar (servers-room.ts, local line).
    await expect(first.locator('.srv-medida[data-core]')).toHaveCount(2);
    const unsaid = serverCard(page, 'open-2').locator('.srv-medida[data-core]');
    await expect(unsaid).toHaveCount(2);
    await expect(unsaid.filter({ hasText: 'Falta el dato' })).toHaveCount(1);
    await expect(unsaid.locator('.srv-barra')).toHaveCount(1);
    // The machine whose door does not answer says so, and no figure of who is inside.
    const closed = serverCard(page, 'open-3');
    await expect(closed).toContainText('No responde');
    await expect(closed).not.toContainText('Dentro ahora');
    expect(await page.locator('#servers .srv-medida-v').allTextContents()).not.toContain('NaN');
  });

  test('search narrows the servers by a server or by a world inside it', async ({
    page,
    context,
  }) => {
    await signIn(context, HOUSE, 'oracle');
    await page.goto(room());
    await expect(cards(page).first()).toBeVisible();
    await page.locator('#q').fill('bronte');
    await expect(cards(page).locator('visible=true')).toHaveCount(1);
    await page.locator('#q').fill('atrium');
    await expect(cards(page).locator('visible=true')).toHaveCount(1);
    await expect(cards(page).locator('visible=true').locator('h3')).toHaveText('bronte-xs-ca-003');
    await page.locator('#q').fill('nothing-like-this');
    await expect(page.locator('[data-servers-none]')).toBeVisible();
  });

  test('grid, list and charts draw the same servers', async ({ page, context }) => {
    await signIn(context, HOUSE, 'oracle');
    await page.goto(room());
    await expect(cards(page).first()).toBeVisible();
    const count = await cards(page).count();
    const views = page.locator('[data-list-toolbar] [data-layout]');
    await expect(views).toHaveCount(3);
    for (const view of ['list', 'chart', 'grid']) {
      await page.locator(`[data-list-toolbar] [data-layout="${view}"]`).click();
      await expect(page.locator('#servers')).toHaveAttribute('data-view', view);
      await expect(page.locator(`[data-list-toolbar] [data-layout="${view}"]`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(cards(page)).toHaveCount(count);
    }
    await page.locator('[data-list-toolbar] [data-layout="chart"]').click();
    await expect(page.locator('.srv-carga')).toBeVisible();
    // The charts view draws every measure as a bar or a figure, and its squares for each world.
    await expect(cards(page).first().locator('.srv-medida')).toHaveCount(6);
    await expect(cards(page).first().locator('.srv-mapa > span').first()).toBeVisible();
  });

  test('opening a server shows its worlds, and nothing in the room acts on a machine', async ({
    page,
    context,
  }) => {
    await signIn(context, HOUSE, 'oracle');
    await page.goto(room());
    await serverCard(page, 'open-1').locator('a.srv-abre').click();
    await expect(page.locator('h1')).toHaveText('open-1');
    await expect(page.locator('[data-servers-one]')).toBeVisible();
    await expect(
      page.locator('[data-servers-one] a[data-metric="servers-manage"]'),
    ).toHaveAttribute('href', '/es/lap/admin/worlds/');
    const worlds = page.locator('#servers > article.tarjeta');
    expect(await worlds.count()).toBeGreaterThan(0);
    await expect(worlds.first().locator('.srv-estado')).toHaveText(
      /Encendido|Apagado|En curso|No responde|Sin comprobar/,
    );
    // The charts belong to servers: inside one, the switch offers grid and list only.
    await expect(page.locator('[data-list-toolbar] [data-layout="chart"]')).toBeHidden();
    // Read only: no button but the bar's own (the order and the two views), and no form.
    await expect(page.locator('[data-servers-room] button:visible')).toHaveCount(3);
    await expect(
      page.locator('[data-servers-room] [data-list-toolbar] button:visible'),
    ).toHaveCount(3);
    // The one form is the list bar's search box (a GET with no action on a machine).
    await expect(page.locator('[data-servers-room] form:not([role="search"])')).toHaveCount(0);
    // Every interactive element carries its metric.
    const bare = await page
      .locator('[data-servers-room] :is(a, button, input)')
      .evaluateAll((all) => all.filter((node) => !node.getAttribute('data-metric')).length);
    expect(bare).toBe(0);
  });

  test('the room speaks Spanish and English; the other locales read it in English', async ({
    page,
    context,
  }) => {
    // The platform's rooms are the house's: SERVERS_UI gives ja, ko and pt-br the English words.
    await signIn(context, HOUSE, 'oracle');
    for (const [prefix, title] of [
      ['/es', 'Servidores'],
      ['', 'Servers'],
      ['/ja', 'Servers'],
      ['/ko', 'Servers'],
      ['/pt-br', 'Servers'],
    ] as const) {
      await page.goto(room(prefix));
      await expect(page.locator('h1')).toHaveText(title);
      await expect(page.locator('[data-servers-room]')).toHaveAttribute('data-state', 'ready');
      await expect(cards(page).first()).toBeVisible();
    }
  });
});

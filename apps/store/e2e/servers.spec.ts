/**
 * The servers room (/lap/admin/servers/) in a real browser against the built
 * site: the Oracle reads the fleet as cards, a table or charts, and one server
 * with its worlds on a sheet; anyone else gets the door, drawn by the server,
 * and no name of a machine. The room only reads. Like e2e/mundos.spec.ts it
 * starts the built server a second time on a free port with throwaway secrets;
 * the fixture fleet is the data.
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
const servers = (page: Page) => page.locator('#servers > [data-id]');

test.describe('who may read it', () => {
  test('signed out: the door alone, and no server in the page', async ({ page }) => {
    const answer = await page.goto(room());
    expect(answer?.headers()['cache-control']).toContain('no-store');
    await expect(page.locator('[data-puerta="session"]')).toBeVisible();
    await expect(page.locator('#servers')).toHaveCount(0);
    expect(await page.content()).not.toContain('bronte-xs-ca-003');
    expect((await page.request.get(`${origin}/api/admin/worlds`)).status()).toBe(403);
  });

  test('a citizen, and the sheet asked by its address, get the same door', async ({
    page,
    context,
  }) => {
    await signIn(context, CITIZEN, 'citizen');
    for (const path of [room(), `${room()}?s=bronte-xs-ca-003`]) {
      await page.goto(path);
      await expect(page.locator('[data-puerta="permission"]')).toBeVisible();
      await expect(page.locator('#servers, .srv-parte')).toHaveCount(0);
      expect(await page.content()).not.toContain('vps.ovh');
    }
  });
});

test.describe('the Oracle reads the fleet', () => {
  test.beforeEach(async ({ context }) => signIn(context, HOUSE, 'oracle'));

  test('every server is there, and the search finds one by a world inside it', async ({ page }) => {
    await page.goto(room());
    await expect(page.locator('h1')).toHaveText('Servidores');
    for (const id of ['bronte-xs-ca-003', 'open-1', 'open-2', 'open-3'])
      await expect(page.locator(`#servers > [data-id="${id}"]`)).toBeVisible();
    await page.locator('#q').fill('atrium');
    await expect(servers(page).locator('visible=true').first()).toBeVisible();
    await expect(page.locator('#servers > [data-id="bronte-xs-ca-003"]')).toBeVisible();
    await expect(page.locator('#servers > [data-id="open-1"]')).toBeHidden();
  });

  test('cards, table and charts draw the same servers', async ({ page }) => {
    await page.goto(room());
    const count = await servers(page).count();
    const view = (name: string) =>
      page.locator(`[data-list-toolbar] [data-layout="${name}"]`).click();
    await view('chart');
    await expect(page.locator('.srv-graficas')).toBeVisible();
    await expect(page.locator('.srv-graficas > section')).toHaveCount(count);
    await view('list');
    await expect(page.locator('.srv-graficas')).toBeHidden();
    await expect(servers(page)).toHaveCount(count);
  });

  test('a server has its own sheet, which acts on nothing; an unknown one is a 404', async ({
    page,
  }) => {
    await page.goto(`${room()}?s=open-1`);
    await expect(page.locator('h1')).toHaveText('open-1');
    await expect(page.locator('#server-worlds > [data-id]').first()).toBeVisible();
    await expect(page.locator('a[data-metric="servers-manage"]')).toHaveAttribute(
      'href',
      '/es/lap/admin/worlds/',
    );
    expect((await page.goto(`${room()}?s=nothing-like-this`))?.status()).toBe(404);
  });

  test('the five languages open', async ({ page }) => {
    for (const [prefix, title] of [
      ['/es', 'Servidores'],
      ['', 'Servers'],
      ['/ja', 'サーバー'],
      ['/ko', '서버'],
      ['/pt-br', 'Servidores'],
    ] as const) {
      await page.goto(room(prefix));
      await expect(page.locator('h1')).toHaveText(title);
    }
  });
});

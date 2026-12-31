/**
 * The administration's other rooms against the built site: who the server lets into
 * prices, settings and creating a world, and that the local register editor does not
 * exist in a build. Set up as e2e/servers.spec.ts is.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext } from '@playwright/test';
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

test('prices: the door signed out, no change for a citizen, the change for the Oracle', async ({
  page,
  context,
}) => {
  const prices = `${origin}/es/lap/admin/prices/`;
  await page.goto(prices);
  await expect(page.locator('[data-puerta="session"]')).toBeVisible();
  expect((await page.request.get(`${origin}/api/admin/prices`)).status()).toBe(403);

  await signIn(context, CITIZEN, 'citizen');
  await page.goto(`${prices}?ver=cambio`);
  await expect(page.locator('a[href*="ver=cambio"]')).toHaveCount(0);
  await expect(page.locator('[data-payments-lag]')).toHaveCount(0);
  expect(await page.content()).not.toContain('VPS-');
  expect((await page.request.get(`${origin}/api/admin/prices`)).status()).toBe(403);

  await context.clearCookies();
  await signIn(context, HOUSE, 'oracle');
  await page.goto(prices);
  await expect(page.locator('#precios > [data-id]').first()).toBeAttached();
  await expect(page.locator('a[href*="ver=cambio"]').first()).toBeVisible();
  expect(await page.content()).not.toContain('VPS-');
});

test('settings of the platform: only the Oracle reads them', async ({ page, context }) => {
  const settings = `${origin}/es/lap/admin/settings/`;
  await signIn(context, CITIZEN, 'citizen');
  await page.goto(settings);
  await expect(page.locator('[data-puerta]')).toBeVisible();
  await context.clearCookies();
  await signIn(context, HOUSE, 'oracle');
  await page.goto(settings);
  await expect(page.locator('[data-puerta]')).toHaveCount(0);
  await expect(page.locator('h1')).toBeVisible();
});

test('creating a world has its own page, and only the Oracle gets the form', async ({
  page,
  context,
}) => {
  const create = `${origin}/es/crear/mundo/`;
  await page.goto(create);
  await expect(page.locator('[data-create-world="out"]')).toBeVisible();
  await expect(page.locator('[data-metric="create-world-sign-in"]')).toHaveAttribute(
    'href',
    /vuelta=%2Fes%2Fcrear%2Fmundo%2F/,
  );
  await signIn(context, CITIZEN, 'citizen');
  await page.goto(create);
  await expect(page.locator('[data-create-world="soon"]')).toBeVisible();
  await expect(page.locator('[data-create-world="form"]')).toHaveCount(0);
  await context.clearCookies();
  await signIn(context, HOUSE, 'oracle');
  await page.goto(`${create}?comunidad=numen-games`);
  await expect(page.locator('[data-create-world="form"]')).toBeVisible();
  await expect(page.locator('select[name="owner"]')).toHaveValue('c:numen-games');
  await expect(page.locator('[data-metric="create-world-manage"]')).toHaveAttribute(
    'href',
    '/es/lap/admin/worlds/',
  );
});

test('the register editor of the local site does not exist in a build', async ({ context }) => {
  await signIn(context, HOUSE, 'oracle');
  const url = `${origin}/api/admin/community-file`;
  expect((await context.request.get(url)).status()).toBe(404);
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    const answer = await context.request.fetch(url, {
      method,
      headers: { origin },
      data: { id: 'numen-games', confirm: 'numen-games', published: false },
    });
    expect(answer.status()).toBe(404);
  }
});

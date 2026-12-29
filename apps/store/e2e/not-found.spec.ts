/**
 * An address that leads nowhere shows the site's own «not found» page — its
 * header and footer, a short line, three doors — with the status 404, and it
 * fits a phone's width. Runs against the built Node server started on a free
 * port (never 4321); how each address gets the page of its language is in
 * src/lib/not-found-delivery.ts, and here each language's own page is opened
 * to measure it. Set NOT_FOUND_SHOTS to a folder to keep the 1440 and 390 px
 * captures.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

let server: ChildProcess | undefined;
let origin = '';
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

test.beforeAll(async () => {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url))],
    {
      env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_SOURCE: 'fixture' },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  server.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  const until = Date.now() + 30_000;
  for (;;) {
    const up = await fetch(`${origin}/api/auth/session`).then(
      (response) => response.text().then(() => true),
      () => false,
    );
    if (up) return;
    if (Date.now() > until) throw new Error(`the server never answered: ${stderr}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
});

test.afterAll(async () => {
  const stopping = server;
  if (stopping === undefined) return;
  const gone = new Promise((resolve) => stopping.once('exit', resolve));
  stopping.kill();
  await gone;
});

const LANGUAGES = [
  { lang: 'en', prefix: '', heading: 'This page is not here' },
  { lang: 'es', prefix: '/es', heading: 'Esta página no está aquí' },
  { lang: 'pt-br', prefix: '/pt-br', heading: 'Esta página não está aqui' },
  { lang: 'ja', prefix: '/ja', heading: 'このページはここにありません' },
  { lang: 'ko', prefix: '/ko', heading: '이 페이지는 여기에 없습니다' },
] as const;

async function overflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

const MISSING = [
  '/communities/no-such-community/no-such-room/',
  '/es/no-such-page/',
  '/pt-br/no-such-page/',
  '/ja/no-such-page/',
  '/ko/no-such-page/',
  '/no-such-page/',
];

for (const missing of MISSING) {
  test(`${missing} answers 404 with the site's own page`, async ({ page }) => {
    const response = await page.goto(`${origin}${missing}`);
    expect(response?.status()).toBe(404);
    await expect(page.locator('[data-not-found]')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('footer').first()).toBeAttached();
    await expect(page.locator('body')).not.toContainText('Path:');
    await expect(page.locator('body')).not.toContainText(missing);
    await expect(page.locator('.not-found-doors a')).toHaveCount(3);
  });

  test(`${missing} fits 390 px without a horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}${missing}`);
    await expect(page.locator('[data-not-found]')).toHaveCount(1);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}

// Node reads one root page for English, so its object page is opened at its built address
// (the edge serves it for any missing object); the other languages answer per request.
for (const [address, status, heading, back] of [
  ['/archive/404/', 200, 'This object is not available.', '/bazaar/'],
  ['/es/archive/no-such-object/', 404, null, '/es/bazaar/'],
] as const) {
  test(`${address}: a missing object leads back to the Bazaar`, async ({ page }) => {
    const response = await page.goto(`${origin}${address}`);
    expect(response?.status()).toBe(status);
    if (heading !== null) await expect(page.locator('h1')).toHaveText(heading);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('[data-metric="not-found-bazaar"]')).toHaveAttribute('href', back);
  });
}

for (const { lang, prefix, heading } of LANGUAGES) {
  test.describe(`${lang}: the built page`, () => {
    // English has no built address of its own to open: any missing one is its page.
    const address = () => (lang === 'en' ? `${origin}/no-such-page/` : `${origin}${prefix}/404/`);

    test('speaks its language and opens the three doors', async ({ page }) => {
      await page.goto(address());
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveText(heading);
      await expect(page.locator('[data-not-found]')).toHaveAttribute('data-not-found', lang);
      const doors = page.locator('.not-found-doors a');
      await expect(doors).toHaveCount(3);
      for (const [index, [metric, path]] of [
        ['not-found-home', '/'],
        ['not-found-communities', '/communities/'],
        ['not-found-encounters', '/calendar/'],
      ].entries()) {
        await expect(doors.nth(index)).toHaveAttribute('data-metric', metric!);
        await expect(doors.nth(index)).toHaveAttribute('href', `${prefix}${path}`);
      }
    });

    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      test(`${width} px: no horizontal scroll`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(address());
        await expect(page.locator('h1')).toHaveText(heading);
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        const shots = process.env['NOT_FOUND_SHOTS'];
        if (shots) await page.screenshot({ path: `${shots}/${lang}-${width}.png`, fullPage: true });
      });
    }
  });
}

test('negative: a page that exists is not the «not found» page', async ({ page }) => {
  const response = await page.goto(`${origin}/es/communities/`);
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-not-found]')).toHaveCount(0);
});

test('a world that does not exist answers 404 with the same page', async ({ page }) => {
  const response = await page.goto(`${origin}/es/mundos/no-such-world/`);
  expect(response?.status()).toBe(404);
  await expect(page.locator('[data-not-found]')).toHaveCount(1);
});

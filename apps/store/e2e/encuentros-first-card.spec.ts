/**
 * Encuentros on a phone (2026-12-12): the first card shows without a long scroll.
 * Select the cards under the shared section head; keep the first one above
 * the fold, search, filters and views usable and the sphere at its design size.
 * Test data only: a throwaway server on a free port.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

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
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  server.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  const until = Date.now() + 30_000;
  for (;;) {
    const answered = await fetch(`${origin}/api/auth/session`).then(
      (response) => response.text().then(() => true),
      () => false,
    );
    if (answered) break;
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

test.describe('Encuentros, the first card', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the first card starts high, the controls stay and are touchable, nothing overflows', async ({
    page,
  }) => {
    await page.goto(`${origin}/es/calendar/`);
    await page.waitForSelector('html[data-js="on"]');
    await page.locator('[data-layout="grid"]').click();
    // The real link is visually clipped until focused; measure the card itself.
    const first = page.locator('[data-enc-panel="grid"] [data-enc-carta]').first();
    await expect(first).toBeVisible();
    await expect(first.locator('.enc-enlace')).toHaveAttribute('href', /\/rituals\/.+\//);
    const top = await first.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    // Before: 801. The bottom bar takes ~65 px: the card must show well over 150 px of itself above it.
    expect(top).toBeLessThanOrEqual(640);
    for (const sel of [
      '#enc-q',
      '[data-metric="encuentros-filter-open"]',
      '[data-metric="calendar-subscribe-live"]',
    ]) {
      await expect(page.locator(sel).first()).toBeVisible();
    }
    for (const view of ['grid', 'list', 'month']) {
      const button = page.locator(`[data-layout="${view}"]`).first();
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
    }
    const sphere = page.locator('[data-discover] .descubre-bola:visible');
    const box = await sphere.boundingBox();
    expect(box?.height).toBeCloseTo(142.56, 1);
    expect(box?.width).toBeCloseTo(142.56, 1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('at 1440 px the shared head keeps its big sphere beside the words', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${origin}/es/calendar/`);
    const bola = await page.locator('[data-discover] .descubre-bola:visible').first().boundingBox();
    expect(bola?.width ?? 0).toBeGreaterThanOrEqual(150);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

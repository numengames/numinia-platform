/**
 * One subscription for all of Encuentros (2026-12-12): the main button leads
 * to the live feed (the register's encounters AND the ones published from the
 * city, each once); the fold «Otras formas de suscribirte» explains the
 * register-only file and the per-community ones. The old links keep working.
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

test('the live feed carries every encounter once; the register feed and the old link still answer', async ({
  request,
}) => {
  const live = await request.get(`${origin}/calendar-live.ics`);
  expect(live.status()).toBe(200);
  expect(live.headers()['content-type']).toContain('text/calendar');
  const feed = await live.text();
  const uids = feed.split('\r\n').filter((line) => line.startsWith('UID:'));
  expect(uids.length).toBeGreaterThan(0);
  expect(new Set(uids).size).toBe(uids.length);
  expect(feed).not.toMatch(/ATTENDEE|rsvp|wallet|0x[0-9a-f]{40}/i);
  const built = await (await request.get(`${origin}/calendar.ics`)).text();
  const builtUids = built.split('\r\n').filter((line) => line.startsWith('UID:'));
  for (const uid of builtUids) expect(uids).toContain(uid);
});

for (const size of [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]) {
  test.describe(`Subscribing to Encuentros at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('one main button, the single feeds explained in a fold', async ({ page }) => {
      await page.goto(`${origin}/es/calendar/`);
      const main = page.locator('[data-metric="calendar-subscribe-live"]');
      await expect(main).toBeVisible();
      await expect(main).toHaveText(/Suscribirte a todos los encuentros/);
      await expect(main).toHaveAttribute('href', '/calendar-live.ics');
      const fold = page.locator('[data-subscribe-options]');
      const old = fold.locator('[data-metric="calendar-subscribe"]');
      await expect(old).toBeHidden();
      await fold.locator('summary').click();
      await expect(old).toBeVisible();
      await expect(old).toHaveAttribute('href', '/calendar.ics');
      await expect(fold).toContainText('una comunidad');
      const box = await fold.boundingBox();
      expect(box?.x ?? 0).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(size.width);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    });
  });
}

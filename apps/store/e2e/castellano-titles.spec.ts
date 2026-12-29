/**
 * Castilian names for «Live» and «Updates» (2026-12-12): the Spanish pages, tabs and
 * menu say «Ahora» and «Novedades», the routes stay /live/ and /updates/, and the other
 * languages keep their words. Checked at 390 and 1440 px against the built server.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

let server: ChildProcess | undefined;
let origin = '';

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
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        DATA_SOURCE: 'fixture',
        AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
        THIRDWEB_SECRET_KEY: randomBytes(32).toString('hex'),
      },
      stdio: 'ignore',
    },
  );
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    const up = await fetch(`${origin}/api/auth/session`).then(
      () => true,
      () => false,
    );
    if (up) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
});

test.afterAll(() => {
  server?.kill();
});

const PAGES = [
  ['es', '/es/live/', 'Ahora — Numinia', 'Ahora'],
  ['es', '/es/updates/', 'Novedades — Numinia', 'Novedades'],
  ['en', '/live/', 'Live — Numinia', 'Live'],
  ['en', '/updates/', 'Updates — Numinia', 'Updates'],
  ['pt-br', '/pt-br/updates/', 'Updates — Numinia', 'Updates'],
] as const;

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height } });

    for (const [locale, path, tab, head] of PAGES) {
      test(`${path} keeps its route and says «${head}» in the tab and the head`, async ({
        page,
      }) => {
        const response = await page.goto(`${origin}${path}`);
        expect(response?.status()).toBe(200);
        await expect(page).toHaveTitle(tab);
        await expect(page.locator('h1').first()).toHaveText(head);
        expect(page.url()).toBe(`${origin}${path}`);
        expect(locale).toBeTruthy();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
      });
    }

    test('the Spanish pages carry no English «Updates» or «Live» in the visible text', async ({
      page,
    }) => {
      for (const path of ['/es/updates/', '/es/live/']) {
        await page.goto(`${origin}${path}`);
        const visible = await page.locator('body').innerText();
        expect(visible).toContain(path.includes('live') ? 'Ahora' : 'Novedades');
        expect(visible).not.toMatch(/^(Updates|Live)$/m);
      }
    });
  });
}

/**
 * The view and the month a reader picked (2026-12-12) survive a reload, a
 * visit to a card and the back button, in «Encuentros», «Tu agenda» and the
 * home's calendar. The choice lives in the address (`?vista=mes&mes=2027-01`),
 * never in storage. A first visit, a stranger's value and a month that was
 * never built open the grid and today.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type Page } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';
import { aheadRituals } from './support/ahead';

const ahead = aheadRituals();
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

const grid = (page: Page) => page.locator('[data-enc-panel="month"]');
const shown = (page: Page) => grid(page).locator('section[data-cal-month]:not([hidden])');

async function openMonth(page: Page, path: string): Promise<void> {
  await page.goto(`${origin}${path}`);
  await page.locator('[data-metric$="-view-month"]').click();
  await expect(grid(page)).toBeVisible();
}

const views = (page: Page) => page.locator('[data-list-toolbar] .vista[role="group"]');

for (const size of [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]) {
  test.describe(`View and month kept at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('Mes, another month, reload: the same view and month', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-15T12:00:00Z') });
      // First visit: the grid, a clean address.
      await page.goto(`${origin}/es/calendar/`);
      await expect(page.locator('[data-enc-panel="grid"]').first()).toBeVisible();
      expect(new URL(page.url()).search).toBe('');

      await page.locator('[data-metric="encuentros-view-month"]').click();
      await grid(page).locator('[data-cal-next]').click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-01');
      expect(new URL(page.url()).search).toBe('?vista=mes&mes=2027-01');

      await page.reload();
      await expect(grid(page)).toBeVisible();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-01');
      await expect(page.locator('[data-metric="encuentros-view-month"]')).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      // Today leaves the month out of the address; the grid leaves the view out.
      await grid(page).locator('[data-cal-today]').click();
      expect(new URL(page.url()).search).toBe('?vista=mes');
      await page.locator('[data-metric="encuentros-view-grid"]').click();
      expect(new URL(page.url()).search).toBe('');
      await page.reload();
      await expect(grid(page)).toBeHidden();
    });

    test('back from a card lands on the same view and month', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-15T12:00:00Z') });
      await page.goto(`${origin}/es/calendar/`);
      await page.locator('[data-metric="encuentros-view-month"]').click();
      await grid(page).locator('[data-cal-next]').click();
      await grid(page).locator('[data-cal-next]').click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-02');
      await page.goto(`${origin}/es/communities/`);
      await page.goBack();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-02');
      await expect(grid(page)).toBeVisible();
    });

    test('the list view is kept too', async ({ page }) => {
      await page.goto(`${origin}/es/calendar/`);
      await page.locator('[data-metric="encuentros-view-list"]').click();
      await page.reload();
      await expect(page.locator('[data-enc-panel="list"]').first()).toBeVisible();
      await expect(page.locator('[data-metric="encuentros-view-list"]')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    test('a made-up address opens the grid and today', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-15T12:00:00Z') });
      for (const search of [
        '?vista=zzz&mes=nope',
        '?vista=mes&mes=1999-01',
        '?vista=&mes=',
        '?vista=__proto__&mes=2026-13',
      ]) {
        await page.goto(`${origin}/es/calendar/${search}`);
        await expect(views(page)).toBeVisible();
        await expect(page.locator('[data-metric="encuentros-view-grid"]')).toHaveAttribute(
          'aria-pressed',
          search.startsWith('?vista=mes') ? 'false' : 'true',
        );
        if (search.startsWith('?vista=mes')) {
          await expect(grid(page)).toBeVisible();
          await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
        } else {
          await expect(grid(page)).toBeHidden();
        }
      }
    });
  });
}

test('Tu agenda keeps its view and month on reload', async ({ page, context }) => {
  test.skip(ahead.length < 1, 'the register needs an encounter still ahead');
  const now = Math.floor(Date.now() / 1000);
  const value = await createSessionToken(
    {
      sub: `0x${'ab'.repeat(20)}`,
      rank: 'nomad',
      iat: now,
      exp: now + 3_600,
      terms: LEGAL_CORPUS_VERSION,
    } as never,
    secret,
  );
  await context.addCookies([{ name: 'numinia_session', value, url: origin }]);
  const id = ahead[0]?.id ?? '';
  await page.goto(`${origin}/es/rituals/${id}/`);
  const going = page.locator('button[data-rsvp]');
  await going.click();
  await expect(going).toHaveAttribute('aria-pressed', 'true');
  await openMonth(page, '/es/agenda/');
  await grid(page).locator('[data-cal-next]').click();
  const month = await shown(page).getAttribute('data-cal-month');
  expect(new URL(page.url()).search).toContain(`mes=${month}`);
  await page.reload();
  await expect(grid(page)).toBeVisible();
  await expect(shown(page)).toHaveAttribute('data-cal-month', month ?? '');
  await page.goto(`${origin}/es/rituals/${id}/`);
  await page.locator('button[data-rsvp]').click();
});

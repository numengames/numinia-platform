/**
 * The view and the month a reader picked (2026-12-12) survive a reload, a
 * visit to a card and the back button in «Encuentros» and «Tu agenda».
 * The layout lives in the address, the day and period in the history entry.
 * A first visit or an unknown layout opens the current month.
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

const grid = (page: Page) => page.locator('[data-enc-grid]');
const shown = (page: Page) => grid(page).locator('[data-month-page]:visible [data-month-count]');
const selected = (page: Page) => grid(page).locator('[data-selected-day]');

async function openMonth(page: Page, path: string): Promise<void> {
  await page.goto(`${origin}${path}`);
  await page.locator('[data-metric$="-view-month"]').click();
  await expect(grid(page)).toBeVisible();
}

const views = (page: Page) => page.locator('[data-list-toolbar] .vista:has([data-layout])');

for (const size of [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]) {
  test.describe(`View and month kept at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('Mes, another month, reload: the same view and month', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-15T12:00:00Z') });
      // The first visit is the current month at a clean address.
      await page.goto(`${origin}/es/calendar/`);
      await expect(grid(page)).toBeVisible();
      await expect(selected(page)).toHaveAttribute('data-day', '2026-12-15');
      expect(new URL(page.url()).search).toBe('?filter=coming');

      await page.locator('[data-layout="grid"]').click();
      await expect(page.locator('#encuentros')).toHaveAttribute('data-view', 'grid');
      await page.locator('[data-layout="month"]').click();
      await grid(page).locator('[data-month-next]').click();
      await expect(shown(page)).toHaveAttribute('data-month-count', '2027-01');
      const day = await selected(page).getAttribute('data-day');
      expect(day).toMatch(/^2027-01-/);
      expect(await page.evaluate(() => history.state.calendarDay)).toBe(day);
      expect(new URL(page.url()).search).toBe('?filter=coming&vista=mes');

      await page.reload();
      await expect(grid(page)).toBeVisible();
      await expect(shown(page)).toHaveAttribute('data-month-count', '2027-01');
      await expect(selected(page)).toHaveAttribute('data-day', day!);
      await expect(page.locator('[data-metric="encuentros-view-month"]')).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      await grid(page).locator('[data-month-today]').click();
      await expect(selected(page)).toHaveAttribute('data-day', '2026-12-15');
      expect(new URL(page.url()).search).toBe('?filter=coming&vista=mes');
      await page.locator('[data-metric="encuentros-view-grid"]').click();
      expect(new URL(page.url()).search).toBe('?filter=coming&view=grid');
      await page.reload();
      await expect(grid(page)).toBeHidden();
      await expect(page.locator('#encuentros')).toHaveAttribute('data-view', 'grid');
    });

    test('back from a card lands on the same view and month', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-15T12:00:00Z') });
      await page.goto(`${origin}/es/calendar/`);
      await page.locator('[data-metric="encuentros-view-month"]').click();
      await grid(page).locator('[data-month-next]').click();
      await grid(page).locator('[data-month-next]').click();
      await expect(shown(page)).toHaveAttribute('data-month-count', '2027-02');
      const day = await selected(page).getAttribute('data-day');
      expect(day).toMatch(/^2027-02-/);
      await page.goto(`${origin}/es/communities/`);
      await page.goBack();
      await expect(selected(page)).toHaveAttribute('data-day', day!);
      await expect(shown(page)).toHaveAttribute('data-month-count', '2027-02');
      await expect(grid(page)).toBeVisible();
    });

    test('the list view is kept too', async ({ page }) => {
      await page.goto(`${origin}/es/calendar/`);
      await page.locator('[data-metric="encuentros-view-list"]').click();
      await page.reload();
      await expect(page.locator('#encuentros')).toHaveAttribute('data-view', 'list');
      await expect(page.locator('[data-metric="encuentros-view-list"]')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    test('a made-up address opens the current month and today', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-15T12:00:00Z') });
      for (const search of [
        '?vista=zzz&mes=nope',
        '?vista=mes&mes=1999-01',
        '?vista=&mes=',
        '?vista=__proto__&mes=2026-13',
      ]) {
        await page.goto(`${origin}/es/calendar/${search}`);
        await expect(views(page)).toBeVisible();
        await expect(page.locator('[data-layout="month"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(grid(page)).toBeVisible();
        await expect(shown(page)).toHaveAttribute('data-month-count', '2026-12');
        await expect(selected(page)).toHaveAttribute('data-day', '2026-12-15');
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
  // The local detail offers a download; seed attendance through its fixture API.
  const join = await page.request.post(`${origin}/api/rsvp`, { data: { ritualId: id, on: true } });
  expect(join.ok()).toBe(true);
  await openMonth(page, '/es/agenda/');
  const start = await shown(page).getAttribute('data-month-count');
  await grid(page).locator('[data-month-next]').click();
  await expect(shown(page)).not.toHaveAttribute('data-month-count', start!);
  const month = await shown(page).getAttribute('data-month-count');
  const day = await selected(page).getAttribute('data-day');
  expect(day?.slice(0, 7)).toBe(month);
  expect(await page.evaluate(() => history.state.calendarDay)).toBe(day);
  expect(new URL(page.url()).searchParams.get('vista')).toBe('mes');
  await page.reload();
  await expect(grid(page)).toBeVisible();
  await expect(shown(page)).toHaveAttribute('data-month-count', month!);
  await expect(selected(page)).toHaveAttribute('data-day', day!);
  const leave = await page.request.post(`${origin}/api/rsvp`, {
    data: { ritualId: id, on: false },
  });
  expect(leave.ok()).toBe(true);
});

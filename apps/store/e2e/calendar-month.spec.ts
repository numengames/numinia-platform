/**
 * The month walker (2026-12-12) of «Encuentros» and «Tu agenda» in a real
 * browser against the built site: one month at a time, previous, next and
 * Today, PageUp/PageDown/Home, the month said aloud, the year's end, an
 * empty month, the list's filter untouched and a live encounter still hung
 * on its day. Like e2e/agenda.spec.ts it starts the built server a second
 * time (the agenda is rendered on demand), on a free port.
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

for (const size of [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]) {
  test.describe(`Encuentros at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('walks the months, across the year, through an empty one, and back to today', async ({
      page,
    }) => {
      // Let the page believe it is the last day of the year.
      await page.clock.install({ time: new Date('2026-12-31T12:00:00Z') });
      await openMonth(page, '/es/calendar/');
      const status = grid(page).locator('[data-cal-status]');
      const today = grid(page).locator('[data-cal-today]');
      const prev = grid(page).locator('[data-cal-prev]');
      const next = grid(page).locator('[data-cal-next]');

      // One month shows, and it is the current one, its 31st marked.
      await expect(shown(page)).toHaveCount(1);
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await expect(grid(page).locator('td[data-day="2026-12-31"]')).toHaveAttribute(
        'aria-current',
        'date',
      );
      await expect(today).toHaveAttribute('aria-disabled', 'true');

      // The year's end: next is January, said aloud.
      await next.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-01');
      await expect(status).toHaveText(/enero de 2027/i);
      await expect(today).toHaveAttribute('aria-disabled', 'false');

      // An empty month says so.
      await next.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-02');
      await expect(shown(page).locator('[data-cal-empty]')).toBeVisible();
      await expect(shown(page).locator('[data-cal-empty]')).toHaveText(/Ningún encuentro/);
      await expect(status).toHaveText(/febrero de 2027/i);

      // Back across the year, and «Hoy» straight home.
      await next.click();
      await today.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await expect(status).toHaveText(/diciembre de 2026/i);
      await prev.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-11');
      await expect(shown(page).locator('[data-cal-empty]')).toBeVisible();

      // Keyboard: PageDown, ArrowRight, PageUp, ArrowLeft and Home.
      await next.focus();
      await page.keyboard.press('PageDown');
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await page.keyboard.press('ArrowRight');
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-01');
      await page.keyboard.press('PageUp');
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Home');
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');

      // The ends do not run off: the first month's «anterior» stays put.
      for (let i = 0; i < 4; i += 1) await prev.click({ force: i > 1 });
      const first = await shown(page).getAttribute('data-cal-month');
      await expect(prev).toHaveAttribute('aria-disabled', 'true');
      await prev.click({ force: true });
      await expect(shown(page)).toHaveAttribute('data-cal-month', first ?? '');

      // The buttons are touchable.
      const box = await next.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });

    test('the list keeps its filter and a live encounter hangs on its day', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-31T12:00:00Z') });
      // The till answers when the test says so: the grid is on the empty month by then.
      let answer = (): void => undefined;
      const asked = new Promise<void>((resolve) => {
        answer = resolve;
      });
      await page.route('**/api/rituals?*', async (route) => {
        await asked;
        await route.fulfill({
          json: {
            rituals: [
              {
                id: 'live-walker',
                communityName: 'Numinia',
                title: 'Live walker',
                start: '2027-02-10',
                end: '2027-02-10',
                allDay: true,
                mode: 'online',
                where: 'Online',
                worldId: null,
              },
            ],
          },
        });
      });
      await page.goto(`${origin}/es/calendar/`);
      // The search narrows the list, whatever the month shows.
      await page.locator('#enc-q').fill('zzzz-no-such-encounter');
      await expect(page.locator('[data-enc-panel="list"] [data-enc-row]:visible')).toHaveCount(0);
      await page.locator('[data-metric="encuentros-view-month"]').click();
      await page.locator('[data-cal-next]').click();
      await page.locator('[data-metric="encuentros-view-list"]').click();
      await expect(page.locator('#enc-q')).toHaveValue('zzzz-no-such-encounter');
      await expect(page.locator('[data-enc-panel="list"] [data-enc-row]:visible')).toHaveCount(0);

      // A live encounter in an empty month fills it and takes the note away.
      await page.locator('#enc-q').fill('');
      await page.locator('[data-metric="encuentros-view-month"]').click();
      await page.locator('[data-cal-today]').click();
      await page.locator('[data-cal-next]').click();
      await page.locator('[data-cal-next]').click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-02');
      await expect(shown(page).locator('[data-cal-empty]')).toBeVisible();
      answer();
      await expect(shown(page).locator('[data-enc-live="live-walker"]')).toBeVisible();
      await expect(shown(page).locator('[data-cal-empty]')).toBeHidden();
      // The month follows the search, as the cards and the list do.
      await page.locator('#enc-q').fill('zzzz-no-such-encounter');
      await expect(shown(page).locator('[data-enc-live="live-walker"]')).toBeHidden();
    });
  });
}

test('without JavaScript every month is there and no dead walker shows', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${origin}/es/calendar/`);
  await expect(page.locator('[data-cal-nav]')).toBeHidden();
  expect(await page.locator('section[data-cal-month]').count()).toBeGreaterThan(3);
  await context.close();
});

test.describe('Tu agenda', () => {
  test.skip(ahead.length < 1, 'the register needs an encounter still ahead');
  for (const width of [390, 1440]) {
    test(`walks its months at ${width} px`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 });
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
      await expect(shown(page)).toHaveCount(1);
      await grid(page).locator('[data-cal-next]').click();
      await expect(grid(page).locator('[data-cal-status]')).not.toHaveText('');
      await grid(page).locator('[data-cal-today]').click();
      await expect(grid(page).locator('[data-cal-today]')).toHaveAttribute('aria-disabled', 'true');
      await page.goto(`${origin}/es/rituals/${id}/`);
      await page.locator('button[data-rsvp]').click();
    });
  }
});

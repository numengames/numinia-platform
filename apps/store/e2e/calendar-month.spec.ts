/**
 * The month walker (2026-12-12) of «Encuentros» and «Tu agenda» in a real
 * browser against the built site: one month at a time, previous, next and
 * Today, keyboard navigation, the selected day said aloud, the year's end, an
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
const shown = (page: Page) => grid(page).locator('[data-month-page]:visible');
const month = (page: Page) => shown(page).locator('[data-month-count]');
const selected = (page: Page) => shown(page).locator('[data-selected-day]');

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
      const picker = grid(page).locator('[data-month-picker]');
      const label = picker.locator('option:checked');
      const today = grid(page).locator('[data-month-today]');
      const prev = grid(page).locator('[data-month-prev]');
      const next = grid(page).locator('[data-month-next]');
      const status = grid(page).locator('[aria-live="polite"] [data-day-title]');

      await expect(shown(page)).toHaveCount(1);
      await expect(month(page)).toHaveAttribute('data-month-count', '2026-12');
      await expect(selected(page)).toHaveAttribute('data-day', '2026-12-31');
      await expect(selected(page)).toHaveAttribute('aria-current', 'date');
      await expect(today).toBeEnabled();

      await next.click();
      await expect(month(page)).toHaveAttribute('data-month-count', '2027-01');
      await expect(label).toHaveText(/enero de 2027/i);
      await expect(status).toHaveText(/enero/i);
      await expect(today).toBeEnabled();

      await next.click();
      await expect(month(page)).toHaveAttribute('data-month-count', '2027-02');
      await expect(month(page)).toHaveAttribute('data-n', '0');
      await expect(month(page)).toHaveText('Sin encuentros este mes');
      await expect(label).toHaveText(/febrero de 2027/i);
      await expect(status).toHaveText(/febrero/i);

      // The last month depends on the encounters published: go to whichever it is.
      await picker.selectOption({ index: (await picker.locator('option').count()) - 1 });
      await expect(next).toBeDisabled();
      await today.click();
      await expect(month(page)).toHaveAttribute('data-month-count', '2026-12');
      await expect(label).toHaveText(/diciembre de 2026/i);
      await expect(selected(page)).toHaveAttribute('aria-current', 'date');
      await prev.click();
      await expect(month(page)).toHaveAttribute('data-month-count', '2026-11');
      // A multi-month encounter continues into November even though none starts there.
      await expect(month(page)).toHaveAttribute('data-n', '1');
      await expect(shown(page).locator('a.ev:visible').first()).toBeVisible();

      // Native picker for months, arrow keys on day buttons across the year boundary.
      await picker.press('ArrowDown');
      await expect(month(page)).toHaveAttribute('data-month-count', '2026-12');
      await today.press('Enter');
      const day = selected(page).locator('button');
      await day.press('ArrowRight');
      await expect(day).toBeFocused();
      await expect(selected(page)).toHaveAttribute('data-day', '2027-01-01');
      await day.press('ArrowLeft');
      await expect(selected(page)).toHaveAttribute('data-day', '2026-12-31');
      await picker.press('Home');
      await expect(prev).toBeDisabled();
      const first = await picker.inputValue();
      await picker.press('ArrowUp');
      await expect(picker).toHaveValue(first);
      await expect(shown(page)).toHaveCount(1);

      // Shared calendar controls use a 40px minimum on both axes.
      for (const control of [prev, next, today, picker]) {
        const box = await control.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(40);
        expect(box?.height).toBeGreaterThanOrEqual(40);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });

    test('the list keeps its filter and a live encounter hangs on its day', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
      // Delay the fixture at the live slot, so both the list and the grid receive the row.
      let release!: () => void;
      const incoming = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route('**/api/rituals?upcoming=1', async (route) => {
        await incoming;
        await route.fulfill({
          json: {
            rituals: [
              {
                id: 'live-walker',
                title: 'Live walker',
                communityName: 'Example Community',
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
      await page.locator('[data-layout="list"]').click();
      await expect(page.locator('[data-enc-panel="list"] [data-enc-row]').first()).toBeVisible();
      // The search narrows the list, whatever the month shows.
      await page.locator('#enc-q').fill('zzzz-no-such-encounter');
      await expect(page.locator('[data-enc-panel="list"] [data-enc-row]:visible')).toHaveCount(0);
      await page.locator('[data-metric="encuentros-view-month"]').click();
      await page.locator('[data-month-next]').click();
      await page.locator('[data-metric="encuentros-view-list"]').click();
      await expect(page.locator('#enc-q')).toHaveValue('zzzz-no-such-encounter');
      await expect(page.locator('[data-enc-panel="list"] [data-enc-row]:visible')).toHaveCount(0);

      // Clear the shared filter before looking for the incoming encounter.
      await page.locator('#enc-q').fill('');
      await page.locator('[data-metric="encuentros-view-month"]').click();
      await page.locator('[data-month-today]').click();
      await page.locator('[data-month-next]').click();
      await page.locator('[data-month-next]').click();
      await expect(month(page)).toHaveAttribute('data-month-count', '2027-02');
      await expect(month(page)).toHaveText('Sin encuentros este mes');
      release();
      const live = shown(page).locator('[data-day="2027-02-10"] [data-enc-live="live-walker"]');
      await expect(live).toBeVisible();
      await expect(live).toHaveAttribute('href', '/es/rituals/live-walker/');
      await expect(month(page)).toHaveAttribute('data-n', '1');
      await expect(month(page)).not.toHaveText('Sin encuentros este mes');
    });
  });
}

test('without JavaScript every month is there and no dead walker shows', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${origin}/es/calendar/`);
  await expect(grid(page).locator('[data-month-controls]')).toHaveCount(1);
  await expect(grid(page).locator('[data-month-controls]')).toBeHidden();
  const months = grid(page).locator('section[data-month-page]');
  expect(await months.count()).toBeGreaterThan(3);
  await expect(months).toHaveCount(await grid(page).locator('[data-month-picker] option').count());
  await expect(page.locator('[data-enc-panel="grid"] [data-enc-row]').first()).toBeVisible();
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
      // The local detail offers a download; seed attendance through its fixture API.
      const join = await page.request.post(`${origin}/api/rsvp`, {
        data: { ritualId: id, on: true },
      });
      expect(join.ok()).toBe(true);
      await openMonth(page, '/es/agenda/');
      await expect(shown(page)).toHaveCount(1);
      const start = await month(page).getAttribute('data-month-count');
      await grid(page).locator('[data-month-next]').click();
      await expect(month(page)).not.toHaveAttribute('data-month-count', start!);
      await expect(grid(page).locator('[aria-live="polite"] [data-day-title]')).not.toHaveText('');
      await grid(page).locator('[data-month-today]').click();
      await expect(month(page)).toHaveAttribute('data-month-count', start!);
      await expect(selected(page)).toHaveAttribute('aria-current', 'date');
      const leave = await page.request.post(`${origin}/api/rsvp`, {
        data: { ritualId: id, on: false },
      });
      expect(leave.ok()).toBe(true);
    });
  }
});

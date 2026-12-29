/**
 * The home's calendar (2026-12-12) wears the city's month piece: the same
 * grid, the same previous / next / Today and keys, with the home's own days on
 * it — birthdays, encounters, care and renewals — and nothing of the city's
 * rituals. A home's data never ships in the repository (it lives on the
 * machine that runs the home), so the spec runs only where one is built:
 * `HOUSE_SPEC_ID=<community id>` names it and its calendar holds the invented
 * days listed in `DAYS` below. Elsewhere it skips, saying why.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const id = process.env['HOUSE_SPEC_ID'] ?? '';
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

test.skip(
  id === '',
  'no home built here: set HOUSE_SPEC_ID to a community with a local house file',
);

test.beforeAll(async () => {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url))],
    {
      env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_SOURCE: 'fixture' },
      stdio: 'ignore',
    },
  );
  const until = Date.now() + 30_000;
  for (;;) {
    const up = await fetch(`${origin}/`).then(
      () => true,
      () => false,
    );
    if (up) break;
    if (Date.now() > until) throw new Error('the server never answered');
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

for (const size of [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]) {
  test.describe(`The home's calendar at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('walks the months with the home’s own days, counters and today in local time', async ({
      page,
    }) => {
      // Dec 12 2026, late evening in Madrid: still the 12th for the reader.
      await page.clock.install({ time: new Date('2026-12-12T21:30:00+01:00') });
      await page.goto(`${origin}/es/communities/${id}/calendario/`);
      const next = grid(page).locator('[data-cal-next]');
      const prev = grid(page).locator('[data-cal-prev]');
      const today = grid(page).locator('[data-cal-today]');

      await expect(grid(page)).toBeVisible();
      await expect(shown(page)).toHaveCount(1);
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await expect(today).toHaveAttribute('aria-disabled', 'true');
      await expect(shown(page).locator('td[data-day="2026-12-12"]')).toHaveAttribute(
        'aria-current',
        'date',
      );

      // The four kinds hang on their days: a birthday, an encounter, a care.
      const cumple = shown(page).locator('td[data-day="2026-12-20"] .ev[data-tipo="cumple"]');
      await expect(cumple).toHaveText('Cumpleaños de Ana Ficticia');
      await expect(cumple).toHaveAttribute('title', /Cumple 41 años/);
      await expect(
        shown(page).locator('td[data-day="2026-12-14"] .ev[data-tipo="encuentro"]'),
      ).toHaveText('Cena de prueba');
      await expect(shown(page).locator('[data-tipo="cuidado"]').first()).toContainText('Revisión');
      // None of the city's own rituals comes in.
      await expect(grid(page).locator('a[href*="/rituals/"]')).toHaveCount(0);

      // The counters keep counting.
      await expect(page.locator('[data-cal-n="30"]')).not.toHaveText('·');
      await expect(page.locator('[data-cal-n="vencidos"]')).toHaveText('1');

      // Next month: January's birthday, encounter, care and the empty February.
      await next.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2027-01');
      await expect(
        shown(page).locator('td[data-day="2027-01-15"] [data-tipo="cumple"]'),
      ).toBeVisible();
      await expect(
        shown(page).locator('td[data-day="2027-01-09"] [data-tipo="encuentro"]'),
      ).toHaveText('Reunión de enero');
      await expect(
        shown(page).locator('td[data-day="2027-01-05"] [data-tipo="cuidado"]'),
      ).toBeVisible();
      await next.click();
      await expect(
        shown(page).locator('td[data-day="2027-02-10"] [data-tipo="renovacion"]'),
      ).toContainText('Seguro');
      await today.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await prev.click();
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-11');
      await expect(shown(page).locator('[data-cal-empty]')).toBeVisible();

      // Keys, as in Encuentros.
      await next.focus();
      await page.keyboard.press('PageDown');
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');
      await page.keyboard.press('Home');
      await expect(shown(page)).toHaveAttribute('data-cal-month', '2026-12');

      // Nothing spills sideways.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.screenshot({
        path: `test-results/casa-calendar-${size.name}.png`,
        fullPage: true,
      });
    });

    test('the home and the city draw the same month and share no data', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-12T12:00:00Z') });
      await page.goto(`${origin}/es/communities/${id}/calendario/`);
      const home = await grid(page)
        .locator('section[data-cal-month="2026-12"] table.cal')
        .evaluate((table) => {
          const css = getComputedStyle(table);
          return {
            rows: table.querySelectorAll('tbody tr').length,
            layout: css.tableLayout,
            heads: table.querySelectorAll('th').length,
          };
        });
      await page.goto(`${origin}/es/calendar/`);
      await page.locator('[data-metric$="-view-month"]').click();
      const city = await grid(page)
        .locator('section[data-cal-month="2026-12"] table.cal')
        .evaluate((table) => {
          const css = getComputedStyle(table);
          return {
            rows: table.querySelectorAll('tbody tr').length,
            layout: css.tableLayout,
            heads: table.querySelectorAll('th').length,
          };
        });
      expect(home).toEqual(city);
      // The city's page carries no mark of the home.
      await expect(grid(page).locator('[data-tipo]')).toHaveCount(0);
    });
  });
}

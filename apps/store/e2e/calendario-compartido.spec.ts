/**
 * One calendar for «Encuentros», «Tu agenda» and a home (2026-12-22): the four
 * periods, the choice kept between the three and on Back, five locales, phone
 * sizes, the list without scripts and a calendar file with the network off.
 * The home only exists where its local file does: `HOUSE_SPEC_ID` names it
 * (invented data only) and without it the home's tests skip.
 */
import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';

const house = process.env['HOUSE_SPEC_ID'] ?? '';
const HOME = `/es/communities/${house}/calendario/`;
const ROUTES = ['/es/calendar/', '/es/agenda/', ...(house ? [HOME] : [])];
const WALLET = `0x${'ab'.repeat(20)}`;

let server: ChildProcess | undefined;
let origin = '';
const secret = randomBytes(32).toString('hex');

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
        AUTH_SESSION_SECRET: secret,
        THIRDWEB_SECRET_KEY: randomBytes(32).toString('hex'),
      },
      stdio: 'ignore',
    },
  );
  await expect
    .poll(
      () =>
        fetch(`${origin}/es/calendar/`).then(
          (r) => r.status,
          () => 0,
        ),
      { timeout: 30_000 },
    )
    .toBe(200);
});
test.afterAll(() => {
  server?.kill();
});

async function signIn(context: BrowserContext): Promise<void> {
  const token = await createSessionToken(
    {
      sub: WALLET,
      rank: 'nomad',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3_600,
      terms: LEGAL_CORPUS_VERSION,
    } as never,
    secret,
  );
  await context.addCookies([{ name: 'numinia_session', value: token, url: origin }]);
}

const calendar = (page: Page) => page.locator('[data-enc-grid], [data-cal]').first();
const period = (page: Page, name: string) => calendar(page).locator(`[data-period=${name}]`);
const eventLinks = (page: Page) => page.locator('[data-enc-grid] td a.ev');
const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name);
/** A menu link to another calendar, pressed as a reader would. */
async function follow(page: Page, href: string): Promise<void> {
  await page.evaluate((to) => {
    const link = Object.assign(document.createElement('a'), { href: to, textContent: 'menu' });
    link.id = 'menu-link';
    link.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:99999;padding:20px';
    document.body.append(link);
  }, href);
  await page.locator('#menu-link').click();
  await page.waitForURL((url) => url.pathname === href);
}

test('the agenda period lists the month with its links, and a reload keeps it', async ({
  page,
}) => {
  await page.goto(`${origin}/es/calendar/`);
  expect(await eventLinks(page).count()).toBeGreaterThan(0);
  await period(page, 'agenda').click();
  const list = calendar(page).locator('.cal-period-list');
  await expect(list.locator('a[href*="/rituals/"]').first()).toBeVisible();
  if (house) await expect(list).toContainText('Lectura ficticia de QA');
  await expect(calendar(page).locator('table.cal:visible')).toHaveCount(0);
  const before = await list.innerText();
  await calendar(page).locator('[data-month-next]').click();
  await expect(list).not.toHaveText(before, { useInnerText: true });
  await page.reload();
  await expect(period(page, 'agenda')).toHaveAttribute('aria-pressed', 'true');
});

test('month, view and filters travel between the calendars and come back', async ({
  page,
  context,
}) => {
  await signIn(context);
  await page.goto(`${origin}/es/calendar/`);
  await period(page, 'week').click();
  await calendar(page).locator('[data-month-next]').click();
  await page.locator('#enc-q').fill('a');
  await page.locator('[data-list-toolbar] [data-filter-open]').click();
  const box = page.locator('[data-list-toolbar] input[type=checkbox]:enabled').first();
  const filter = await box.getAttribute('value');
  await box.check();
  await page.keyboard.press('Escape');
  await expect.poll(() => param(page, 'filter')).toBe(filter);
  const keptDay = (): Promise<string> => page.evaluate(() => history.state?.calendarDay);
  const day = await keptDay();
  expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  const kept = async (): Promise<void> => {
    await expect(period(page, 'week')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(keptDay).toBe(day);
    expect(param(page, 'filter')).toBe(filter);
    expect(param(page, 'q')).toBe('a');
  };
  await follow(page, '/es/agenda/');
  await kept();
  await expect(page.locator('input[type=search][name=q], #enc-q').first()).toHaveValue('a');
  if (house) {
    await follow(page, HOME);
    await kept();
    await page.goBack();
    await kept();
  }
  await page.goBack();
  await page.waitForURL((url) => url.pathname === '/es/calendar/');
  await kept();
  await expect(page.locator('#enc-q')).toHaveValue('a');

  // The view (grid, list, month) travels too.
  await page.locator('[data-metric$="-view-list"]').click();
  await follow(page, '/es/agenda/');
  await expect(page.locator('[data-metric$="-view-list"]')).toHaveAttribute('aria-pressed', 'true');
});

test('the four periods are named in five locales and work from the keyboard', async ({ page }) => {
  const words = {
    '/calendar/': ['Month', 'Week', 'Day', 'Agenda'],
    '/es/calendar/': ['Mes', 'Semana', 'Día', 'Agenda'],
    '/ja/calendar/': ['月', '週', '日', '予定一覧'],
    '/ko/calendar/': ['월', '주', '일', '일정 목록'],
    '/pt-br/calendar/': ['Mês', 'Semana', 'Dia', 'Agenda'],
  };
  for (const [path, names] of Object.entries(words)) {
    await page.goto(`${origin}${path}`);
    await expect(calendar(page).locator('[data-period]')).toHaveText(names);
    if (house) {
      await page.goto(`${origin}${path.replace('calendar/', `communities/${house}/calendario/`)}`);
      await expect(calendar(page).locator('[data-period]')).toHaveText(names);
    }
  }
  await page.goto(`${origin}/es/calendar/`);
  await period(page, 'agenda').focus();
  await page.keyboard.press('Enter');
  await expect(period(page, 'agenda')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await expect(period(page, 'day')).toHaveAttribute('aria-pressed', 'true');
});

for (const route of ROUTES) {
  test(`phone: ${route} never spills and its controls are 44 px`, async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(context);
    await page.goto(`${origin}${route}`);
    for (const name of ['month', 'week', 'day', 'agenda']) {
      await period(page, name).click();
      const measured = await page.evaluate(() => {
        const root = document.querySelector('[data-enc-grid], [data-cal]')!;
        const small: string[] = [];
        for (const el of root.querySelectorAll<HTMLElement>('button, select, a[href]')) {
          if (!el.checkVisibility() || getComputedStyle(el).pointerEvents === 'none') continue;
          const day = el.matches('[data-pick-day], .cal-num');
          // A day's target is its whole cell: probe a 44 px square around its middle.
          const box = (day ? el.closest('td, .cal-celda')! : el).getBoundingClientRect();
          let ok = box.width >= 43.5 && box.height >= 43.5;
          if (ok && day) {
            el.scrollIntoView({ block: 'center' });
            const cell = el.closest('td, .cal-celda')!.getBoundingClientRect();
            const x = cell.x + cell.width / 2;
            const y = cell.y + cell.height / 2;
            ok = [-21, 21].every((dx) =>
              [-21, 21].every((dy) => document.elementFromPoint(x + dx, y + dy) === el),
            );
          }
          if (!ok) small.push(`${el.className || el.tagName} ${box.width}x${box.height}`);
        }
        return {
          small,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(measured, name).toEqual({ small: [], overflow: 0 });
    }
  });

  test(`without scripts ${route} still shows a list`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await signIn(context);
    const page = await context.newPage();
    if (route === '/es/agenda/') {
      const answer = await page.request.post(`${origin}/api/rsvp`, {
        data: {
          ritualId: house
            ? 'casa-qa-2026-12-28'
            : 'active-inference-x-2026-12-23-proyecto-cognarr-ecosystem',
          on: true,
        },
        headers: { origin },
      });
      expect(answer.status()).toBe(200);
    }
    await page.goto(`${origin}${route}`);
    const items =
      route === HOME
        ? page.locator('[data-cal-lista] li')
        : page.locator('[data-enc-panel="grid"] [data-enc-carta]');
    await expect(items.first()).toBeVisible();
    await context.close();
  });
}

for (const route of ['/es/calendar/', '/es/agenda/'])
  test(`the platform calendar file on ${route} opens in every period and is saved with the network off`, async ({
    page,
    context,
  }) => {
    await signIn(context);
    await page.goto(`${origin}/es/calendar/`);
    const feed = await (await page.request.get(`${origin}/calendar.ics`)).body();
    expect(feed.toString()).toContain('BEGIN:VEVENT');

    // One appointment opened from the agenda, then back to the same place.
    await period(page, 'agenda').click();
    const link = calendar(page).locator('.cal-period-list a[href*="/rituals/"]').first();
    const title = (await link.innerText()).split('\n')[0]!;
    await link.click();
    await expect(page.locator('h1')).toContainText(title);
    await page.goBack();
    await expect(period(page, 'agenda')).toHaveAttribute('aria-pressed', 'true');

    await page.goto(`${origin}${route}`);
    await period(page, 'month').click();
    await context.setOffline(true);
    const root = calendar(page);
    const open = () =>
      root
        .locator('[data-calendar-file]')
        .setInputFiles({ name: 'calendar.ics', mimeType: 'text/calendar', buffer: feed });
    await open();
    await expect(root.locator('td [data-file-id]').first()).toBeAttached();
    for (const name of ['month', 'week', 'day', 'agenda']) {
      await period(page, name).click();
      await expect(
        root
          .locator(name === 'month' ? 'td [data-file-id]:visible' : '.cal-period-list small')
          .first(),
      ).toBeVisible();
      if (name !== 'month') await expect(root.locator('.cal-period-list')).toContainText('.ics');
    }
    const pending = page.waitForEvent('download');
    await root.locator('[data-save-file]').click();
    const saved = await readFile(await (await pending).path());
    expect(saved).toEqual(feed);
    await root.locator('[data-close-file]').click();
    await expect(root.locator('[data-file-id]')).toHaveCount(0);
    await root
      .locator('[data-calendar-file]')
      .setInputFiles({ name: 'saved.ics', mimeType: 'text/calendar', buffer: saved });
    await expect(root.locator('[data-file-status]')).toHaveText('saved.ics');
    await context.setOffline(false);
  });

for (const mode of ['diurno', 'nocturno']) {
  test(`theme ${mode}: every calendar and period passes WCAG A/AA`, async ({ page, context }) => {
    await signIn(context);
    await page.emulateMedia({ colorScheme: mode === 'nocturno' ? 'dark' : 'light' });
    for (const route of ROUTES) {
      await page.goto(`${origin}${route}`);
      await expect(page.locator('html')).toHaveAttribute('data-modo', mode);
      for (const name of ['month', 'week', 'day', 'agenda']) {
        await period(page, name).click();
        const scan = await new AxeBuilder({ page })
          .include(route === HOME ? '.cal-calino' : '[data-enc-grid]')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze();
        expect(
          scan.violations.map((v) => `${v.id} ${v.nodes[0]?.html}`),
          `${route} ${name}`,
        ).toEqual([]);
      }
    }
  });
}

for (const route of ROUTES) {
  test(`desktop: ${route} never spills at 1440 px`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(context);
    await page.goto(`${origin}${route}`);
    for (const name of ['month', 'week', 'day', 'agenda']) {
      await period(page, name).click();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, name).toBe(0);
    }
  });
}

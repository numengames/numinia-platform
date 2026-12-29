/**
 * One calendar for «Encuentros», «Tu agenda» and a home (2026-12-22): the
 * periods, the choice kept between the three and on Back, five locales, phone
 * sizes and the list without scripts. The agenda period is only in «Tu agenda».
 * The home only exists where its local file does: `HOUSE_SPEC_ID` names it
 * (invented data only) and without it the home's tests skip.
 */
import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';
import { aheadRituals } from './support/ahead';

const house = process.env['HOUSE_SPEC_ID'] ?? '';
const HOME = `/es/communities/${house}/calendario/`;
const ROUTES = ['/es/calendar/', '/es/agenda/', ...(house ? [HOME] : [])];
const ahead = aheadRituals()[0];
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
test.skip(ahead === undefined, 'the register needs an encounter still ahead');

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
/** «Agenda» as a period is only where the page has no list of its own beside the month. */
const periodsOf = (route: string): readonly string[] =>
  route === '/es/calendar/' ? ['month', 'week', 'day'] : ['month', 'week', 'day', 'agenda'];
/** «Tu agenda» draws its calendar once there is something in it. */
async function goTo(page: Page): Promise<void> {
  const answer = await page.request.post(`${origin}/api/rsvp`, {
    data: { ritualId: ahead!.id, on: true },
    headers: { origin },
  });
  expect(answer.status()).toBe(200);
}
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
  context,
}) => {
  await signIn(context);
  await goTo(page);
  await page.goto(
    `${origin}/es/agenda/?dia=${new Date(ahead!.startMs).toISOString().slice(0, 10)}&view=month`,
  );
  await period(page, 'agenda').click();
  const list = calendar(page).locator('.cal-period-list');
  await expect(list.locator('a[href*="/rituals/"]').first()).toBeVisible();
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
  await goTo(page);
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

test('the periods are named in five locales and work from the keyboard', async ({ page }) => {
  const words = {
    '/calendar/': ['Month', 'Week', 'Day', 'Agenda'],
    '/es/calendar/': ['Mes', 'Semana', 'Día', 'Agenda'],
    '/ja/calendar/': ['月', '週', '日', '予定一覧'],
    '/ko/calendar/': ['월', '주', '일', '일정 목록'],
    '/pt-br/calendar/': ['Mês', 'Semana', 'Dia', 'Agenda'],
  };
  for (const [path, names] of Object.entries(words)) {
    await page.goto(`${origin}${path}`);
    await expect(calendar(page).locator('[data-period]')).toHaveText(names.slice(0, 3));
    if (house) {
      await page.goto(`${origin}${path.replace('calendar/', `communities/${house}/calendario/`)}`);
      await expect(calendar(page).locator('[data-period]')).toHaveText(names);
    }
  }
  await page.goto(`${origin}/es/calendar/`);
  await period(page, 'day').focus();
  await page.keyboard.press('Enter');
  await expect(period(page, 'day')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await expect(period(page, 'week')).toHaveAttribute('aria-pressed', 'true');
});

for (const route of ROUTES) {
  test(`phone: ${route} never spills and its controls are 44 px`, async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(context);
    if (route === '/es/agenda/') await goTo(page);
    await page.goto(`${origin}${route}${route === '/es/agenda/' ? '?view=month' : ''}`);
    for (const name of periodsOf(route)) {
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
    if (route === '/es/agenda/') await goTo(page);
    await page.goto(`${origin}${route}`);
    const items =
      route === HOME
        ? page.locator('[data-cal-lista] li')
        : page.locator('#encuentros > [data-id], [data-enc-panel="grid"] [data-enc-carta]');
    await expect(items.first()).toBeVisible();
    await context.close();
  });
}

test('an encounter opened from the agenda comes back to the agenda', async ({ page, context }) => {
  await signIn(context);
  await goTo(page);
  await page.goto(`${origin}/es/agenda/?view=month`);
  await period(page, 'agenda').click();
  const link = calendar(page).locator('.cal-period-list a[href*="/rituals/"]').first();
  const title = (await link.innerText()).split('\n')[0]!;
  await link.click();
  await expect(page.locator('h1')).toContainText(title);
  await page.goBack();
  await expect(period(page, 'agenda')).toHaveAttribute('aria-pressed', 'true');
});

for (const mode of ['diurno', 'nocturno']) {
  test(`theme ${mode}: every calendar and period passes WCAG A/AA`, async ({ page, context }) => {
    await signIn(context);
    await page.emulateMedia({ colorScheme: mode === 'nocturno' ? 'dark' : 'light' });
    await goTo(page);
    for (const route of ROUTES) {
      await page.goto(`${origin}${route}${route === '/es/agenda/' ? '?view=month' : ''}`);
      await expect(page.locator('html')).toHaveAttribute('data-modo', mode);
      for (const name of periodsOf(route)) {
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
    if (route === '/es/agenda/') await goTo(page);
    await page.goto(`${origin}${route}${route === '/es/agenda/' ? '?view=month' : ''}`);
    for (const name of periodsOf(route)) {
      await period(page, name).click();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, name).toBe(0);
    }
  });
}

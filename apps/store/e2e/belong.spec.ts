/**
 * «Tus comunidades» (/belong/) in a real browser against the built site: it
 * is the communities' list opened on «Tuyas» — the same bar, the same cards —
 * with only yours in sight, each with a strip under it: a community you
 * lead («La llevas», the way to its panel), one you are in
 * («Miembro») and one you follow («La sigues», and a way to stop). On the
 * public list the «Todas | Tuyas» switch shows only with a session, yours
 * are marked and go first. Signed out the page is the door; axe clean; a
 * phone reads the same. Like e2e/follows.spec.ts it starts the built server
 * a second time, on a free port, with throwaway secrets; the fixture desk is
 * the data, per process, so each test uses its own wallet.
 */

import AxeBuilder from '@axe-core/playwright';
import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';

/** The fixture desk (fixtures/accounts/desk.json): every wallet administers Numen Games… */
const PABLO = `0x${'ab'.repeat(20)}`;
const EVA = `0x${'34'.repeat(20)}`;
/** …and this one is also a plain member of Active Inference Institute. */
const DORA = '0x00000000000000000000000000000000000000d4';
const MERGE = 'merge';
const NUMEN = 'numen-games';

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

async function waitUntilAnswering(url: string): Promise<void> {
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    const answered = await fetch(url).then(
      (response) => response.text().then(() => true),
      () => false,
    );
    if (answered) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`the second server never answered at ${url}: ${stderr}`);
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
  await waitUntilAnswering(`${origin}/api/auth/session`);
});

test.afterAll(async () => {
  const stopping = server;
  if (stopping === undefined) return;
  const gone = new Promise((resolve) => stopping.once('exit', resolve));
  stopping.kill();
  await gone;
});

async function signIn(context: BrowserContext, wallet: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const value = await createSessionToken(
    {
      sub: wallet,
      rank: 'nomad',
      iat: now,
      exp: now + 3_600,
      terms: LEGAL_CORPUS_VERSION,
    } as never,
    secret,
  );
  await context.addCookies([{ name: 'numinia_session', value, url: origin }]);
}

const belongPage = (prefix = '/es') => `${origin}${prefix}/belong/`;
const communitiesPage = (prefix = '/es') => `${origin}${prefix}/communities/`;
/** A community of yours: its cell in the shared list, the card and the strip under it. */
const cell = (kind: 'admin' | 'member' | 'follow') =>
  `#communities .celda-tuya[data-mine="${kind}"]`;

test.describe('signed out', () => {
  test('the list on «Tuyas» is the door; nothing of yours is painted', async ({ page }) => {
    await page.goto(belongPage());
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toHaveText('Tus comunidades');
    await expect(page.locator('[data-metric="belong-sign-in"]')).toHaveAttribute(
      'href',
      '/es/lap/session/?vuelta=%2Fes%2Fbelong%2F',
    );
    await expect(page.locator('.lista-cuerpo')).toBeHidden();
    await expect(page.locator('#communities .celda-tuya')).toHaveCount(0);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(scan.violations).toEqual([]);
  });

  test('on the public list there is no «Todas | Tuyas» to offer', async ({ page }) => {
    await page.goto(communitiesPage());
    await expect(page.locator('[data-own-switch]')).toBeHidden();
  });
});

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
  });

  test('«Tuyas» is the shared list with only yours, each with its strip', async ({
    page,
    context,
  }) => {
    await signIn(context, DORA);
    await page.request.post(`${origin}/api/follow`, { data: { communityId: MERGE, on: true } });
    // A follow of a community you administer is not drawn twice.
    await page.request.post(`${origin}/api/follow`, { data: { communityId: NUMEN, on: true } });
    await page.goto(belongPage());
    await expect(page.locator('html')).toHaveAttribute('data-session', 'in');
    await expect(page.locator('.lista-cuerpo')).toBeVisible();
    await expect(page.locator('.puerta[data-session-out]')).toBeHidden();
    // The same bar as the public list, with the switch on «Tuyas».
    const bar = page.locator('[data-list-bar]');
    await expect(bar.locator('input[type="search"]')).toBeVisible();
    await expect(bar.locator('[data-own-switch] a[aria-current="page"]')).toHaveText('Tuyas');
    await expect(bar.locator('[data-own-switch] a').first()).toHaveAttribute(
      'href',
      '/es/communities/',
    );
    await expect(bar.locator('[data-view-switch]')).toBeVisible();
    // Drawn as cards a community of yours keeps no strip (managing and following sit on its own
    // page); drawn as rows the strip closes the row. The strips are read in the rows.
    await bar.locator('[data-view-switch] [data-view="list"]').click();

    // A community you lead: Numen Games, «La llevas», and the way to its panel.
    const leading = page.locator(cell('admin'));
    await expect(leading).toHaveCount(1);
    await expect(leading.locator('h3')).toHaveText('Numen Games');
    await expect(leading.locator('a.tarjeta')).toHaveAttribute('href', `/es/communities/${NUMEN}/`);
    await expect(leading.locator('.papel')).toHaveText('La llevas');
    await expect(leading.locator('[data-metric="own-community-manage"]')).toHaveAttribute(
      'href',
      '/es/panel/?org=acc_t_2e2dd18c880ba974da1512dc7cde2431',
    );
    await expect(leading.locator('img')).toHaveAttribute('src', /\.webp$/);

    // One you are in: Active Inference Institute, Miembro, nothing to do from here.
    const belonging = page.locator(cell('member'));
    await expect(belonging).toHaveCount(1);
    await expect(belonging.locator('h3')).toHaveText('Active Inference Institute');
    await expect(belonging.locator('.papel')).toHaveText('Miembro');
    await expect(belonging.locator('a[data-metric="own-community-manage"]')).toHaveCount(0);

    // One you follow: MERGE, and a way to stop following it.
    const followed = page.locator(cell('follow'));
    await expect(followed).toHaveCount(1);
    await expect(followed.locator('a.tarjeta')).toHaveAttribute(
      'href',
      `/es/communities/${MERGE}/`,
    );
    await expect(followed.locator('.papel')).toHaveText('La sigues');
    await expect(followed.locator('[data-metric="own-community-unfollow"]')).toBeVisible();

    // Only yours are in sight, and the count line has nothing to say about the city.
    await expect(page.locator('#communities [data-search]:visible')).toHaveCount(3);
    await expect(page.locator('[data-own-empty]')).toBeHidden();

    // The search narrows among yours.
    await bar.locator('input[type="search"]').fill('merge');
    await expect(page.locator('#communities [data-search]:visible')).toHaveCount(1);
    await bar.locator('input[type="search"]').fill('');

    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(scan.violations).toEqual([]);
  });

  test('stopping to follow takes the community out of yours', async ({ page, context }) => {
    await signIn(context, DORA);
    await page.request.post(`${origin}/api/follow`, { data: { communityId: MERGE, on: true } });
    await page.goto(belongPage());
    const followed = page.locator(cell('follow'));
    await expect(followed).toHaveCount(1);
    await page.locator('[data-view-switch] [data-view="list"]').click();
    await followed.locator('[data-metric="own-community-unfollow"]').click();
    await expect(followed).toHaveCount(0);
    const after = await page.request.get(`${origin}/api/follow`);
    expect(JSON.stringify(await after.json())).not.toContain(MERGE);
  });

  test('on the public list, yours are marked and go first, and «Tuyas» leads to /belong/', async ({
    page,
    context,
  }) => {
    await signIn(context, DORA);
    await page.request.post(`${origin}/api/follow`, { data: { communityId: MERGE, on: true } });
    await page.goto(communitiesPage());
    const toggle = page.locator('[data-list-bar] [data-own-switch]');
    await expect(toggle).toBeVisible();
    await expect(toggle.locator('a[aria-current="page"]')).toHaveText('Todas');
    // The house is not drawn on the city's side; a community you follow leads the list, marked.
    await expect(page.locator('#communities > :first-child')).toHaveClass(/celda-tuya/);
    await expect(page.locator('#communities > :first-child')).toHaveAttribute(
      'data-mine',
      'follow',
    );
    await expect(page.locator('#communities > .celda-tuya .papel').first()).toHaveText('La sigues');
    await toggle.locator('a', { hasText: 'Tuyas' }).click();
    await expect(page).toHaveURL(/\/es\/belong\/$/);
  });

  test('a wallet in one organization alone sees that one on «Tuyas»', async ({ page, context }) => {
    await signIn(context, PABLO);
    await page.goto(belongPage());
    await expect(page.locator(cell('admin'))).toHaveCount(1);
    await expect(page.locator(cell('member'))).toHaveCount(0);
    await expect(page.locator(cell('follow'))).toHaveCount(0);
  });

  test('on a phone, the list reads the same', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(context, EVA);
    await page.request.post(`${origin}/api/follow`, { data: { communityId: MERGE, on: true } });
    await page.goto(belongPage());
    await expect(page.locator(cell('admin'))).toHaveCount(1);
    await expect(page.locator(cell('follow'))).toHaveCount(1);
    await expect(page.locator('[data-own-switch]')).toBeVisible();
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(scan.violations).toEqual([]);
  });

  test('speaks every language', async ({ page, context }) => {
    await signIn(context, PABLO);
    for (const [prefix, title, role, mine] of [
      ['', 'Your communities', 'You run it', 'Yours'],
      ['/ja', 'あなたのコミュニティ', '運営', 'あなたの'],
      ['/ko', '내 커뮤니티', '운영 중', '내 것'],
      ['/pt-br', 'Suas comunidades', 'Você conduz', 'Suas'],
    ] as const) {
      await page.goto(belongPage(prefix));
      await expect(page.locator('h1')).toHaveText(title);
      await expect(page.locator(cell('admin')).locator('.papel')).toHaveText(role);
      await expect(page.locator('[data-own-switch] a[aria-current="page"]')).toHaveText(mine);
    }
  });
});

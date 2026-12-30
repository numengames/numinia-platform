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
const yoursPage = (prefix = '/es') => `${communitiesPage(prefix)}?tuyas=1`;
/** A community of yours: its card (or row) in the shared list, marked with your part in it. */
const cell = (kind: 'admin' | 'member' | 'follow') => `#communities > [data-mine="${kind}"]`;
const shown = '#communities [data-search]:visible';

test.describe('signed out', () => {
  test('the list on «Tuyas» is the door; nothing of yours is painted', async ({ page }) => {
    await page.goto(belongPage());
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(yoursPage());
    const door = page.locator('[data-metric="communities-sign-in"]');
    await expect(door).toBeVisible();
    await expect(door).toHaveAttribute(
      'href',
      '/es/lap/session/?vuelta=%2Fes%2Fcommunities%2F%3Ftuyas%3D1',
    );
    await expect(page.locator(shown)).toHaveCount(0);
    await expect(page.locator('#communities > [data-mine]')).toHaveCount(0);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(scan.violations).toEqual([]);
  });

  test('on the public list there is no «Todas | Tuyas» to offer', async ({ page }) => {
    await page.goto(communitiesPage());
    await expect(page.locator('[data-scope="mine"]')).toBeHidden();
  });
});

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
  });

  test('«Tuyas» is the shared list with only yours, each with your part in it', async ({
    page,
    context,
  }) => {
    await signIn(context, DORA);
    await page.request.post(`${origin}/api/follow`, { data: { communityId: MERGE, on: true } });
    // A follow of a community you administer is not drawn twice.
    await page.request.post(`${origin}/api/follow`, { data: { communityId: NUMEN, on: true } });
    await page.goto(belongPage());
    await expect(page.locator('html')).toHaveAttribute('data-session', 'in');
    await expect(page.locator('[data-metric="communities-sign-in"]')).toBeHidden();
    // The same bar as the public list, with the switch on «Tuyas».
    const bar = page.locator('[data-list-toolbar]');
    await expect(bar.locator('input[type="search"]')).toBeVisible();
    await expect(bar.locator('[data-scope="mine"]')).toHaveAttribute('aria-pressed', 'true');
    await bar.locator('[data-layout="list"]').click();

    // The fixture's institute is an organization no public community answers to: its door is the panel.
    for (const [kind, href, role] of [
      ['admin', `/es/communities/${NUMEN}/`, 'La llevas'],
      ['member', '/es/panel/?org=acc_team_active_inference', 'Miembro'],
      ['follow', `/es/communities/${MERGE}/`, 'La sigues'],
    ] as const) {
      const mine = page.locator(cell(kind));
      await expect(mine).toHaveCount(1);
      await expect(mine.locator('[data-f="role"]')).toHaveText(role);
      await expect(mine.locator('a[data-com-fila]')).toHaveAttribute('href', href);
    }
    await expect(page.locator(cell('admin')).locator('[data-f="name"]')).toHaveText('Numen Games');
    await expect(page.locator(cell('member')).locator('[data-f="name"]')).toHaveText(
      'Active Inference Institute',
    );

    // Only yours are in sight.
    await expect(page.locator(shown)).toHaveCount(3);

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
    await expect(page.locator(cell('follow'))).toHaveCount(1);
    // Following stops on the community's own page.
    await page.goto(`${origin}/es/communities/${MERGE}/`);
    const button = page.locator('[data-metric="community-follow"]');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    const after = await page.request.get(`${origin}/api/follow`);
    expect(JSON.stringify(await after.json())).not.toContain(MERGE);
    await page.goto(belongPage());
    await expect(page.locator(cell('admin'))).toHaveCount(1);
    await expect(page.locator(cell('follow'))).toHaveCount(0);
  });

  test('on the public list, yours are marked, and «Tuyas» leaves only them', async ({
    page,
    context,
  }) => {
    await signIn(context, DORA);
    await page.request.post(`${origin}/api/follow`, { data: { communityId: MERGE, on: true } });
    await page.goto(communitiesPage());
    await expect(page.locator('[data-scope="all"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(cell('follow'))).toHaveCount(1);
    await expect(page.locator(cell('follow')).locator('[data-f="role"]')).toHaveText('La sigues');
    await page.locator('[data-scope="mine"]').click();
    await expect(page).toHaveURL(yoursPage());
    await expect(page.locator(shown)).toHaveCount(
      await page.locator('#communities > [data-mine]').count(),
    );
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
    await expect(page.locator('[data-scope="mine"]')).toBeVisible();
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(scan.violations).toEqual([]);
  });

  test('speaks every language', async ({ page, context }) => {
    await signIn(context, PABLO);
    for (const [prefix, title, role, mine] of [
      ['', 'The communities', 'You run it', 'Yours'],
      ['/ja', 'コミュニティ', '運営', 'あなたの'],
      ['/ko', '커뮤니티', '운영 중', '내 것'],
      ['/pt-br', 'As comunidades', 'Você conduz', 'Suas'],
    ] as const) {
      await page.goto(belongPage(prefix));
      await expect(page.locator('h1')).toHaveText(title);
      await expect(page.locator(cell('admin')).locator('[data-f="role"]')).toHaveText(role);
      await expect(page.locator('[data-scope="mine"]')).toHaveText(mine);
    }
  });
});

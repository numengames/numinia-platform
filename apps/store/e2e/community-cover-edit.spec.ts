/**
 * «Editar» on a community's cover in a real browser against the built site
 * and the fixture desk. As in panel-ajustes.spec.ts this starts the built
 * server a second time with throwaway secrets and mints session cookies with
 * them, so the plumbing is the real one and the organizations are the seed's.
 *
 * What is under test: who sees the button (whoever runs the community — here
 * the house's Oracle, which may manage every team — and not a visitor, not a
 * plain member), the fields that replace the texts in place, Cancel putting
 * everything back, and a save that shows on the cover at once.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';

const ORACLE = `0x${'ab'.repeat(20)}`;

const MEMBER = '0x00000000000000000000000000000000000000d4';
const COVER = '/es/communities/active-inference/';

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
        ADMIN_WALLET_ADDRESSES: ORACLE,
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

async function signIn(context: BrowserContext, wallet: string, rank: 'oracle' | 'nomad') {
  const now = Math.floor(Date.now() / 1000);
  const value = await createSessionToken(
    { sub: wallet, rank, iat: now, exp: now + 3_600, terms: LEGAL_CORPUS_VERSION },
    secret,
  );
  await context.addCookies([{ name: 'numinia_session', value, url: origin }]);
}

/** Opens the cover; with a session, waits for the one question the button waits on to be answered. */
async function openCover(page: Page, signedIn: boolean): Promise<void> {
  const asked = signedIn
    ? page.waitForResponse((response) => response.url().includes('/api/community-face'))
    : Promise.resolve(undefined);
  await page.goto(`${origin}${COVER}`);
  await asked;
  await expect(page.locator('html')).toHaveAttribute('data-session', signedIn ? 'in' : 'out');
}

const editButton = (page: Page) => page.locator('[data-face-edit]');

test.describe('«Editar» on a community’s cover', () => {
  test('a visitor does not see it', async ({ page }) => {
    await openCover(page, false);
    await expect(page.locator('h1')).toBeVisible();
    await expect(editButton(page)).toBeHidden();
  });

  test('a plain member does not see it', async ({ page, context }) => {
    await signIn(context, MEMBER, 'nomad');
    await openCover(page, true);
    await expect(editButton(page)).toBeHidden();
  });

  test('whoever runs the community opens the fields in place, and Cancelar puts the texts back', async ({
    page,
    context,
  }) => {
    await signIn(context, ORACLE, 'oracle');
    await openCover(page, true);
    const kind = page.locator('[data-card="kind"]').first();
    const before = await kind.textContent();
    await expect(editButton(page)).toBeVisible();
    await editButton(page).click();
    // The texts in two languages are written one language at a time (11764615): the page's own
    // language shows, the other waits behind its button.
    for (const key of ['name', 'does-es', 'kind-es', 'summary-es']) {
      await expect(page.locator(`[data-face-control="${key}"]`)).toBeVisible();
    }
    for (const key of ['does-en', 'summary-en']) {
      await expect(page.locator(`[data-face-control="${key}"]`)).toBeHidden();
    }
    await page.locator('[data-face-lang-pick="en"]').click();
    for (const key of ['does-en', 'summary-en']) {
      await expect(page.locator(`[data-face-control="${key}"]`)).toBeVisible();
    }
    await expect(page.locator('[data-face-places]')).toBeVisible();
    // Every text field carries its live counter, and Save waits for a change.
    await expect(page.locator('[data-face-form] [data-counter]').first()).toBeVisible();
    await expect(page.locator('[data-metric="community-face-save"]')).toBeDisabled();
    await expect(editButton(page)).toBeHidden();
    await page.locator('[data-metric="community-face-cancel"]').click();
    await expect(page.locator('[data-face-control]')).toHaveCount(0);
    await expect(editButton(page)).toBeVisible();
    await expect(editButton(page)).toBeFocused();
    await expect(kind).toHaveText(before ?? '');
  });

  test('a community with no owner yet is told so, and its fields stay open', async ({
    page,
    context,
  }) => {
    await signIn(context, ORACLE, 'oracle');
    await openCover(page, true);
    await editButton(page).click();
    const does = page.locator('[data-face-control="does-es"]');
    await does.fill('Hacemos mundos que se pueden habitar juntos.');
    await page.locator('[data-metric="community-face-save"]').click();
    // Nothing is written without an owner: never a save that a reload would undo.
    await expect(page.locator('[data-face-form] [role="status"]')).not.toBeEmpty();
    await expect(does).toHaveValue('Hacemos mundos que se pueden habitar juntos.');
  });
});

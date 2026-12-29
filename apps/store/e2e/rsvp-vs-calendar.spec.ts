/**
 * «Me apunto» and the calendar file are two different acts (2026-12-12):
 * on the front page and on an encounter's page the file reads «Solo este
 * encuentro en mi calendario», a line says when the account comes in, the
 * door brings you back to the right encounter, and saving the date never
 * signs anyone up. Test data only: a throwaway server and a made-up wallet.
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

/** A made-up wallet per run, so the two widths never share a row. */
async function signedIn(page: Page, wallet: string): Promise<void> {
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
  await page.context().addCookies([{ name: 'numinia_session', value, url: origin }]);
}

for (const size of [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]) {
  test.describe(`Sign up vs save the date at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('signed out: the page says when the account comes in, and the door returns to this encounter', async ({
      page,
    }) => {
      const id = ahead[0]?.id ?? '';
      expect(id).not.toBe('');
      await page.goto(`${origin}/es/rituals/${id}/`);
      const door = page.locator('a[data-metric="ritual-rsvp-sign-in"]');
      await expect(door).toBeVisible();
      await expect(door).toHaveText(/Me apunto/);
      const back = new URL(`${origin}${(await door.getAttribute('href')) ?? ''}`);
      expect(back.searchParams.get('vuelta')).toBe(`/es/rituals/${id}/`);

      const file = page.locator('[data-metric="ritual-add-calendar"]');
      await expect(file).toContainText('Solo este encuentro en mi calendario');
      await expect(file).toHaveAttribute('href', `/rituals/${id}.ics`);
      const note = page.locator('[data-rsvp-note]');
      await expect(note).toContainText('pide entrar en tu cuenta');
      await expect(note).toContainText('no te apunta');
      await expect(note).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      // Following the door lands on the sign-in page that remembers the way back.
      await door.click();
      await expect(page).toHaveURL(/\/es\/.*vuelta=/);
    });

    test('the front page says the same, and its file is that encounter', async ({ page }) => {
      await page.goto(`${origin}/es/`);
      const card = page.locator('[data-metric="home-featured-calendar"]').first();
      test.skip((await card.count()) === 0, 'no featured encounter ahead in the fixture today');
      await expect(card).toContainText('Solo este encuentro en mi calendario');
      const href = (await card.getAttribute('href')) ?? '';
      expect(href).toMatch(/^\/rituals\/[^/]+\.ics$/);
      const article = card.locator('xpath=ancestor::article[1]');
      await expect(article.locator('[data-rsvp-note]')).toContainText('no te apunta');
      const door = article.locator('a[data-metric="home-featured-rsvp-sign-in"]');
      await expect(door).toHaveAttribute('href', /vuelta=%2Fes%2F/);
    });

    test('signed in: saving the date does not sign you up; «Me apunto» does', async ({ page }) => {
      const id = ahead[0]?.id ?? '';
      await signedIn(page, `0x${(size.width === 390 ? 'c1' : 'c2').repeat(20)}`);
      const posts: string[] = [];
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url().includes('/api/rsvp')) posts.push(id);
      });
      await page.goto(`${origin}/es/rituals/${id}/`);
      const note = page.locator('[data-rsvp-note] [data-session-in]');
      await expect(note).toBeVisible();
      await expect(note).toContainText('solo anota la cita');
      await expect(page.locator('[data-rsvp-note] [data-session-out]')).toBeHidden();

      const file = await page.request.get(`${origin}/rituals/${id}.ics`);
      expect(file.status()).toBe(200);
      expect(posts).toEqual([]);
      const mine = await page.request.get(`${origin}/api/rsvp?ids=${id}`);
      expect(((await mine.json()) as { mine: string[] }).mine).toEqual([]);
      await expect(page.locator('button[data-rsvp]')).toHaveAttribute('aria-pressed', 'false');

      await page.locator('button[data-rsvp]').click();
      await expect(page.locator('button[data-rsvp]')).toHaveAttribute('aria-pressed', 'true');
      expect(posts).toEqual([id]);
    });
  });
}

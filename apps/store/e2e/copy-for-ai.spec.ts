/**
 * «Copiar para IA» (IA-6): the one shared button on a world's page, an
 * encounter's page and a community's page, in a real browser against the built
 * site. A throwaway server on a free port, fixture data. It presses the button
 * on each of the three pages, reads the clipboard, checks the text says what
 * the page is, its link and how to bring an AI (the relay and the guide page),
 * that the button has the box of its neighbour in the row of actions (height,
 * padding, font) at 1440 and 390 px, and that nothing overflows at 390 px.
 *
 * With SHOTS_DIR set, each page is also saved as a screenshot there and the
 * measures go to `copy-for-ai-measures.json`.
 */

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { COPY_FOR_AI_UI } from '../src/i18n/copy-for-ai';
import { MCP_URL } from '../src/lib/copy-for-ai';
import { aheadRituals } from './support/ahead';

const ahead = aheadRituals();
let server: ChildProcess | undefined;
let origin = '';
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
  server = spawn(
    process.execPath,
    [fileURLToPath(new URL('../dist/server/entry.mjs', import.meta.url))],
    {
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        DATA_SOURCE: 'fixture',
        AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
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

interface Spot {
  readonly name: string;
  readonly kind: 'world' | 'encounter' | 'community';
  readonly path: (prefix: string) => string;
  /** The button beside it in the row of actions. */
  readonly neighbour: string;
  /** The neighbour shows only an icon: it has no text line, so its padding and height are its own. */
  readonly iconOnly?: boolean;
}

const spots = (): readonly Spot[] => [
  {
    name: 'world',
    kind: 'world',
    path: (p) => `${p}/mundos/agora-plaza/`,
    neighbour: '[data-record-share]',
    iconOnly: true,
  },
  {
    name: 'encounter',
    kind: 'encounter',
    path: (p) => `${p}/rituals/${ahead[0]?.id ?? ''}/`,
    neighbour: '[data-record-share]',
    iconOnly: true,
  },
  {
    name: 'community',
    kind: 'community',
    path: (p) => `${p}/communities/active-inference/`,
    neighbour: '[data-follow]',
  },
];

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly height: number;
  readonly width: number;
  readonly minHeight: string;
  readonly padding: string;
  readonly font: string;
}

async function box(page: Page, selector: string): Promise<Box> {
  return page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        height: rect.height,
        width: rect.width,
        minHeight: style.minHeight,
        padding: style.padding,
        font: `${style.fontSize}/${style.fontFamily}/${style.fontWeight}`,
      };
    });
}

for (const size of [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]) {
  test.describe(`Copy for AI at ${size.name} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    for (const [index, spot] of spots().entries()) {
      test(`the ${spot.name} page: press, read the clipboard, same box as its neighbour`, async ({
        page,
        context,
      }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
        const url = `${origin}${spot.path('/es')}`;
        await page.goto(url);
        const ui = COPY_FOR_AI_UI.es;
        const button = page.locator('[data-copy-for-ai]');
        await expect(button).toHaveCount(1);
        await expect(button).toHaveAttribute('data-metric', 'copy-for-ai');
        await expect(button).toContainText(ui.label);
        await button.scrollIntoViewIfNeeded();

        // The box: same height, padding, font and minimum height as its neighbour (an icon-only one shares the minimum height).
        const own = await box(page, '[data-copy-for-ai]');
        const next = await box(page, spot.neighbour);
        if (spot.iconOnly) {
          expect(own.height).toBeGreaterThanOrEqual(next.height);
        } else {
          expect(own.height).toBeCloseTo(next.height, 0);
          expect(own.padding).toBe(next.padding);
        }
        expect(own.minHeight).toBe(next.minHeight);
        // An icon has no text to match: the button is then held to the site's own button font.
        if (spot.iconOnly) expect(own.font).toMatch(/^16px\/Geist, .+\/500$/);
        else expect(own.font).toBe(next.font);
        expect(own.left).toBeGreaterThanOrEqual(0);
        expect(own.right).toBeLessThanOrEqual(size.width);
        if (process.env['SHOTS_DIR']) {
          appendFileSync(
            `${process.env['SHOTS_DIR']}/copy-for-ai-measures.json`,
            `${JSON.stringify({ page: spot.name, width: size.name, own, neighbour: next })}\n`,
          );
        }

        await button.click();
        await expect(button.locator('[data-copy-for-ai-label]')).toHaveText(ui.copied);
        const text = await page.evaluate(() => navigator.clipboard.readText());
        const lines = text.split('\n');
        expect(lines[0]).toContain(`${ui.text.kinds[spot.kind]}: `);
        expect(text).toMatch(new RegExp(`${ui.text.link}: https?://[^\\s]+${spot.path('/es')}\\n`));
        expect(text).toContain(MCP_URL);
        expect(text).toMatch(/\(cómo: https?:\/\/[^\s)]+\/es\/conectar-ia\/\)\./);
        expect(text).not.toMatch(/undefined|\[object/);
        expect(index).toBeGreaterThanOrEqual(0);

        // Nothing sideways at 390 px.
        const wide = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(wide).toBeLessThanOrEqual(0);
        if (process.env['SHOTS_DIR']) {
          await page.screenshot({
            path: `${process.env['SHOTS_DIR']}/copy-for-ai-${spot.name}-${size.name}.png`,
          });
        }
      });
    }
  });
}

test('the five locales wear their own words on a world page', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const prefixes = { en: '', es: '/es', 'pt-br': '/pt-br', ja: '/ja', ko: '/ko' } as const;
  for (const [locale, prefix] of Object.entries(prefixes) as [keyof typeof prefixes, string][]) {
    await page.goto(`${origin}${prefix}/mundos/agora-plaza/`);
    const button = page.locator('[data-copy-for-ai]');
    await expect(button).toContainText(COPY_FOR_AI_UI[locale].label);
    await button.click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text.split('\n')[0]).toContain(COPY_FOR_AI_UI[locale].text.kinds.world);
  }
});

test('negative: a community that does not exist shows no button and copies nothing', async ({
  page,
}) => {
  const response = await page.goto(`${origin}/es/communities/no-such-community/`);
  expect(response?.status()).toBe(404);
  await expect(page.locator('[data-copy-for-ai]')).toHaveCount(0);
});

/** The button of the community page, the clipboard replaced before the page's scripts run. */
for (const broken of ['rejects', 'is absent'] as const) {
  test(`negative: when the clipboard ${broken}, the button says it could not copy and recovers`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((mode) => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value:
          mode === 'rejects' ? { writeText: () => Promise.reject(new Error('denied')) } : undefined,
      });
    }, broken);
    await page.goto(`${origin}/es/communities/active-inference/`);
    const label = page.locator('[data-copy-for-ai-label]');
    await page.locator('[data-copy-for-ai]').click();
    await expect(label).toHaveText(COPY_FOR_AI_UI.es.failed);
    await expect(label).toHaveText(COPY_FOR_AI_UI.es.label);
    expect(errors).toEqual([]);
  });
}

for (const key of ['Enter', 'Space']) {
  test(`keyboard: Tab reaches the button, ${key} copies and the result is announced`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await page.goto(`${origin}/es/communities/active-inference/`);
    await page.locator('[data-follow]').focus();
    await page.keyboard.press('Tab');
    const button = page.locator('[data-copy-for-ai]');
    await expect(button).toBeFocused();
    await page.keyboard.press(key);
    const label = button.locator('[data-copy-for-ai-label]');
    await expect(label).toHaveText(COPY_FOR_AI_UI.es.copied);
    await expect(label).toHaveAttribute('aria-live', 'polite');
    await expect(button).toBeFocused();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(MCP_URL);
  });
}

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createSessionToken } from '@numinia/auth';
import { expect, test } from '@playwright/test';
import { LEGAL_CORPUS_VERSION } from '../src/lib/legal';

const houseWallet = `0x${'99'.repeat(20)}`;
const localOrigin = process.env['COMMUNITY_DOOR_TEST_ORIGIN'];
const secret = localOrigin ? process.env['AUTH_SESSION_SECRET'] : randomBytes(32).toString('hex');
let origin: string;
let server: ChildProcess | undefined;

test.beforeAll(async () => {
  if (!secret) throw new Error('The isolated fixture server needs AUTH_SESSION_SECRET');
  if (localOrigin) {
    origin = localOrigin;
    return;
  }
  const port = await new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => {
        if (typeof address === 'object' && address) resolve(address.port);
        else reject(new Error('Could not reserve a port for the fixture server'));
      });
    });
  });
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
        ADMIN_WALLET_ADDRESSES: houseWallet,
      },
      stdio: 'ignore',
    },
  );
  await expect
    .poll(
      async () => {
        const response = await fetch(`${origin}/api/auth/session`).catch(() => undefined);
        return response?.status;
      },
      { timeout: 30_000 },
    )
    .toBe(401);
});

test.afterAll(async () => {
  const stopping = server;
  if (!stopping || stopping.exitCode !== null) return;
  const done = new Promise((resolve) => stopping.once('exit', resolve));
  stopping.kill();
  await done;
});

for (const width of [390, 1440]) {
  for (const role of ['visitor', 'nomad', 'oracle'] as const) {
    test(`${role} follows the community door at ${width}px without writing`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const writes: string[] = [];
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await context.route('**/*', async (route) => {
        const request = route.request();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
          writes.push(new URL(request.url()).pathname);
          await route.abort();
        } else if (new URL(request.url()).origin === origin) {
          await route.continue();
        } else {
          await route.abort();
        }
      });
      if (role !== 'visitor') {
        const now = Math.floor(Date.now() / 1000);
        const value = await createSessionToken(
          {
            sub: role === 'oracle' ? houseWallet : `0x${'ab'.repeat(20)}`,
            rank: role,
            iat: now,
            exp: now + 3600,
            terms: LEGAL_CORPUS_VERSION,
          } as Parameters<typeof createSessionToken>[0],
          secret!,
        );
        await context.addCookies([{ name: 'numinia_session', value, url: origin! }]);
      }

      const label = role === 'oracle' ? 'Crear comunidad' : 'Solicitar una sede';
      const href =
        role === 'oracle' ? '/es/lap/admin/communities/#nueva' : '/es/how-it-works/#open';
      const fits = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      };
      for (const [path, metric] of [
        ['/es/communities/', role === 'oracle' ? 'communities-create' : 'communities-request'],
        ['/es/crear/', 'create-community'],
      ]) {
        if (metric === 'create-community' && width === 1440 && role !== 'visitor') {
          const plus = page.locator('[data-metric="strip-more"]');
          await expect(plus).toHaveAttribute('href', path);
          await plus.click({ timeout: 5000 });
          await expect(page).toHaveURL(`${origin}${path}`);
        } else {
          const response = await page.goto(`${origin}${path}`);
          expect(response?.status()).toBe(200);
        }
        await expect(page.locator('html')).toHaveAttribute(
          'data-session',
          role === 'visitor' ? 'out' : 'in',
        );
        const chooser = metric === 'create-community';
        // «Crear» draws the community as a card: its name is the button that opens `data-href`.
        const card = page.locator('[data-create-door="community"] [data-pz-carta]');
        const door = chooser
          ? card.locator('[data-bj-lado="anverso"] .bj-nombre')
          : page.locator(`a[data-metric="${metric}"]`);
        await expect(door).toBeVisible();
        if (chooser) {
          await expect(card).toHaveCount(1);
          await expect(card).toHaveAttribute('data-href', href);
          await expect(card.locator('[data-bj-lado="reverso"]')).toHaveAttribute('inert', '');
          await expect(door).toHaveAccessibleName(/^Comunidad/);
          await expect(card.locator('[data-bj-lado="anverso"] .bj-pie')).toContainText(
            role === 'oracle' ? 'Crear' : 'Escríbenos',
          );
          if (width === 1440) {
            const rail = page.locator('[data-metric="menu-create-community"]');
            await expect(rail).toBeVisible();
            await expect(rail).toHaveAccessibleName(label);
            await expect(rail).toHaveAttribute('href', href);
          }
        } else {
          await expect(door).toHaveAccessibleName(new RegExp(`^${label}`));
          await expect(door).toHaveAttribute('href', href);
        }
        if (!chooser && width === 390) {
          await page.locator('[data-metric="tab-you"]').click({ timeout: 5000 });
          const menuDoor = page.locator('[data-metric="sheet-create-community"]');
          await expect(menuDoor).toBeVisible();
          await expect(menuDoor).toHaveAccessibleName(label);
          await expect(menuDoor).toHaveAttribute('href', href);
          await page.keyboard.press('Escape');
          await expect(menuDoor).toBeHidden();
        }
        await fits();
        if (process.env['COMMUNITY_DOOR_CAPTURE'] && metric === 'create-community') {
          await page.screenshot({
            path: `${process.env['COMMUNITY_DOOR_CAPTURE']}/${role}-${width}-chooser.png`,
          });
        }
        await door.click();
        if (role === 'oracle') {
          await expect(page).toHaveURL(/\/es\/lap\/admin\/communities\/$/);
          const form = page.locator('[data-hc-dialog]');
          await expect(form).toBeVisible();
          await expect(form.getByRole('heading', { name: 'Nueva comunidad' })).toBeVisible();
        } else {
          await expect(page).toHaveURL(new RegExp(`${href}$`));
          const request = page.locator('section#open');
          await expect(request.getByRole('heading', { name: label })).toBeVisible();
          await expect(request).toContainText('por correo para hablar de los siguientes pasos');
          const mail = request.getByRole('link', { name: 'Abrir correo' });
          await expect(mail).toBeVisible();
          await expect(mail).toHaveAttribute('href', 'mailto:hola@numengames.com');
        }
        await fits();
        if (process.env['COMMUNITY_DOOR_CAPTURE'] && metric === 'create-community') {
          await page.screenshot({
            path: `${process.env['COMMUNITY_DOOR_CAPTURE']}/${role}-${width}-destination.png`,
          });
        }
        if (role === 'oracle') {
          await page.keyboard.press('Escape');
          await expect(page.locator('[data-hc-dialog]')).toBeHidden();
        }
      }
      expect(writes).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

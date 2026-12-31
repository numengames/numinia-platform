import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSessionToken } from '@numinia/auth';
import { memoryRegistry, registry } from '../auth/registry';
import { verifySession } from '../auth/server';
import { primeRuntimeEnv, resetRuntimeEnvForTests } from '../runtime-env';

const secret = 's'.repeat(40);
const wallet = `0x${'aa'.repeat(20)}`;
vi.mock('../house-data', () => ({ houseOwner: () => ({ wallet, account: 'example' }) }));

beforeEach(() => {
  vi.stubEnv('AUTH_SESSION_SECRET', secret);
  vi.stubEnv('THIRDWEB_SECRET_KEY', 'x'.repeat(40));
  vi.stubEnv('PUBLIC_SOLO_COMMUNITY', 'example');
});
afterEach(() => {
  resetRuntimeEnvForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('never upgrades a missing admin cookie or replaces a revoked cookie via the solo door', async () => {
  const { openDoorSession } = await import('../auth/open-door');
  const desk = memoryRegistry();
  primeRuntimeEnv({
    AUTH_SESSION_SECRET: secret,
    THIRDWEB_SECRET_KEY: 'x'.repeat(40),
    TILL_ACCOUNTS: desk,
  });
  const settings = { settings: async () => ({ off: ['login'] }) } as never;
  const token = await openDoorSession('/', undefined, settings);
  expect(typeof token).toBe('string');
  expect(await openDoorSession('/', token ?? '', settings)).toBeNull();
  const actor = `0x${'bb'.repeat(20)}`;
  await desk.setAccountBlock(wallet, true, actor, 'Test');
  expect((await verifySession(token ?? '')).valid).toBe(false);
  expect(await openDoorSession('/', undefined, settings)).toBeNull();
  await desk.setAccountBlock(wallet, false, actor, 'Test');
  expect((await openDoorSession('/', token ?? '', settings)) === null).toBe(true);
  for (const route of ['/api/auth/logout', '/api/auth/sessions']) {
    expect((await openDoorSession(route, undefined, settings)) === null).toBe(true);
  }
});

it('limits legacy fixture cookies to Playwright loopback children without a binding', async () => {
  const iat = Math.floor(Date.now() / 1000);
  const token = await createSessionToken(
    { sub: wallet, rank: 'oracle', iat, exp: iat + 3600 },
    secret,
  );
  vi.stubEnv('HOST', '127.0.0.1');
  vi.stubEnv('TEST_WORKER_INDEX', undefined);
  expect((await verifySession(token)).valid).toBe(false);
  vi.stubEnv('TEST_WORKER_INDEX', '0');
  expect((await verifySession(token)).valid).toBe(true);
  primeRuntimeEnv({
    DATA_SOURCE: 'fixture',
    HOST: '127.0.0.1',
    TEST_WORKER_INDEX: '0',
    TILL_ACCOUNTS: memoryRegistry(),
  });
  expect((await verifySession(token)).valid).toBe(false);
  resetRuntimeEnvForTests();
  vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' });
  expect((await verifySession(token)).valid).toBe(false);
  expect(() => registry()).toThrow();
  vi.unstubAllGlobals();
  vi.stubEnv('NODE_ENV', 'production');
  expect((await verifySession(token)).valid).toBe(false);
  expect(() => registry()).toThrow();
});

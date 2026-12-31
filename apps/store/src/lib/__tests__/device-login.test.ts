import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createSessionToken } from '@numinia/auth';
import { memoryRegistry } from '../auth/registry';
import { verifySession } from '../auth/server';
import { sessionAsker, sessionAcceptedTerms } from '../auth/session-wallet';
import { LEGAL_CORPUS_VERSION } from '../legal';
import { GET, POST } from '../../pages/api/auth/login';
import { primeRuntimeEnv, resetRuntimeEnvForTests } from '../runtime-env';
import { signLogin, testAccount, type LoginMessageFields } from './test-wallet';

const account = testAccount();
const url = new URL(`https://numinia.com/api/auth/login?address=${account.address}`);
const secret = 'y'.repeat(40);
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 503 })),
  );
  vi.stubEnv('AUTH_SESSION_SECRET', secret);
  vi.stubEnv('THIRDWEB_SECRET_KEY', 'x'.repeat(40));
});
afterEach(() => {
  resetRuntimeEnvForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function signedLogin(waitBeforeSigning = 0) {
  const response = await GET({ url } as never);
  const payload = (await response.json()) as LoginMessageFields;
  if (waitBeforeSigning) vi.advanceTimersByTime(waitBeforeSigning);
  return { ...(await signLogin({ payload, account })), terms: LEGAL_CORPUS_VERSION };
}

async function login(body: unknown, origin = url.origin) {
  const request = new Request(url, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'user-agent': 'Firefox/123 private' },
    body: JSON.stringify(body),
  });
  const set = vi.fn<(name: string, value: string, options: object) => void>();
  const response = await POST({ request, url, cookies: { set }, locals: {} } as never);
  return { response, cookie: set.mock.calls[0] };
}

it('spends a signed nonce only once, after legal acceptance and signature verification', async () => {
  const signed = await signedLogin();
  expect((await login({ ...signed, terms: 'stale' })).response.status).toBe(400);
  expect(
    (await login({ ...signed, signature: (await signedLogin()).signature })).response.status,
  ).toBe(401);
  const pair = await Promise.all([login(signed), login(signed)]);
  expect(pair.map(({ response }) => response.status).sort()).toEqual([200, 401]);
  expect(pair.filter(({ cookie }) => cookie).length).toBe(1);
  const variant = await signLogin({
    account,
    payload: { ...signed.payload, nonce: signed.payload.nonce.replace(/^(n1\.[^.]+\.)/, '$10') },
  });
  expect((await login({ ...signed, ...variant })).response.status).toBe(401);
});

it('keeps the fixed one-hour deadline, including time spent presenting the signature', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const iat = Math.floor(Date.now() / 1000);
  const signed = await signedLogin();
  vi.advanceTimersByTime(60_000);
  const { response, cookie } = await login(signed);
  expect(response.status).toBe(200);
  expect(cookie?.[2]).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 3540,
  });
  const token = cookie?.[1] ?? '';
  vi.setSystemTime((iat + 3599) * 1000);
  expect(await verifySession(token)).toMatchObject({
    valid: true,
    payload: { iat, exp: iat + 3600, sid: expect.stringMatching(/^[a-f0-9]{40}$/) },
  });
  vi.advanceTimersByTime(1000);
  expect((await verifySession(token)).valid).toBe(false);
});

it('counts time waiting before signing against the same deadline as delayed submission', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const iat = Math.floor(Date.now() / 1000);
  const signed = await signedLogin(90_000);
  const { response, cookie } = await login(signed);
  expect(response.status).toBe(200);
  expect(cookie?.[2]).toMatchObject({ maxAge: 3_600 - 90 });
  expect(await verifySession(cookie?.[1] ?? '')).toMatchObject({
    valid: true,
    payload: { iat, exp: iat + 3_600 },
  });
});

it('spends a challenge presented while blocked and never replays it after unblock', async () => {
  const desk = memoryRegistry();
  primeRuntimeEnv({
    AUTH_SESSION_SECRET: secret,
    THIRDWEB_SECRET_KEY: 'x'.repeat(40),
    TILL_ACCOUNTS: desk,
  });
  const wallet = account.address.toLowerCase();
  const actor = `0x${'ab'.repeat(20)}`;
  await desk.setAccountBlock(wallet, true, actor, 'Test');
  const denied = await signedLogin();
  const pending = await signedLogin();
  const result = await login(denied);
  expect(result.response.status).toBe(403);
  expect(result.cookie).toBeUndefined();
  await desk.setAccountBlock(wallet, false, actor, 'Test');
  expect((await login(denied)).response.status).toBe(401);
  // The registry checks the block at opening, not when the challenge was issued.
  const firstUse = await login(pending);
  expect(firstUse.response.status).toBe(200);
  expect((await login(pending)).response.status).toBe(401);
  await desk.setAccountBlock(wallet, false, actor, 'Test');
  expect((await verifySession(firstUse.cookie?.[1] ?? '')).valid).toBe(true);
});

it('uses the service binding even for fixtures, never passing a signature or raw device details', async () => {
  const signed = await signedLogin();
  const [, random, expiry] = signed.payload.nonce.split('.');
  const wallet = account.address.toLowerCase();
  const sid = 'f'.repeat(40);
  const consumeLoginNonce = vi.fn(async () => true);
  const signInPerson = vi.fn(async () => ({ ok: true, person: wallet }));
  const openDeviceSession = vi.fn(async () => sid);
  const validDeviceSession = vi.fn(async () => true);
  primeRuntimeEnv({
    DATA_SOURCE: 'fixture',
    TILL_ACCOUNTS: { consumeLoginNonce, signInPerson, openDeviceSession, validDeviceSession },
  });
  const { cookie, response } = await login(signed);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(consumeLoginNonce).toHaveBeenCalledWith(
    createHash('sha256')
      .update(random ?? '')
      .digest('hex'),
    Math.floor(Number(expiry) / 1000) + 1,
  );
  expect(signInPerson).toHaveBeenCalledExactlyOnceWith('wallet', 'secp256k1', wallet);
  const start = Math.floor((Number(expiry) - 300000) / 1000);
  expect(openDeviceSession).toHaveBeenCalledWith(wallet, 'Firefox', start, start + 3600);
  const token = cookie?.[1];
  expect(await sessionAcceptedTerms(token)).toBe(LEGAL_CORPUS_VERSION);
  expect(validDeviceSession).toHaveBeenCalledWith(wallet, sid);
  validDeviceSession.mockResolvedValue(false);
  expect(await sessionAsker(token)).toBeNull();
  expect(await sessionAcceptedTerms(token)).toBeNull();
  validDeviceSession.mockRejectedValue(new Error('offline'));
  expect(await sessionAsker(token)).toBeNull();
  primeRuntimeEnv({ DATA_SOURCE: 'fixture' });
  expect(await sessionAsker(token)).toBeNull();
});

it('refuses old, future and overlong signed cookies even when the binding says yes', async () => {
  const iat = Math.floor(Date.now() / 1000);
  primeRuntimeEnv({
    AUTH_SESSION_SECRET: secret,
    THIRDWEB_SECRET_KEY: 'x'.repeat(40),
    TILL_ACCOUNTS: { validDeviceSession: async () => true },
  });
  for (const fields of [
    {},
    { sid: 'f'.repeat(40), iat: iat + 60 },
    { sid: 'f'.repeat(40), exp: iat + 3601 },
  ]) {
    const token = await createSessionToken(
      { sub: account.address, rank: 'oracle', iat, exp: iat + 3600, ...fields },
      secret,
    );
    expect(await sessionAsker(token)).toBeNull();
  }
});

it('does not open a session when blocked or when the registry fails', async () => {
  const signed = await signedLogin();
  for (const binding of [
    undefined,
    {},
    ...[null, 'bad'].map((value) => ({
      consumeLoginNonce: async () => true,
      openDeviceSession: async () => value,
    })),
  ]) {
    primeRuntimeEnv({ DATA_SOURCE: 'fixture', TILL_ACCOUNTS: binding });
    const { response, cookie } = await login(signed);
    expect(response.ok).toBe(false);
    expect(cookie).toBeUndefined();
    expect(response.headers.get('cache-control')).toContain('no-store');
  }
});

it('rejects a cookie that expires while waiting for the registry', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const signed = await signedLogin();
  const { cookie } = await login(signed);
  expect(cookie).toBeDefined();
  primeRuntimeEnv({
    TILL_ACCOUNTS: {
      async validDeviceSession() {
        vi.advanceTimersByTime(2000);
        return true;
      },
    },
  });
  vi.advanceTimersByTime(3599000);
  expect((await verifySession(cookie?.[1] ?? '')).valid).toBe(false);
});

it('rejects foreign or missing origins before spending and never caches the challenge or answer', async () => {
  expect((await GET({ url } as never)).headers.get('cache-control')).toContain('no-store');
  const signed = await signedLogin();
  for (const origin of ['', 'null', 'http://numinia.com', 'https://other.invalid']) {
    const { response, cookie } = await login(signed, origin);
    expect(response.status).toBe(403);
    expect(cookie).toBeUndefined();
    expect(response.headers.get('cache-control')).toContain('no-store');
  }
  const { response } = await login(signed);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toContain('no-store');
});

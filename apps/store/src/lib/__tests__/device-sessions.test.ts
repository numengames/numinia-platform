import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { memoryRegistry } from '../auth/registry';
import { issueSession, SESSION_COOKIE, verifySession } from '../auth/server';
import { LEGAL_CORPUS_VERSION } from '../legal';
import { primeRuntimeEnv, resetRuntimeEnvForTests } from '../runtime-env';
import { POST as logout } from '../../pages/api/auth/logout';
import { GET as inspect } from '../../pages/api/auth/session';

const origin = 'https://numinia.com';
const wallet = `0x${'Ab'.repeat(20)}`;
let desk: ReturnType<typeof memoryRegistry>;
beforeEach(() => {
  desk = memoryRegistry();
  primeRuntimeEnv({
    AUTH_SESSION_SECRET: 's'.repeat(40),
    THIRDWEB_SECRET_KEY: 'x'.repeat(40),
    TILL_ACCOUNTS: desk,
  });
});
afterEach(() => {
  resetRuntimeEnvForTests();
});

async function enter(address = wallet): Promise<string> {
  const token = await issueSession(address, LEGAL_CORPUS_VERSION);
  if (!token) throw new Error('Unexpected refusal');
  return token;
}

function context(token: string, body?: unknown, from = origin, path = 'logout') {
  const url = new URL(`/api/auth/${path}`, origin);
  const request = new Request(url, {
    method: body === undefined && path === 'sessions' ? 'GET' : 'POST',
    headers: { origin: from, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const remove = vi.fn();
  const cookies = { get: () => (token ? { value: token } : undefined), delete: remove };
  return { ctx: { request, url, cookies } as never, remove };
}

it('revokes the server session before dropping the cookie; a saved copy stops working', async () => {
  const first = await enter();
  const second = await enter();
  const { ctx, remove } = context(first);
  const response = await logout(ctx);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect((await inspect(ctx)).status).toBe(401);
  expect((await verifySession(second)).valid).toBe(true);
  expect(remove).toHaveBeenCalledWith(SESSION_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
  });
  expect(response.headers.get('cache-control')).toContain('no-store');
});

it('confirms logout without a cookie or after revocation, expiry or a lost response', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const expired = await enter();
    vi.advanceTimersByTime(3_600_000);
    const revoked = await enter();
    expect((await logout(context(revoked).ctx)).status).toBe(200);
    for (const token of ['', expired, revoked]) {
      const { ctx, remove } = context(token);
      const response = await logout(ctx);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true });
      expect(response.headers.get('cache-control')).toContain('no-store');
      expect(remove).toHaveBeenCalledWith(SESSION_COOKIE, expect.objectContaining({ path: '/' }));
    }
  } finally {
    vi.useRealTimers();
  }
});

it('confirms simultaneous logouts when the other request revoked first', async () => {
  const token = await enter();
  const pair = [context(token), context(token)];
  const responses = await Promise.all(pair.map(({ ctx }) => logout(ctx)));
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
  for (const { remove } of pair) expect(remove).toHaveBeenCalledOnce();
  expect((await verifySession(token)).valid).toBe(false);
});

it('returns 503 without cookie deletion if the registry cannot confirm the session state', async () => {
  const token = await enter();
  for (const validDeviceSession of [vi.fn().mockRejectedValue(new Error('offline')), vi.fn()]) {
    const revokeDeviceSession = vi.fn();
    primeRuntimeEnv({ TILL_ACCOUNTS: { ...desk, validDeviceSession, revokeDeviceSession } });
    const { ctx, remove } = context(token);
    const response = await logout(ctx);
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty('ok', true);
    expect(remove).not.toHaveBeenCalled();
    expect(revokeDeviceSession).not.toHaveBeenCalled();
  }
});

it('does not acknowledge logout or drop the cookie on failure, malformed token or foreign origin', async () => {
  const first = await enter();
  for (const { ctx, remove } of [
    context('', undefined, 'https://other.invalid'),
    context('malformed'),
    context(first, undefined, ''),
    context(first, undefined, 'https://other.invalid'),
  ]) {
    expect((await logout(ctx)).ok).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  }
  for (const revokeDeviceSession of [
    async () => false,
    async () => Promise.reject(new Error('offline')),
  ]) {
    primeRuntimeEnv({ TILL_ACCOUNTS: { ...desk, revokeDeviceSession } });
    const { ctx, remove } = context(first);
    const response = await logout(ctx);
    expect(response.status).toBe(503);
    expect(remove).not.toHaveBeenCalled();
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect((await verifySession(first)).valid).toBe(true);
  }
});

const other = `0x${'cd'.repeat(20)}`;

async function devices(token: string, body?: unknown, from = origin) {
  const { GET, POST } = await import('../../pages/api/auth/sessions');
  const { ctx } = context(token, body, from, 'sessions');
  const response = await (body === undefined ? GET : POST)(ctx);
  expect(response.headers.get('cache-control')).toContain('no-store');
  return response;
}

async function list(token: string) {
  const response = await devices(token);
  expect(response.status).toBe(200);
  const body = (await response.json()) as { sessions: { id: string; current: boolean }[] };
  for (const row of body.sessions) {
    expect(row).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{32}$/),
      device: 'Browser',
      issuedAt: expect.any(Number),
      expiresAt: expect.any(Number),
      current: expect.any(Boolean),
    });
  }
  return body.sessions;
}

it('lists only own devices and revokes just one or all others, never the current device by public id', async () => {
  const first = await enter();
  const second = await enter();
  const third = await enter();
  const foreign = await enter(other);
  const rows = await list(first);
  expect(rows).toHaveLength(3);
  expect(rows.filter((row) => row.current)).toHaveLength(1);
  const [outside] = await list(foreign);
  const currentId = rows.find((row) => row.current)?.id;
  for (const target of [currentId, outside?.id, '0'.repeat(32)]) {
    expect((await devices(first, { target, currentId })).status).toBe(400);
  }
  const target = (await list(second)).find((row) => row.current)?.id;
  expect(await (await devices(first, { target, currentId })).json()).toEqual({ ok: true });
  expect((await verifySession(second)).valid).toBe(false);
  expect((await devices(second)).status).toBe(401);
  expect((await devices(second, { target: 'others', currentId: target })).status).toBe(401);
  expect((await verifySession(third)).valid).toBe(true);
  expect((await devices(first, { target: 'others', currentId })).status).toBe(200);
  expect((await verifySession(third)).valid).toBe(false);
  expect((await verifySession(foreign)).valid).toBe(true);
  expect(await list(first)).toEqual(rows.filter((row) => row.current));
  expect((await devices(first, { target: 'others', currentId })).status).toBe(409);
});

it('rejects a stale list after a tab changes account or session, before revoking anything', async () => {
  const original = await enter();
  const currentId = (await list(original)).find((row) => row.current)?.id;
  const replacement = await enter();
  const foreign = await enter(other);
  await enter(other);
  const revoke = vi.spyOn(desk, 'revokeDeviceSession');
  for (const token of [foreign, replacement]) {
    const rows = await list(token);
    for (const target of ['others', rows.find((row) => !row.current)?.id]) {
      expect((await devices(token, { target, currentId })).status).toBe(409);
    }
    expect(await list(token)).toEqual(rows);
  }
  expect(revoke).not.toHaveBeenCalled();
});

it('rejects forged fields, current, sid, empty and cross-origin device requests', async () => {
  const token = await enter();
  const second = await enter();
  const currentId = (await list(token)).find((row) => row.current)?.id;
  for (const body of [
    null,
    {},
    { target: 'others' },
    { target: 'others', currentId: 'a'.repeat(40) },
    { target: 'current', currentId },
    { target: 'a'.repeat(40), currentId },
    { target: 'others', currentId, wallet: other },
  ]) {
    expect((await devices(token, body)).status).toBe(400);
  }
  for (const from of ['', 'https://other.invalid']) {
    expect((await devices(token, { target: 'others', currentId }, from)).status).toBe(403);
  }
  expect((await verifySession(second)).valid).toBe(true);
  expect((await devices('')).status).toBe(401);
});

it('enforces the shared device boundaries before exposing a registry row', async () => {
  const token = await enter();
  const listDeviceSessions = vi.fn();
  primeRuntimeEnv({ TILL_ACCOUNTS: { ...desk, listDeviceSessions } });
  const row = { id: 'a'.repeat(32), issuedAt: 0, expiresAt: 3600, current: true, device: 'A' };
  for (const valid of [
    { ...row, expiresAt: 1 },
    { ...row, device: 'x'.repeat(64) },
  ]) {
    listDeviceSessions.mockResolvedValueOnce([{ ...valid, extra: true }]);
    const response = await devices(token);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sessions: [valid] });
  }
  for (const invalid of [
    { device: '' },
    { device: 'x'.repeat(65) },
    { id: 'a'.repeat(31) },
    { expiresAt: 0 },
    { expiresAt: 3601 },
    { issuedAt: 0.5 },
    { current: 'true' },
  ]) {
    listDeviceSessions.mockResolvedValueOnce([{ ...row, ...invalid }]);
    expect((await devices(token)).status).toBe(503);
  }
});

it('never returns extra RPC fields, broken lists, or success when the registry fails', async () => {
  const token = await enter();
  const issuedAt = Math.floor(Date.now() / 1000);
  const row = {
    id: 'a'.repeat(32),
    issuedAt,
    expiresAt: issuedAt + 3600,
    current: true,
    device: 'Browser',
  };
  const listDeviceSessions = vi.fn();
  const revokeDeviceSession = vi.fn().mockRejectedValue(new Error('offline'));
  primeRuntimeEnv({ TILL_ACCOUNTS: { ...desk, listDeviceSessions, revokeDeviceSession } });
  listDeviceSessions.mockResolvedValueOnce([{ ...row, sid: 'secret', hash: 'private' }]);
  expect(await list(token)).toEqual([row]);
  for (const rows of [
    [],
    [row, row],
    [{ ...row, current: false }],
    [{ ...row, id: 'bad' }],
    null,
  ]) {
    listDeviceSessions.mockResolvedValueOnce(rows);
    expect((await devices(token)).ok).toBe(false);
  }
  listDeviceSessions.mockRejectedValueOnce(new Error('offline'));
  expect((await devices(token)).status).toBe(503);
  const body = { target: 'others', currentId: row.id };
  expect((await devices(token, body)).status).toBe(503);
  expect(revokeDeviceSession).not.toHaveBeenCalled();
  listDeviceSessions.mockResolvedValueOnce([row]);
  expect((await devices(token, body)).status).toBe(503);
  expect(revokeDeviceSession).toHaveBeenCalledOnce();
});

it('marks each session apart, without giving its id away', async () => {
  const read = async (token: string): Promise<{ address: string; mark: string }> =>
    (await inspect(context(token).ctx)).json() as Promise<{ address: string; mark: string }>;
  const [first, second] = [await enter(), await enter()];
  const one = await read(first);
  expect(one.mark).toMatch(/^[0-9a-f]{16}$/);
  expect((await read(first)).mark).toBe(one.mark);
  expect((await read(second)).mark).not.toBe(one.mark);
  const verified = await verifySession(first);
  expect(verified.valid && verified.payload.sid?.includes(one.mark)).toBe(false);
});

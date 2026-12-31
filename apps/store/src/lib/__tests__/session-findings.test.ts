import { createRequestFromNodeRequest } from 'astro/app/node';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionToken } from '@numinia/auth';
import { memoryRegistry } from '../auth/registry';
import { issueSession } from '../auth/server';
import { primeRuntimeEnv, resetRuntimeEnvForTests } from '../runtime-env';

const secret = 's'.repeat(40);
const wallet = `0x${'aa'.repeat(20)}`;
const base = { AUTH_SESSION_SECRET: secret, THIRDWEB_SECRET_KEY: 'x'.repeat(40) };
const origin = 'https://numinia.com';

beforeEach(() => {
  primeRuntimeEnv({ ...base, TILL_ACCOUNTS: memoryRegistry() });
});
afterEach(() => {
  resetRuntimeEnvForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function logout(token: string, url: URL, from: string | null) {
  const { POST } = await import('../../pages/api/auth/logout');
  const request = new Request(url, {
    method: 'POST',
    headers: from === null ? {} : { origin: from },
  });
  const drop = vi.fn();
  const cookies = { get: () => (token ? { value: token } : undefined), delete: drop };
  const response = await POST({ request, url, cookies } as never);
  return { status: response.status, dropped: drop.mock.calls.length };
}

describe('a server with no session registry', () => {
  const url = new URL(`https://numinia.com/api/auth/login?address=${wallet}`);

  beforeEach(() => {
    primeRuntimeEnv(base);
    vi.stubEnv('DEV', false);
  });

  // First in the file: the line is written once per server process.
  it('refuses the challenge saying why, and logs it once', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const { GET } = await import('../../pages/api/auth/login');
    for (let i = 0; i < 2; i += 1) {
      const response = await GET({ url } as never);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: 'Session registry unavailable' });
    }
    const { registry } = await import('../auth/registry');
    expect(() => registry()).toThrow('Session registry unavailable');
    const lines = log.mock.calls.map(([line]) => String(line));
    expect(lines.filter((line) => line.includes('auth_registry_missing'))).toHaveLength(1);
    expect(lines[0]).toContain('TILL_ACCOUNTS');
  });
});

describe('the device list with the till down', () => {
  async function devices(token: string, post: boolean) {
    const route = await import('../../pages/api/auth/sessions');
    const url = new URL('/api/auth/sessions', origin);
    const request = new Request(url, {
      method: post ? 'POST' : 'GET',
      headers: { origin, 'content-type': 'application/json' },
      ...(post ? { body: JSON.stringify({ target: 'others', currentId: 'a'.repeat(32) }) } : {}),
    });
    const cookies = { get: () => ({ value: token }) };
    const response = await (post ? route.POST : route.GET)({ request, url, cookies } as never);
    return response.status;
  }

  it('answers 503 and not 401, whether the call fails, lies or is not there', async () => {
    const token = (await issueSession(wallet, 'terms')) ?? '';
    const down = vi.fn().mockRejectedValue(new Error('offline'));
    for (const binding of [{ validDeviceSession: down }, { validDeviceSession: vi.fn() }, 'none']) {
      resetRuntimeEnvForTests();
      primeRuntimeEnv(binding === 'none' ? base : { ...base, TILL_ACCOUNTS: binding });
      vi.stubEnv('DEV', false);
      expect([await devices(token, false), await devices(token, true)]).toEqual([503, 503]);
    }
  });

  it('still answers 401 to a closed session and to a cookie that is not ours', async () => {
    primeRuntimeEnv({ TILL_ACCOUNTS: { validDeviceSession: async () => false } });
    const token = (await createToken(secret)) ?? '';
    expect(await devices(token, false)).toBe(401);
    expect(await devices(await createToken('z'.repeat(40)), false)).toBe(401);
  });
});

function createToken(key: string): Promise<string> {
  const iat = Math.floor(Date.now() / 1000);
  return createSessionToken(
    { sub: wallet, sid: 'f'.repeat(40), rank: 'nomad', iat, exp: iat + 3600 },
    key,
  );
}

describe('signing out', () => {
  const url = new URL('/api/auth/logout', origin);

  it('clears a cookie signed with a foreign or retired secret', async () => {
    const token = await createToken('z'.repeat(40));
    expect(await logout(token, url, origin)).toEqual({ status: 200, dropped: 1 });
  });

  it('still keeps it on a foreign origin', async () => {
    const token = await createToken('z'.repeat(40));
    expect(await logout(token, url, 'https://other.invalid')).toEqual({ status: 403, dropped: 0 });
  });
});

describe('behind a proxy that ends TLS (the Node server sees plain http)', () => {
  /** The very request @astrojs/node builds when no domain is allowed by name. */
  function seen(headers: Record<string, string>): URL {
    const request = createRequestFromNodeRequest(
      { method: 'POST', url: '/api/auth/logout', headers, socket: {} } as never,
      { skipBody: true, port: 4321 },
    );
    return new URL(request.url);
  }
  const forwarded = {
    host: 'city.example',
    'x-forwarded-proto': 'https',
    'x-forwarded-host': 'city.example',
  };

  it('accepts the configured https address', async () => {
    vi.stubEnv('PUBLIC_SITE_URL', 'https://city.example/');
    const url = seen(forwarded);
    expect(url.origin).toBe('http://localhost:4321');
    expect((await logout('', url, 'https://city.example')).status).toBe(200);
  });

  it('refuses every other origin, whatever the forwarded headers claim', async () => {
    vi.stubEnv('PUBLIC_SITE_URL', 'https://city.example');
    const url = seen({ ...forwarded, 'x-forwarded-host': 'other.invalid' });
    for (const from of [null, 'null', 'https://other.invalid', 'http://city.example']) {
      expect((await logout('', url, from)).status).toBe(403);
    }
  });

  it('refuses without a usable https address configured', async () => {
    for (const site of ['', 'not an address', 'http://city.example']) {
      vi.stubEnv('PUBLIC_SITE_URL', site);
      expect((await logout('', seen(forwarded), 'https://city.example')).status).toBe(403);
    }
  });

  it('adds nothing where the server itself sees https', async () => {
    vi.stubEnv('PUBLIC_SITE_URL', 'https://city.example');
    const url = new URL('/api/auth/logout', origin);
    expect((await logout('', url, 'https://city.example')).status).toBe(403);
  });
});

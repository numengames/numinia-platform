/**
 * The login route end to end with a real wallet: GET hands out the payload
 * the vendor client expects, POST verifies the signature at home, and a bad
 * host, payload or signature is refused. Only the registry and the session
 * issue are stubbed.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_CORPUS_VERSION } from '../legal';
import { signLogin, testAccount, type LoginMessageFields } from './test-wallet';

vi.mock('../auth/registry', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth/registry')>()),
  registry: () => ({
    signInPerson: async (_way: string, _alg: string, person: string) => ({ ok: true, person }),
    openDeviceSession: async () => 'a'.repeat(40),
  }),
  spendLoginNonce: async () => Math.floor(Date.now() / 1000),
}));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('AUTH_SESSION_SECRET', 'y'.repeat(40));
  vi.stubEnv('THIRDWEB_SECRET_KEY', 'x'.repeat(40));
});

function account() {
  return testAccount();
}

async function get(host: string, query: string) {
  const { GET } = await import('../../pages/api/auth/login');
  return (await GET({
    url: new URL(`https://${host}/api/auth/login?${query}`),
  } as never)) as Response;
}

async function post(body: unknown) {
  const { POST } = await import('../../pages/api/auth/login');
  const url = new URL('https://numinia.com/api/auth/login');
  const cookies: string[] = [];
  const response = (await POST({
    request: new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: url.origin },
      body: JSON.stringify(body),
    }),
    url,
    cookies: { set: (name: string, value: string) => cookies.push(`${name}=${value}`) },
    locals: {},
  } as never)) as Response;
  return { response, cookies };
}

describe('wallet sign-in through the route', () => {
  it('signs in a real wallet, once, and refuses what was changed', async () => {
    const wallet = account();
    const res = await get('numinia.com', `address=${wallet.address}&chainId=1`);
    expect(res.status).toBe(200);
    const payload = (await res.json()) as Record<string, unknown>;
    expect(payload).toMatchObject({
      address: wallet.address,
      domain: 'numinia.com',
      chain_id: '1',
    });
    type Vendor = LoginMessageFields;
    const { signature } = await signLogin({
      payload: payload as unknown as Vendor,
      account: wallet,
    });
    const terms = LEGAL_CORPUS_VERSION;

    const ok = await post({ payload, signature, terms });
    expect(ok.response.status).toBe(200);
    expect(ok.cookies).toHaveLength(1);
    expect(ok.cookies[0]).toMatch(/^numinia_session=/);

    for (const bad of [
      { payload: { ...payload, nonce: 'x' }, signature, terms },
      { payload: { ...payload, domain: 'evil.example' }, signature, terms },
      { payload, signature: `0x${'00'.repeat(65)}`, terms },
      { payload: { address: wallet.address }, signature, terms },
    ]) {
      const refused = await post(bad);
      expect(refused.response.status).toBe(401);
      expect(refused.cookies).toEqual([]);
    }
    // Real signatures: slow on a loaded machine.
  }, 30_000);

  it('refuses an unknown host and a missing address', async () => {
    expect((await get('evil.example', 'address=0x1')).status).toBe(400);
    expect((await get('numinia.com', '')).status).toBe(400);
  });

  it('answers not configured without the session secret', async () => {
    vi.stubEnv('AUTH_SESSION_SECRET', '');
    expect((await get('numinia.com', 'address=0x1')).status).toBe(503);
  });
});

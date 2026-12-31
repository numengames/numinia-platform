/**
 * GET /api/community-encounters and a prepared community: through the real
 * loader and real session tokens, it is not there for someone signed out or
 * for a stranger to it, and what its house reads is never cached. Only the
 * register is stubbed (its Markdown is read by the build alone).
 */

import { describe, expect, it, vi } from 'vitest';
import { memoryRegistry } from '../auth/registry';
import { SESSION_COOKIE } from '../auth/server';
import { sessionWallet } from '../auth/session-wallet';
import { primeRuntimeEnv } from '../runtime-env';
import { GET } from '../../pages/api/community-encounters';
import { registeredToken } from './registered-token';

vi.mock('../../components/communities/register', () => {
  const prepared = { id: 'fictitious-prepared', name: 'Fictitious Prepared', visibility: 'house' };
  return {
    REGISTER: [prepared],
    COMMUNITIES: [],
    SOLO_COMMUNITY: null,
    communityRituals: () => [],
  };
});

const SECRET = 'w'.repeat(40);
primeRuntimeEnv({
  THIRDWEB_SECRET_KEY: 'x'.repeat(40),
  AUTH_SESSION_SECRET: SECRET,
  ADMIN_WALLET_ADDRESSES: `0x${'ab'.repeat(20)}`,
  TILL_ACCOUNTS: memoryRegistry(),
});

async function ask(rank?: 'nomad' | 'oracle'): Promise<Response> {
  vi.stubEnv('DATA_SOURCE', 'fixture');
  const now = Math.floor(Date.now() / 1000);
  const sub = `0x${(rank === 'oracle' ? 'ab' : 'ef').repeat(20)}`;
  const token =
    rank === undefined
      ? undefined
      : await registeredToken(
          { sub, rank, iat: now - 60, exp: now + 3_000, terms: 'terms@1.0.0+privacy@1.0.0' },
          SECRET,
        );
  // A live session: a 404 below is about who asks, not about a rejected cookie.
  if (token !== undefined) expect(await sessionWallet(token)).toBe(sub);
  const url = new URL('http://localhost/api/community-encounters?comunidad=fictitious-prepared');
  return GET({
    url,
    cookies: {
      get: (name: string) => (name === SESSION_COOKIE && token ? { value: token } : undefined),
    },
  } as never) as Promise<Response>;
}

describe('GET /api/community-encounters, a prepared community', () => {
  it.each([undefined, 'nomad'] as const)('is not there for %s', async (rank) => {
    const response = await ask(rank);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false });
  });

  it('answers its house, and no cache keeps the answer', async () => {
    const response = await ask('oracle');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
});

import { createSessionToken, type SessionPayload } from '@numinia/auth';

/**
 * Keep arbitrary signed test claims, but exercise the same revocation check as login.
 * A test that primes its own runtime env must bind `TILL_ACCOUNTS: memoryRegistry()`:
 * a primed env is treated as a Worker's, which has no in-memory fallback.
 */
export async function registeredToken(payload: SessionPayload, secret: string): Promise<string> {
  const { registry } = await import('../auth/registry');
  const { sub, iat, exp } = payload;
  const sid = await registry().openDeviceSession(sub.toLowerCase(), 'Test', iat, exp);
  if (!sid) throw new Error('Test session refused');
  return createSessionToken({ ...payload, sid }, secret);
}

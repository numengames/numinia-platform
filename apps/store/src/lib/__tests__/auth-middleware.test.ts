import { beforeEach, expect, it, vi } from 'vitest';
import { doorman, resetRateLimitsForTests } from '../rate-limit';
import { onRequest } from '../../middleware';

vi.mock('astro:middleware', () => ({ defineMiddleware: (fn: unknown) => fn }));
vi.mock('../telemetry', () => ({ logEvent: vi.fn(), capMessage: vi.fn() }));

beforeEach(resetRateLimitsForTests);

it.each([429, 500])('keeps auth failures private even on middleware %i', async (status) => {
  const url = new URL('https://numinia.com/api/auth/sessions');
  const request = new Request(url, { method: 'POST' });
  if (status === 429) {
    for (let i = 0; i < 20; i++) doorman('POST', url.pathname, request.headers);
  }
  const ctx = { url, request, cookies: { get: () => undefined } } as never;
  const result = await onRequest(ctx, async () => {
    throw new Error('test failure');
  });
  if (!(result instanceof Response)) throw new Error('Missing error response');
  expect(result.status).toBe(status);
  expect(result.headers.get('cache-control')).toContain('no-store');
});

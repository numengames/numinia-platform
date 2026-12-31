import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

const original = z.config().jitless;
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  z.config({ jitless: original });
  vi.resetModules();
});

// It must work on a fresh document, independent of load order.
it('loads the device list client without probing for dynamic code', async () => {
  vi.stubEnv('SSR', false);
  const attempts: string[][] = [];
  vi.stubGlobal(
    'Function',
    new Proxy(Function, {
      construct(_target, args: string[]) {
        attempts.push(args);
        throw new EvalError('Dynamic code is not allowed');
      },
    }),
  );
  await import('../device-access-client');
  expect(attempts).toEqual([]);
  // The dependency caches its probe; check the independent setting too.
  expect(z.config().jitless).toBe(true);
});

it('leaves the server configuration as it was', async () => {
  vi.stubEnv('SSR', true);
  await import('../validation');
  expect(z.config().jitless).toBe(original);
});

/** One read of GET /api/saldo per page for the chrome and the panel's frame. */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { forgetSaldoRead, readSaldoOnce, saldoBody, type SaldoHolder } from '../saldo-once';
import { announceSessionChange } from '../session-signal';

const answer = (body: unknown, status = 200): Response =>
  ({ status, text: () => Promise.resolve(JSON.stringify(body)) }) as Response;
const holder = (): SaldoHolder => new EventTarget();

describe('readSaldoOnce', () => {
  it('asks the till once however many read it, and hands each the same answer', async () => {
    const page = holder();
    const fetcher = vi.fn(async () => answer({ accounts: [] }));
    const [first, second] = await Promise.all([
      readSaldoOnce(fetcher, page),
      readSaldoOnce(fetcher, page),
    ]);
    expect(await readSaldoOnce(fetcher, page)).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('/api/saldo', { headers: { accept: 'application/json' } });
    expect(first).toEqual({ status: 200, body: { accounts: [] } });
    expect(second).toBe(first);
  });

  it('asks again after a sign-in or a sign-out: nobody reads the last person', async () => {
    const page = holder();
    const fetcher = vi.fn(async () => answer({}));
    await readSaldoOnce(fetcher, page);
    announceSessionChange(page);
    await readSaldoOnce(fetcher, page);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('can be told to forget, for a retry', async () => {
    const page = holder();
    const fetcher = vi.fn(async () => answer({}));
    await readSaldoOnce(fetcher, page);
    forgetSaldoRead(page);
    await readSaldoOnce(fetcher, page);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('gives a body only for a good answer', () => {
    expect(saldoBody({ status: 200, body: { a: 1 } })).toEqual({ a: 1 });
    expect(saldoBody({ status: 401, body: { error: 'x' } })).toBeNull();
  });

  it.each([401, 503])('hands a %i to who asked and does not keep it', async (status) => {
    const page = holder();
    const text = vi.fn(async () => '{"error":"x"}');
    const fetcher = vi.fn(async () => ({ status, text }) as unknown as Response);
    expect(await readSaldoOnce(fetcher, page)).toEqual({ status, body: { error: 'x' } });
    expect(text).toHaveBeenCalledTimes(1);
    await readSaldoOnce(fetcher, page);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('reads a failed request or an unreadable answer as nothing, and asks again', async () => {
    const page = holder();
    expect(await readSaldoOnce(() => Promise.reject(new Error('offline')), page)).toEqual({
      status: 0,
      body: null,
    });
    const notJson = { status: 200, text: async () => '<html>' } as Response;
    expect(await readSaldoOnce(async () => notJson, page)).toEqual({ status: 200, body: null });
    const fetcher = vi.fn(async () => answer({}));
    await readSaldoOnce(fetcher, page);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('keeps the read on the window when no holder is given', async () => {
    vi.stubGlobal('window', new EventTarget());
    const fetcher = vi.fn(async () => answer({}));
    await readSaldoOnce(fetcher);
    await readSaldoOnce(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    forgetSaldoRead();
    vi.unstubAllGlobals();
  });

  it.each([
    'components/chrome/PlaceStrip.astro',
    'components/chrome/PlaceMenu.astro',
    'components/panel/PanelFrame.tsx',
    'scripts/own-communities.ts',
  ])('%s reads through it', (file) => {
    const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
    expect(source).toContain('readSaldoOnce(');
    expect(source).not.toMatch(/(fetch|json|bodyOf)\('\/api\/saldo'/);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { readSaldoOnce, type SaldoHolder } from '../saldo-once';

const answer = (body: unknown, ok = true): Response =>
  ({ ok, text: () => Promise.resolve(JSON.stringify(body)) }) as Response;

describe('readSaldoOnce', () => {
  it('asks the till once however many scripts read it, and hands each the same body', async () => {
    const holder: SaldoHolder = {};
    const fetcher = vi.fn(() => Promise.resolve(answer({ accounts: [] })));
    const [first, second] = await Promise.all([
      readSaldoOnce(fetcher, holder),
      readSaldoOnce(fetcher, holder),
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('/api/saldo', { headers: { accept: 'application/json' } });
    expect(first).toEqual({ accounts: [] });
    expect(second).toBe(first);
  });

  it('reads a refusal as nothing', async () => {
    expect(
      await readSaldoOnce(() => Promise.resolve(answer({ error: 'x' }, false)), {}),
    ).toBeNull();
  });

  it('reads a failed request as nothing', async () => {
    expect(await readSaldoOnce(() => Promise.reject(new Error('offline')), {})).toBeNull();
  });

  it('reads an answer that is not JSON as nothing', async () => {
    const notJson = { ok: true, text: () => Promise.resolve('<html>') } as Response;
    expect(await readSaldoOnce(() => Promise.resolve(notJson), {})).toBeNull();
  });

  it('reads a refusal to its end, so its request closes', async () => {
    const text = vi.fn(() => Promise.resolve('{"error":"x"}'));
    const refused = { ok: false, text } as unknown as Response;
    expect(await readSaldoOnce(() => Promise.resolve(refused), {})).toBeNull();
    expect(text).toHaveBeenCalledTimes(1);
  });

  it('keeps the read on the page when no holder is given', async () => {
    const fetcher = vi.fn(() => Promise.resolve(answer({ accounts: ['x'] })));
    const first = await readSaldoOnce(fetcher);
    const second = await readSaldoOnce(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });
});

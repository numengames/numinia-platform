/**
 * The Settings control that asks to erase personal data: nothing is sent
 * without the typed word, and only a 202 counts as recorded.
 */

import { describe, expect, it, vi } from 'vitest';
import { erasureOffered, wireErasure } from '../erasure-client';

function scene(typed: string | null, reply: () => Promise<Response>) {
  let listener: () => Promise<void> = async () => {};
  const button = {
    disabled: false,
    dataset: { confirm: 'sure?', pending: 'recorded', failure: 'failed' } as Record<string, string>,
    addEventListener: (_type: 'click', added: () => Promise<void>) => {
      listener = added;
    },
  };
  const status = { textContent: 'old' as string | null };
  const ask = vi.fn((_message: string) => typed);
  const fetcher = vi.fn((_url: string, _init: RequestInit) => reply());
  wireErasure(button, status, ask, fetcher);
  return { button, status, ask, fetcher, click: () => listener() };
}

describe('asking to erase personal data', () => {
  it('sends nothing unless DELETE is typed', async () => {
    for (const typed of [null, '', 'delete']) {
      const page = scene(typed, async () => new Response(null, { status: 202 }));
      await page.click();
      expect(page.ask).toHaveBeenCalledWith('sure?');
      expect(page.fetcher).not.toHaveBeenCalled();
      expect(page.status.textContent).toBe('old');
    }
  });

  it('posts the confirmation and says it is recorded', async () => {
    const page = scene('DELETE', async () => new Response(null, { status: 202 }));
    await page.click();
    expect(page.fetcher).toHaveBeenCalledWith('/api/personal-data', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    expect(page.status.textContent).toBe('recorded');
    expect(page.button.disabled).toBe(true);
  });

  it('says so and lets you retry when it is not confirmed', async () => {
    for (const reply of [
      async () => new Response(null, { status: 200 }),
      async () => new Response(null, { status: 502 }),
      async (): Promise<Response> => Promise.reject(new Error('offline')),
    ]) {
      const page = scene('DELETE', reply);
      await page.click();
      expect(page.status.textContent).toBe('failed');
      expect(page.button.disabled).toBe(false);
    }
  });

  it('asks and answers with blanks when the button carries no words', async () => {
    for (const status of [202, 500]) {
      const page = scene('DELETE', async () => new Response(null, { status }));
      page.button.dataset = {};
      await page.click();
      expect(page.ask).toHaveBeenCalledWith('');
      expect(page.status.textContent).toBe('');
    }
  });

  it('does nothing on a page without the control', () => {
    const fetcher = vi.fn();
    expect(() => wireErasure(null, null, () => null, fetcher)).not.toThrow();
  });
});

it('offers the deletion only on a plain yes from the site', async () => {
  const yes = vi.fn(async (_url: string) => Response.json({ open: true }));
  expect(await erasureOffered(yes)).toBe(true);
  expect(yes).toHaveBeenCalledWith('/api/personal-data/erasure');
  for (const reply of [
    async () => Response.json({ open: false }),
    async () => Response.json({ open: 'yes' }),
    async () => Response.json(null),
    async () => new Response('{"open":true}', { status: 503 }),
    async () => new Response('<html>'),
    async (): Promise<Response> => Promise.reject(new Error('offline')),
  ])
    expect(await erasureOffered(reply)).toBe(false);
});

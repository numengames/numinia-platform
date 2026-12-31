import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { confirmSignOut } from '../sign-out';

const island = readFileSync(
  new URL('../../components/auth/LoginSpike.tsx', import.meta.url),
  'utf8',
);

describe('confirmSignOut', () => {
  it('is confirmed only by a successful answer to the logout POST', async () => {
    const send = vi.fn(async () => Response.json({ ok: true }));
    await expect(confirmSignOut(send)).resolves.toBe(true);
    expect(send).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' });
  });

  it.each([403, 500, 503])('is not confirmed by a %i', async (status) => {
    const send = async () => new Response('no', { status });
    await expect(confirmSignOut(send)).resolves.toBe(false);
  });

  it('is not confirmed when the request never arrives', async () => {
    const send = async (): Promise<Response> => {
      throw new TypeError('offline');
    };
    await expect(confirmSignOut(send)).resolves.toBe(false);
  });

  it('uses the browser fetch when none is given', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 502 }));
    await expect(confirmSignOut()).resolves.toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('the sign-in island on an unconfirmed logout', () => {
  it('asks for the confirmation, says when there is none and goes home only with it', () => {
    expect(island).toContain('await confirmSignOut()');
    expect(island).toContain('<p role="alert">{copy.logoutFailed}</p>');
    expect(island).not.toContain('/api/auth/logout');
    expect(island).toContain('if (confirmed) window.location.replace(homeHref);');
  });
});

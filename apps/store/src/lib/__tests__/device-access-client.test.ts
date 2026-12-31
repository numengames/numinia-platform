import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEVICE_UI } from '../../i18n/device-access';
import { SIGN_IN_UI } from '../../i18n/sign-in';
import * as access from '../device-access-client';

const current = {
  id: 'a'.repeat(32),
  device: 'Desktop',
  issuedAt: 1800000000,
  expiresAt: 1800003600,
  current: true,
};
const other = { ...current, id: 'b'.repeat(32), device: 'Tablet', current: false };
const request = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
  request.mockReset();
});

describe('device access messages', () => {
  it.each([
    ['es', 'Solicitud de firma', 'no se renueva'],
    ['en', 'Signature requested', 'do not renew'],
    ['pt-br', 'Solicitação de assinatura', 'não se renova'],
    ['ja', '署名のリクエスト', '自動延長はありません'],
    ['ko', '서명 요청', '자동으로 연장되지 않습니다'],
  ] as const)(
    'describes the request time and the fixed lifetime in %s',
    (locale, start, renewal) => {
      const words = DEVICE_UI[locale];
      expect(words.started).toBe(start);
      expect(words.lifetime).toMatch(/hora|hour|1/);
      expect(words.lifetime.toLowerCase()).toContain(renewal);
      expect(SIGN_IN_UI[locale].logoutFailed).toBeTruthy();
    },
  );
});

describe('device list', () => {
  it('reads only public session data, uncached, and preserves the current device', async () => {
    vi.stubGlobal('fetch', request);
    request.mockResolvedValueOnce(
      Response.json({ sessions: [other, { ...current, sid: 'private' }] }),
    );
    await expect(access.listDevices()).resolves.toEqual([other, current]);
    expect(request).toHaveBeenCalledWith(
      '/api/auth/sessions',
      expect.objectContaining({ cache: 'no-store', credentials: 'same-origin' }),
    );
  });

  it('rejects a session extended beyond one hour even by one second', async () => {
    vi.stubGlobal('fetch', request);
    request.mockResolvedValueOnce(
      Response.json({ sessions: [{ ...current, expiresAt: current.expiresAt + 1 }] }),
    );
    await expect(access.listDevices()).rejects.toThrow();
  });

  it('rejects invalid or ambiguous lists and failed reads', async () => {
    vi.stubGlobal('fetch', request);
    for (const sessions of [
      [],
      [other],
      [current, current],
      [current, { ...other, current: true }],
      [current, { ...other, id: current.id }],
      [{ ...current, id: 'a'.repeat(40) }],
      [{ ...current, expiresAt: current.issuedAt }],
      [{ ...current, device: 'x'.repeat(65) }],
      [{ ...current, expiresAt: Number.MAX_SAFE_INTEGER }],
      null,
    ]) {
      request.mockResolvedValueOnce(Response.json({ sessions }));
      await expect(access.listDevices()).rejects.toThrow();
    }
    request.mockResolvedValueOnce(Response.json({ sessions: [current] }, { status: 401 }));
    await expect(access.listDevices()).rejects.toThrow();
  });
});

describe('other devices', () => {
  it('only closes a selected public id or all other sessions', async () => {
    vi.stubGlobal('fetch', request);
    for (const target of [other, 'others'] as const) {
      request.mockResolvedValueOnce(Response.json({ ok: true }));
      await access.revokeDevice(target, current.id);
      expect(request).toHaveBeenLastCalledWith(
        '/api/auth/sessions',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: target === 'others' ? target : target.id,
            currentId: current.id,
          }),
        }),
      );
    }
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([401, 409])(
    'distinguishes stale views (%i) without retrying or replacing the id',
    async (status) => {
      vi.stubGlobal('fetch', request);
      request.mockResolvedValueOnce(new Response(null, { status }));
      await expect(access.revokeDevice('others', current.id)).rejects.toBeInstanceOf(
        access.StaleSession,
      );
      expect(request).toHaveBeenCalledOnce();
    },
  );

  it('refuses the current device and arbitrary identifiers before sending', async () => {
    vi.stubGlobal('fetch', request);
    for (const target of [current, { ...other, id: 'others' }, { ...other, id: 'b'.repeat(40) }]) {
      await expect(access.revokeDevice(target, current.id)).rejects.toThrow();
    }
    await expect(access.revokeDevice(other, other.id)).rejects.toThrow();
    await expect(access.revokeDevice('others', 'b'.repeat(40))).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValueOnce(Response.json({ ok: false }, { status: 403 }));
    await expect(access.revokeDevice(other, current.id)).rejects.toThrow('Change not confirmed');
  });
});

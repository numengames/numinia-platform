import { afterEach, describe, expect, it, vi } from 'vitest';
import { houseAuth } from '../../components/auth/house-auth';
import { wakeOtherTabs } from '../session-channel';

const request = vi.fn<typeof fetch>();
afterEach(() => {
  vi.unstubAllGlobals();
  request.mockReset();
});

describe('current device logout', () => {
  it('sends only an invalidation after confirmed account changes', async () => {
    const channel = { postMessage: vi.fn(), close: vi.fn() };
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        constructor() {
          return channel;
        }
      },
    );
    vi.stubGlobal('fetch', request);
    const auth = houseAuth({ session: vi.fn(), onSignedIn: vi.fn(), onSignedOut: vi.fn() });
    request.mockResolvedValueOnce(Response.json({ ok: false }, { status: 503 }));
    await expect(auth.doLogout()).rejects.toThrow();
    expect(channel.postMessage).not.toHaveBeenCalled();
    request.mockResolvedValueOnce(Response.json({ ok: true }));
    await auth.doLogin({ payload: {}, signature: 'fixture' });
    request.mockResolvedValueOnce(Response.json({ ok: true }));
    await auth.doLogout();
    expect(channel.postMessage.mock.calls).toEqual([[null], [null]]);
    expect(channel.close).toHaveBeenCalledTimes(2);
  });

  it('still confirms logout when cross-tab notifications are unavailable', async () => {
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('BroadcastChannel', undefined);
    const onSignedOut = vi.fn();
    const auth = houseAuth({ session: vi.fn(), onSignedIn: vi.fn(), onSignedOut });
    request.mockResolvedValueOnce(Response.json({ ok: true }));
    await auth.doLogout();
    expect(onSignedOut).toHaveBeenCalledOnce();
  });

  it('announces nothing the server did not confirm', async () => {
    vi.stubGlobal('fetch', request);
    const onSignedOut = vi.fn();
    const auth = houseAuth({ session: vi.fn(), onSignedIn: vi.fn(), onSignedOut });
    request.mockRejectedValueOnce(new Error('offline'));
    await expect(auth.doLogout()).rejects.toThrow();
    expect(onSignedOut).not.toHaveBeenCalled();
  });
});

describe('whether the wallet holds the session', () => {
  it('is so for its own address or a person number, and never when signed out', async () => {
    const address = `0x${'Ab'.repeat(20)}`;
    const asked = async (view: object) =>
      houseAuth({
        session: async () => ({ fresh: async () => view }) as never,
        onSignedIn: vi.fn(),
        onSignedOut: vi.fn(),
      }).isLoggedIn(address);
    expect(await asked({ status: 'in', address: address.toLowerCase() })).toBe(true);
    expect(await asked({ status: 'in', address: `per_${'0a'.repeat(16)}` })).toBe(true);
    expect(await asked({ status: 'in', address: `0x${'cd'.repeat(20)}` })).toBe(false);
    expect(await asked({ status: 'out' })).toBe(false);
  });
});

describe('the other tabs', () => {
  it('are woken once, with nothing about the person, and the channel is closed', () => {
    const post = vi.fn();
    const close = vi.fn();
    const names: string[] = [];
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        postMessage = post;
        close = close;
        constructor(name: string) {
          names.push(name);
        }
      },
    );
    wakeOtherTabs();
    expect(names).toEqual(['numinia:session']);
    expect(post).toHaveBeenCalledExactlyOnceWith(null);
    expect(close).toHaveBeenCalledOnce();
  });

  it('are left alone where the browser has no channel', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    expect(() => wakeOtherTabs()).not.toThrow();
  });
});

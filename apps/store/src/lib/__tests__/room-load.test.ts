/**
 * The rooms of a community follow the register live: a born community has its
 * rooms, a retired or closed one none, and a till that cannot be read is a 503,
 * never a 404.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Community } from '../communities';
import { loadBornPage } from '../../components/communities/born-load';
import {
  bringsSession,
  closedRoom,
  loadRoom,
  publishedRoom,
} from '../../components/communities/room-load';

const state = vi.hoisted(() => ({
  read: { ok: true, communities: [] as { id: string }[] } as
    { ok: true; communities: { id: string }[] } | { ok: false; response: Response },
  reads: 0,
}));

vi.mock('../../components/communities/catalogue', () => ({
  requestCommunities: async () => {
    state.reads += 1;
    return state.read;
  },
  publicCommunities: async () => state.read,
}));
vi.mock('../../components/communities/register', () => ({
  COMMUNITIES: [{ id: 'numen-games' }],
  REGISTER: [],
}));

const request = new Request('https://example.test/communities/born/inventario/');
const paths = (communities: readonly Community[]) =>
  communities.map(({ id }) => ({ params: { id, piece: 'lamp' }, props: { piece: 'lamp' } }));
const ask = (id: string, piece = 'lamp') =>
  loadRoom({ params: { id, piece }, request, response: { headers: new Headers() } }, paths);
const status = (found: unknown) => (found instanceof Response ? found.status : 200);

beforeEach(() => {
  state.read = { ok: true, communities: [{ id: 'born' }] };
  state.reads = 0;
});

describe('rooms of a community', () => {
  it('opens the room of a community born after the build, with one read', async () => {
    expect(await ask('born')).toMatchObject({ community: { id: 'born' }, piece: 'lamp' });
    expect(state.reads).toBe(1);
  });

  it('is a 404 for a retired or closed community and for a piece that is not there', async () => {
    expect(status(await ask('retired'))).toBe(404);
    expect(status(await ask('born', 'nothing'))).toBe(404);
    expect(status(await publishedRoom('Not an id', request))).toBe(404);
  });

  it('is a 503 nobody keeps when the till cannot be read', async () => {
    state.read = { ok: false, response: new Response(null, { status: 502 }) };
    const found = await publishedRoom('born', request);
    expect(status(found)).toBe(503);
    expect((found as Response).headers.get('cache-control')).toBe('no-store');
  });
});

describe('what a shared cache may keep', () => {
  const signed = new Request(request.url, { headers: { cookie: 'a=1; numinia_session=token' } });
  const other = new Request(request.url, { headers: { cookie: 'not_numinia_session=1' } });
  const kept = async (asked: Request) => {
    const response = { headers: new Headers() };
    await loadRoom({ params: { id: 'born', piece: 'lamp' }, request: asked, response }, paths);
    return response.headers.get('cache-control');
  };

  it('is a room for a visitor, never one answered to a session', async () => {
    expect(await kept(request)).toBe('public, max-age=60');
    expect(await kept(other)).toBe('public, max-age=60');
    expect(await kept(signed)).toBe('private, no-store');
  });

  it('tells a session cookie from any other', () => {
    expect([request, other, signed].map(bringsSession)).toEqual([false, false, true]);
  });

  it('is the cover for a visitor, never one answered to a session', async () => {
    const cover = async (session?: string, asked?: Request) =>
      (await loadBornPage('born', session, asked)).cache;
    expect(await cover(undefined, request)).toBe('public, max-age=60');
    expect(await cover(undefined, signed)).toBe('private, no-store');
    expect(await cover('token')).toBe('private, no-store');
  });
});

describe('a room with its own loader', () => {
  it('is closed by the register, and only an unread till lets a filed one through', async () => {
    expect(await closedRoom('born', request)).toBeUndefined();
    expect(status(await closedRoom('retired', request))).toBe(404);
    state.read = { ok: false, response: new Response(null, { status: 502 }) };
    expect(status(await closedRoom('born', request))).toBe(503);
  });
});

describe('the house', () => {
  it('keeps its filed face while the till is away: it cannot be closed', async () => {
    state.read = { ok: false, response: new Response(null, { status: 502 }) };
    expect(await publishedRoom('numen-games', request)).toMatchObject({ id: 'numen-games' });
    expect((await loadBornPage('numen-games', undefined, request)).status).toBe(200);
  });
});

describe('the cover', () => {
  it('serves every live community, 404s a retired one and 503s an unread till', async () => {
    expect((await loadBornPage('born', undefined, request)).status).toBe(200);
    expect((await loadBornPage('retired', undefined, request)).status).toBe(404);
    expect((await loadBornPage('born/x', undefined, request)).status).toBe(404);
    state.read = { ok: false, response: new Response(null, { status: 502 }) };
    expect((await loadBornPage('born', undefined, request)).status).toBe(503);
  });
});

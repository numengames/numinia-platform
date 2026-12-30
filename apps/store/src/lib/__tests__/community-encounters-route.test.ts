/**
 * GET /api/community-encounters: one community's encounters of this moment,
 * upcoming and held, so the panel and the community's cover count what its
 * calendar lists. The loader is stubbed (it reads the register's Markdown,
 * which only the build does); the browser test walks the real one.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE } from '../auth/server';
import { GET } from '../../pages/api/community-encounters';

const load = vi.hoisted(() => vi.fn());
vi.mock('../../components/communities/community-calendar-load', () => ({
  loadCommunityCalendar: load,
}));

const ritual = (id: string, start: string, status: 'upcoming' | 'held') => ({
  id,
  community: 'numen-games',
  title: { es: `Encuentro ${id}`, en: `Gathering ${id}` },
  where: { es: 'Sala', en: 'Room' },
  start,
  end: start,
  allDay: false,
  mode: 'online',
  status,
});

const community = { id: 'numen-games', name: 'Numen Games' };

function ask(query: string, session?: string) {
  const url = new URL(`http://localhost/api/community-encounters${query}`);
  return GET({
    url,
    cookies: {
      get: (name: string) => (name === SESSION_COOKIE && session ? { value: session } : undefined),
    },
  } as never) as Promise<Response>;
}

beforeEach(() => {
  load.mockReset();
  load.mockResolvedValue({
    status: 200,
    community,
    rituals: [
      ritual('file-past', '2026-01-10T18:00:00Z', 'held'),
      ritual('rit_ahead', '2027-02-10T18:00:00Z', 'upcoming'),
    ],
    cache: 'public, max-age=60',
    prepared: false,
  });
});

describe('GET /api/community-encounters', () => {
  it('lists what the community calendar lists, upcoming and held, in the asked language', async () => {
    const response = await ask('?comunidad=numen-games&locale=es', 'a-session');
    expect(load).toHaveBeenCalledWith('numen-games', 'a-session');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    const body = (await response.json()) as {
      community: { id: string; href: string };
      upcoming: { id: string; title: string; href: string }[];
      held: { id: string }[];
    };
    expect(body.community).toMatchObject({
      id: 'numen-games',
      href: '/es/communities/numen-games/',
    });
    expect(body.upcoming).toMatchObject([
      { id: 'rit_ahead', title: 'Encuentro rit_ahead', href: '/es/rituals/rit_ahead/' },
    ]);
    expect(body.held.map((row) => row.id)).toEqual(['file-past']);
  });

  it('answers in English when the language is missing or unknown', async () => {
    const response = await ask('?comunidad=numen-games&locale=xx');
    const body = (await response.json()) as { community: { href: string } };
    expect(body.community.href).toBe('/communities/numen-games/');
  });

  it('passes on the loader’s refusal', async () => {
    load.mockResolvedValue({ status: 404, cache: 'public, max-age=10' });
    const response = await ask('');
    expect(load).toHaveBeenCalledWith(undefined, undefined);
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('public, max-age=10');
    expect(await response.json()).toEqual({ ok: false });
  });
});

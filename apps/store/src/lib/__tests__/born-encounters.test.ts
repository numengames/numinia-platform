/**
 * What hangs from an encounter of a community born on the site: its page's
 * loader, its .ics and «Me apunto». Each asks which communities are public
 * now, not the compiled register alone.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadTillRitual } from '../../components/communities/till-ritual-load';
import { GET as rsvp } from '../../pages/api/rsvp';
import { GET as ics } from '../../pages/rituals/[id].ics';

const ID = 'rit_0123456789abcdef';
const state = vi.hoisted(() => ({ published: true }));

vi.mock('../../components/communities/register', () => ({
  REGISTER: [],
  COMMUNITIES: [],
  SOLO_COMMUNITY: null,
  rituals: () => [],
  communityRituals: () => [],
}));
vi.mock('../env', () => ({
  siteOrigin: () => 'https://numinia.test',
  env: { publicSiteUrl: 'https://numinia.test' },
}));
vi.mock('../auth/session-wallet', () => ({
  sessionAsker: async () => ({ wallet: `0x${'ab'.repeat(20)}`, house: false }),
}));
vi.mock('../rsvp-source', async (original) => ({
  ...(await original<typeof import('../rsvp-source')>()),
  rsvpsFrom: () => ({
    myRsvps: async () => ({ ok: true, ritualIds: [] }),
    rsvpCounts: async () => ({ ok: true, counts: {} }),
  }),
}));
vi.mock('../accounts-source', () => {
  const row = {
    id: 'rit_0123456789abcdef',
    communityId: 'born-club',
    title: 'Meeting',
    start: '2031-02-01',
    end: '2031-02-01',
    allDay: true,
    mode: 'online',
    where: 'Lab',
    note: null,
    worldId: null,
    createdBy: `0x${'ab'.repeat(20)}`,
    createdAt: '2026-12-19T10:00:00.000Z',
    cancelledAt: null,
  };
  const card = () => ({
    communityId: 'born-club',
    name: 'Born Club',
    kind: { es: 'Club', en: 'Club' },
    summary: { es: 'Resumen', en: 'Summary' },
    places: ['online'],
    links: [],
    published: state.published,
    editedBy: row.createdBy,
    editedAt: row.createdAt,
  });
  return {
    accountsFrom: () => ({
      ritual: async () => ({ ok: true, ritual: row }),
      ritualsOf: async () => ({ ok: true, rituals: [row] }),
      closures: async () => ({ ok: true, closures: [] }),
      communityCards: async (house: boolean) => ({
        ok: true,
        cards: house || state.published ? [card()] : [],
      }),
    }),
  };
});

type Context = Parameters<typeof ics>[0];
const calendar = () => ics({ params: { id: ID } } as unknown as Context);
const going = () => {
  const url = new URL(`https://numinia.test/api/rsvp?ids=${ID}`);
  return rsvp({
    url,
    request: new Request(url),
    cookies: { get: () => ({ value: 'session' }) },
  } as unknown as Context);
};

describe('an encounter of a community born on the site', () => {
  beforeEach(() => {
    state.published = true;
  });

  it('has its page, its calendar file and «Me apunto»', async () => {
    const load = await loadTillRitual(ID, new Request(`https://numinia.test/rituals/${ID}/`));
    expect(load.status).toBe(200);
    if (load.status === 200) expect(load.community.name).toBe('Born Club');
    const file = (await calendar()) as Response;
    expect(file.status).toBe(200);
    expect(await file.text()).toContain('Born Club');
    expect(((await going()) as Response).status).toBe(200);
  });

  it('has none of them while the community is not published', async () => {
    state.published = false;
    expect(
      (await loadTillRitual(ID, new Request(`https://numinia.test/rituals/${ID}/`))).status,
    ).toBe(404);
    expect(((await calendar()) as Response).status).toBe(404);
    expect(((await going()) as Response).status).toBe(400);
  });
});

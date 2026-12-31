/**
 * The calendar file of one encounter kept in a file: served only while its
 * community is public now, as the live calendar does. A community withdrawn
 * by its card, or closed, has none; cards that cannot be read answer 502.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import { GET } from '../../pages/rituals/[id].ics';
import type { AccountDesk } from '../accounts';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';

const shared = vi.hoisted(() => ({ desk: null as unknown }));
// The real register reads markdown, which this runner does not parse.
vi.mock('../../components/communities/register', async () => {
  const { parseCommunity, parseRitual } = await import('../communities');
  const filed = parseCommunity('vic', {
    name: 'File name',
    kind: { en: 'Community', es: 'Comunidad' },
    places: ['madrid'],
    summary: { en: 'File summary', es: 'Resumen de archivo' },
    links: [],
    visibility: 'public',
  });
  const night = parseRitual('filed-night', {
    community: 'vic',
    title: { en: 'Filed night', es: 'Noche de archivo' },
    start: '2031-02-01',
    mode: 'online',
    where: { en: 'Lab', es: 'Lab' },
  });
  return {
    REGISTER: [filed],
    COMMUNITIES: [filed],
    SOLO_COMMUNITY: null,
    rituals: () => [],
    communityRituals: (_now?: Date, among: readonly { id: string }[] = [filed]) =>
      among.some((community) => community.id === 'vic') ? [night] : [],
  };
});
vi.mock('../env', () => ({ siteOrigin: () => 'https://numinia.test' }));
vi.mock('../accounts-source', async (original) => ({
  ...(await original<typeof import('../accounts-source')>()),
  accountsFrom: () => shared.desk,
}));

const HOUSE = `0x${'99'.repeat(20)}`;
const seed = deskSeed as unknown as AccountsSeed;

async function carded(published: boolean): Promise<AccountDesk> {
  const desk = createAccountsFixtureDesk(seed, () => new Date());
  await desk.appointStandIn(HOUSE, true, 'vic', HOUSE, 'Vic');
  const saved = await desk.putCommunityCard(HOUSE, true, {
    communityId: 'vic',
    name: 'Card name',
    kind: { en: 'Club', es: 'Club' },
    summary: { en: 'Card summary', es: 'Resumen de la ficha' },
    places: ['online'],
    links: [],
    published,
  });
  if (!saved.ok) throw new Error('card');
  return desk;
}

const file = async (id = 'filed-night'): Promise<Response> =>
  (await GET({ params: { id } } as unknown as Parameters<typeof GET>[0])) as Response;

const down = async (): Promise<never> => {
  throw new Error('down');
};

describe('the calendar file of an encounter kept in a file', () => {
  beforeEach(async () => {
    shared.desk = await carded(true);
  });

  it('is served while its community is public, under the name of its card', async () => {
    const out = await file();
    expect(out.status).toBe(200);
    expect(out.headers.get('cache-control')).toBe('no-store');
    const text = await out.text();
    expect(text).toContain('Filed night');
    expect(text).toContain('Card name');
  });

  it('is served from the files alone without a till', async () => {
    shared.desk = null;
    expect((await file()).status).toBe(200);
  });

  it('is gone when its card withdraws the community', async () => {
    shared.desk = await carded(false);
    const out = await file();
    expect(out.status).toBe(404);
    expect(out.headers.get('cache-control')).toBe('no-store');
  });

  it('is gone when the community is closed', async () => {
    const desk = shared.desk as AccountDesk;
    expect((await desk.closeCommunity(HOUSE, 'vic', true)).ok).toBe(true);
    expect((await file()).status).toBe(404);
  });

  it.each([
    ['the cards cannot be read', { communityCards: down }],
    ['the till refuses the cards', { communityCards: async () => ({ ok: false, problems: [] }) }],
    ['the closures cannot be read', { closures: down }],
  ])('answers 502, never cached, when %s', async (_, broken) => {
    shared.desk = { ...(shared.desk as AccountDesk), ...broken };
    const out = await file();
    expect(out.status).toBe(502);
    expect(out.headers.get('cache-control')).toBe('no-store');
  });

  it('answers 502 for an encounter of the till too when the cards cannot be read', async () => {
    const desk = shared.desk as AccountDesk;
    const made = await desk.createRitual(
      HOUSE,
      {
        communityId: 'vic',
        title: 'Till night',
        start: '2031-02-01',
        end: null,
        mode: 'online',
        where: 'Lab',
        note: null,
        worldId: null,
      },
      true,
    );
    if (!made.ok) throw new Error('ritual');
    shared.desk = { ...desk, communityCards: down };
    expect((await file(made.ritual.id)).status).toBe(502);
  });
});

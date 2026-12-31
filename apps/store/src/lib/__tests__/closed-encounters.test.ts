/**
 * The filed encounters of a retired or closed community: no page, no «Me
 * apunto». The yearly anniversaries of a community born on the site have both.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import { filedEncounter } from '../../components/communities/catalogue';
import { POST } from '../../pages/api/rsvp';
import type { AccountDesk } from '../accounts';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';

const shared = vi.hoisted(() => ({ desk: null as unknown }));
// The real register reads markdown, which this runner does not parse.
vi.mock('../../components/communities/register', async () => {
  const { parseCommunity, parseRitual, withAnniversaries } = await import('../communities');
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
    rituals: () => [night],
    communityRituals: (_now: Date, among: readonly (typeof filed)[]) =>
      withAnniversaries(among.some(({ id }) => id === 'vic') ? [night] : [], among, 'own'),
  };
});
vi.mock('../accounts-source', async (original) => ({
  ...(await original<typeof import('../accounts-source')>()),
  accountsFrom: () => shared.desk,
}));
vi.mock('../auth/session-wallet', () => ({
  sessionAsker: async () => ({ wallet: `0x${'ab'.repeat(20)}`, house: false }),
}));
vi.mock('../rsvp-source', async (original) => ({
  ...(await original<typeof import('../rsvp-source')>()),
  rsvpsFrom: () => ({
    rsvp: async () => ({ ok: true, ritualIds: [] }),
    rsvpCounts: async () => ({ ok: true, counts: {} }),
  }),
}));

const HOUSE = `0x${'99'.repeat(20)}`;
const seed = deskSeed as unknown as AccountsSeed;
const BORN_ANNIVERSARY = 'born-club-anniversary-2031';

async function carded(published: boolean): Promise<AccountDesk> {
  const desk = createAccountsFixtureDesk(seed, () => new Date('2030-03-01T00:00:00.000Z'));
  for (const id of ['vic', 'born-club']) {
    await desk.appointStandIn(HOUSE, true, id, HOUSE, id);
    const saved = await desk.putCommunityCard(HOUSE, true, {
      communityId: id,
      name: id,
      kind: { en: 'Club', es: 'Club' },
      summary: { en: 'Summary', es: 'Resumen' },
      places: ['online'],
      links: [],
      published: id === 'vic' ? published : true,
    });
    if (!saved.ok) throw new Error('card');
  }
  return desk;
}

const page = (id: string) => filedEncounter(new Request('https://numinia.test/'), id);

async function going(ritualId: string): Promise<number> {
  const request = new Request('https://numinia.test/api/rsvp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ritualId, on: true }),
  });
  const out = (await POST({
    request,
    url: new URL(request.url),
    cookies: { get: () => ({ value: 'session' }) },
  } as unknown as Parameters<typeof POST>[0])) as Response;
  return out.status;
}

describe('a filed encounter', () => {
  beforeEach(async () => {
    shared.desk = await carded(true);
  });

  it('has its page and «Me apunto» while its community is public', async () => {
    expect((await page('filed-night')).status).toBe(200);
    expect(await going('filed-night')).toBe(200);
  });

  it('has neither once its card withdraws the community', async () => {
    shared.desk = await carded(false);
    expect((await page('filed-night')).status).toBe(404);
    expect(await going('filed-night')).toBe(404);
  });

  it('has neither once the community is closed', async () => {
    const desk = shared.desk as AccountDesk;
    expect((await desk.closeCommunity(HOUSE, 'vic', true)).ok).toBe(true);
    expect((await page('filed-night')).status).toBe(404);
    expect(await going('filed-night')).toBe(404);
  });

  it('negative: is unknown, not served, while the closures cannot be read', async () => {
    shared.desk = {
      ...(shared.desk as AccountDesk),
      closures: async () => {
        throw new Error('down');
      },
    };
    expect((await page('filed-night')).status).toBe(502);
    expect(await going('filed-night')).toBe(502);
  });

  it('includes the anniversary of a community born on the site', async () => {
    const desk = shared.desk as AccountDesk;
    const cards = desk.communityCards.bind(desk);
    shared.desk = {
      ...desk,
      communityCards: async (house: boolean) => {
        const read = await cards(house);
        return read.ok
          ? {
              ...read,
              cards: read.cards.map((card) =>
                card.communityId === 'born-club' ? { ...card, joined: '2030-03-01' } : card,
              ),
            }
          : read;
      },
    };
    const found = await page(BORN_ANNIVERSARY);
    expect(found.status === 200 && found.community.id).toBe('born-club');
    expect(await going(BORN_ANNIVERSARY)).toBe(200);
  });
});

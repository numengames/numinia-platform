/**
 * Every door that names, lists or opens a world, walked by each kind of
 * visitor (2026-12-22): a world that is not public exists only for its owner's
 * members and the house. The fixture makes any wallet a Numen Games
 * administrator, so here «self» is taken out to have somebody with no community.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import homes from '../../../fixtures/worlds/homes.json';
import { shownTo } from '../../components/communities/catalogue';
import {
  forgetWorldIndex,
  hiddenFrom,
  loadWorldIndexFor,
} from '../../components/mundos/world-index-data';
import * as llms from '../../pages/llms.txt';
import { GET as live } from '../../pages/api/live';
import { POST as pass } from '../../pages/api/mundos/[id]/pass';
import { GET as world } from '../../pages/api/mundos/[id]';
import { GET as notices } from '../../pages/api/notices';
import { GET as search } from '../../pages/api/search';
import { GET as encounters } from '../../pages/api/rituals';
import { GET as cityFile } from '../../pages/calendar-live.ics';
import { GET as oneFile } from '../../pages/rituals/[id].ics';
import { loadTillRitual } from '../../components/communities/till-ritual-load';
import type { Asker } from '../accounts';
import { accountsFrom } from '../accounts-source';

const WALLET = vi.hoisted(() => ({
  person: '0x00000000000000000000000000000000000000d1',
  archon: '0x00000000000000000000000000000000000000d2',
  member: '0x00000000000000000000000000000000000000b2',
  oracle: '0x00000000000000000000000000000000000000d3',
  owner: '0x98c9c09392daf0a9dc9b6b2bbad8874393bf6e1f',
}));

vi.mock('../../../fixtures/accounts/desk.json', async (original) => {
  const seed = (await original<{ default: { teams: { members: { wallet: string }[] }[] } }>())
    .default;
  const teams = seed.teams.map((team) => ({
    ...team,
    members: team.members.filter((member) => member.wallet !== 'self'),
  }));
  return { default: { ...seed, teams } };
});

/**
 * A person's two worlds, one private and one public, put over the fixture's
 * placements; `owner` is theirs. The doors are the ones above.
 */
const OWNER = vi.hoisted(() => '0x98c9c09392daf0a9dc9b6b2bbad8874393bf6e1f');

vi.mock('../../../fixtures/worlds/homes.json', async (original) => {
  const seed = (await original<{ default: { homes: { worldId: string }[] } }>()).default;
  const mine = [
    { worldId: 'hive', accountId: OWNER, placedDaysAgo: 1, private: true },
    { worldId: 'sandbox', accountId: OWNER, placedDaysAgo: 1 },
  ];
  const rest = seed.homes.filter((home) => !mine.some((own) => own.worldId === home.worldId));
  return { default: { ...seed, homes: [...rest, ...mine] } };
});

// The route's own mapping: only an Oracle's session is the house's.
vi.mock('../auth/session-wallet', () => ({
  sessionAsker: async (token?: string): Promise<Asker | null> => {
    const wallet = WALLET[token as keyof typeof WALLET];
    return wallet === undefined ? null : { wallet, house: token === 'oracle' };
  },
  sessionAcceptedTerms: async () => null,
}));

// The register's real files, read here: vitest does not import markdown.
vi.mock('../../components/communities/register', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { parse } = await import('yaml');
  const { byName, parseCommunity, published } = await import('../communities');
  const folder = new URL('../../content/communities/', import.meta.url);
  const REGISTER = readdirSync(folder)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const front = readFileSync(new URL(file, folder), 'utf8').split(/^---$/m)[1] ?? '';
      return parseCommunity(file.slice(0, -3), parse(front));
    })
    .sort(byName);
  const COMMUNITIES = published(REGISTER);
  return {
    REGISTER,
    COMMUNITIES,
    ROOM_COMMUNITIES: COMMUNITIES,
    SOLO_COMMUNITY: null,
    LEGACY_GONE_ACCOUNTS: Promise.resolve(new Set<string>()),
    rituals: () => [],
    communityRituals: () => [],
  };
});

/** Worlds of the fixture's fleet nobody placed and no community declares: private by the rule alone. */
const UNCLAIMED = ['forge', 'pablofm-2', 'akasha-museum', 'cosmos-gate', 'atrium', 'lantern-hall'];
const PRIVATE = [
  ...UNCLAIMED,
  ...homes.homes.filter((home) => 'private' in home).map((home) => home.worldId),
];
const NAMED = new RegExp(
  `(/mundos/|//)(${PRIVATE.join('|')})(/|\\.numen\\.games|\\.numinia\\.com)`,
  'i',
);

const cookies = (who: string) => ({
  get: () => (who === 'anonymous' ? undefined : { value: who }),
});
const call = async (route: unknown, who: string, id = '', method = 'GET'): Promise<Response> => {
  const url = new URL(`http://site.test/api/${id}`);
  const request = new Request(url, {
    method,
    headers: {
      origin: url.origin,
      ...(who === 'anonymous' ? {} : { cookie: `numinia_session=${who}` }),
    },
  });
  const run = route as (context: unknown) => Promise<Response>;
  return run({ cookies: cookies(who), params: { id }, url, request });
};
const said = async (response: Response) => [response.status, await response.text()];

beforeEach(() => {
  vi.stubEnv('DATA_SOURCE', 'fixture');
  forgetWorldIndex();
});
afterEach(() => vi.unstubAllEnvs());

describe.each([
  ['anonymous', false],
  ['person', false],
  ['archon', false],
  ['member', true],
  ['oracle', true],
])('the doors, walked by: %s', (who, sees) => {
  const asker: Asker | null =
    who === 'anonymous'
      ? null
      : { wallet: WALLET[who as keyof typeof WALLET], house: who === 'oracle' };

  it('a private world opens for its owner and the house; to others it was never there', async () => {
    const invented = await said(await call(world, who, 'no-such-world'));
    const inventedPass = await said(await call(pass, who, 'no-such-world', 'POST'));
    expect(invented[0]).toBe(404);
    for (const id of ['forge', 'pablofm-2']) {
      expect(homes.homes.some((home) => home.worldId === id)).toBe(false);
      const page = await hiddenFrom(id, asker);
      const api = await said(await call(world, who, id));
      const door = await said(await call(pass, who, id, 'POST'));
      expect(page).toBe(!sees);
      if (sees) {
        expect(api[0]).toBe(200);
        expect(door[0]).not.toBe(404);
      } else {
        expect(api).toEqual(invented);
        expect(door).toEqual(inventedPass);
      }
    }
  });

  it('lists, menu and community pages name it only to who may see it', async () => {
    const index = await loadWorldIndexFor(asker);
    const cards = index.ok ? index.cards.map((card) => card.id) : [];
    expect(cards.includes('forge')).toBe(sees);
    expect(index.hidden.has('forge')).toBe(!sees);
    const read = await shownTo(who === 'anonymous' ? undefined : who);
    expect(read.ok).toBe(true);
    if (read.ok && !sees) expect(JSON.stringify(read.communities)).not.toMatch(NAMED);
  });

  it('search, live, notices and llms.txt never carry it to who may not', async () => {
    const answers = [
      await call(search, who),
      await call(live, who),
      await call(notices, who),
      await call((llms as { GET: unknown }).GET, who),
    ];
    for (const answer of answers) {
      const body = await answer.text();
      // These three are the same for everybody or follow the session.
      if (!sees) expect(body).not.toMatch(NAMED);
    }
  });
});

describe.each([
  ['anonymous', false],
  ['person', false],
  ['archon', false],
  ['member', false],
  ['owner', true],
  ['oracle', true],
])('a person’s worlds, walked by: %s', (who, sees) => {
  const asker: Asker | null =
    who === 'anonymous'
      ? null
      : { wallet: WALLET[who as keyof typeof WALLET], house: who === 'oracle' };

  it('the private one exists only for its owner and the house; the public one for all', async () => {
    const invented = await said(await call(world, who, 'no-such-world'));
    const inventedPass = await said(await call(pass, who, 'no-such-world', 'POST'));
    expect(await hiddenFrom('hive', asker)).toBe(!sees);
    expect(await hiddenFrom('sandbox', asker)).toBe(false);
    const api = await said(await call(world, who, 'hive'));
    const door = await said(await call(pass, who, 'hive', 'POST'));
    if (sees) {
      expect(api[0]).toBe(200);
      expect(door[0]).not.toBe(404);
    } else {
      expect(api).toEqual(invented);
      expect(door).toEqual(inventedPass);
    }
    const index = await loadWorldIndexFor(asker);
    const cards = index.ok ? index.cards : [];
    expect(cards.some((card) => card.id === 'hive')).toBe(sees);
    expect(cards.find((card) => card.id === 'sandbox')).toMatchObject({
      person: true,
      community: { id: '' },
    });
  });

  it('never carries their wallet, nor their account to who does not manage it', async () => {
    const response = await call(world, who, 'sandbox');
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).not.toContain(OWNER);
    const { home } = JSON.parse(body) as { home: { accountId: string } };
    expect(home.accountId === '').toBe(!sees);
    const index = await loadWorldIndexFor(asker);
    expect(JSON.stringify(index.ok ? index.cards : [])).not.toContain(OWNER);
    for (const route of [search, live, notices, (llms as { GET: unknown }).GET]) {
      const answer = await (await call(route, who)).text();
      expect(answer).not.toContain(OWNER);
      if (!sees) expect(answer).not.toMatch(/\/mundos\/hive\b|\/\/hive\.numi/);
    }
  });
});

describe.each([
  ['anonymous', false],
  ['person', false],
  ['member', false],
  ['owner', true],
  ['oracle', true],
])('an encounter in a private world, read by: %s', (who, sees) => {
  it('its page, its list and its files name the world and the home only to who may see them', async () => {
    const desk = accountsFrom({ binding: undefined, dataSource: 'fixture' });
    if (desk === null) throw new Error('no fixture desk');
    const { oracle } = WALLET;
    const team = 'acc_t_5e256854e4bd0fe5f8820971f9d8a888';
    await desk.placeWorld(oracle, true, ['sala-de-rol'], team, true);
    await desk.setWorldPrivacy(oracle, true, 'trgcon', true);
    const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    // The house opens the community's organization, and publishes the encounter in it.
    await desk.ensureCommunityTeam(oracle, true, 'trgcon', 'TRGCON');
    const made = await desk.createRitual(
      oracle,
      {
        communityId: 'trgcon',
        title: 'Meeting',
        start: day,
        end: null,
        mode: 'online',
        where: 'Hidden Hall',
        note: null,
        worldId: 'sala-de-rol',
      },
      true,
    );
    if (!made.ok) throw new Error(made.problems.join());
    const { id } = made.ritual;
    forgetWorldIndex();
    try {
      const request = new Request(`http://site.test/rituals/${id}/`, {
        headers: who === 'anonymous' ? {} : { cookie: `numinia_session=${who}` },
      });
      const load = await loadTillRitual(id, request);
      const page = JSON.stringify(load);
      const list = await (await call(encounters, who)).text();
      expect(load.status).toBe(200);
      for (const text of [page, list]) {
        expect(text).toContain(id);
        expect(/Hidden Hall/.test(text)).toBe(sees);
        expect(/sala-de-rol/.test(text)).toBe(sees);
      }
      expect(/"world":"trgcon"/.test(page)).toBe(sees);
      // The files are the same for everybody.
      for (const file of [await call(oneFile, who, id), await call(cityFile, who)]) {
        expect(file.status).toBe(200);
        const text = await file.text();
        expect(text).toContain('Meeting');
        expect(text).not.toContain('Hidden Hall');
      }
    } finally {
      await desk.setWorldPrivacy(oracle, true, 'trgcon', false);
      forgetWorldIndex();
    }
  });
});

describe('a world a community declares as one of its others', () => {
  it('stays public though nobody placed it', async () => {
    for (const id of ['active-inference-symposium', 'active-inference-ecosystem']) {
      expect(await hiddenFrom(id, null)).toBe(false);
    }
  });
});

describe('the till cannot be read', () => {
  it('opens and names no world to anyone but the house', async () => {
    vi.stubEnv('DATA_SOURCE', 'github');
    forgetWorldIndex();
    for (const id of ['forge', 'bosque', 'trgcon']) {
      expect(await hiddenFrom(id, null)).toBe(true);
    }
    const index = await loadWorldIndexFor(null);
    expect(index.ok ? index.cards : []).toEqual([]);
  });
});

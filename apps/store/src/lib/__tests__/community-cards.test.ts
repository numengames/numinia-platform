/**
 * House community cards (2026-12-01), the store's half: reading what the
 * house sends, merging the till's cards over the register, and the three
 * routes' answers. Mirrors lib/__tests__/community-fields.test.ts.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  DESK_METHODS,
  NOT_IMPLEMENTED,
  type AccountDesk,
  type Asker,
  type DeskCommunityCard,
} from '../accounts';
import { boundAccounts } from '../accounts-source';
import { parseCommunity, withAnniversaries, type Community } from '../communities';
import {
  COMMUNITY_CARD_PROBLEMS,
  answerAdminCommunityCards,
  answerCommunityCards,
  answerHouseCommunities,
  answerPutCommunityCard,
  communityFromCard,
  mergeRegister,
  readBornCommunity,
  readCardBody,
  readCardInput,
  withCard,
} from '../community-cards';

const HOUSE: Asker = { wallet: `0x${'99'.repeat(20)}`, house: true };
const NOMAD: Asker = { wallet: `0x${'ab'.repeat(20)}`, house: false };

const answering = (value: unknown) => vi.fn(async () => value);
const quiet = vi.fn();
const json = async (response: Response): Promise<unknown> => response.json();

const card = (extra: Partial<DeskCommunityCard> = {}): DeskCommunityCard => ({
  communityId: 'vic',
  name: 'Vic, la de verdad',
  kind: { es: 'Comunidad', en: 'Community' },
  summary: { es: 'Un buen sitio', en: 'A good place' },
  places: ['madrid', 'online'],
  links: [{ label: 'Web', href: 'https://vic.example' }],
  published: true,
  editedBy: HOUSE.wallet,
  editedAt: '2026-12-01T10:00:00.000Z',
  ...extra,
});

const FRONTMATTER = {
  name: 'Vic',
  kind: { en: 'Old kind', es: 'Tipo viejo', ja: '古い' },
  places: ['valencia'],
  summary: { en: 'Old summary', es: 'Resumen viejo', ja: '古い要約' },
  image: { src: '/images/vic.webp', alt: { en: 'Vic', es: 'Vic' } },
  links: [{ label: 'Old', href: 'https://old.example' }],
  state: 'founder',
  team: 'acc_t_1',
};
const vic = (extra: Record<string, unknown> = {}): Community =>
  parseCommunity('vic', { ...FRONTMATTER, ...extra });
const reset = (): Community =>
  parseCommunity('reset', {
    name: 'Reset',
    kind: { en: 'Club', es: 'Club' },
    places: ['madrid'],
    summary: { en: 'Reset', es: 'Reset' },
    visibility: 'house',
  });

/** What the room POSTs. */
const body = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'vic',
  create: false,
  name: 'Vic, la de verdad',
  kind: { es: 'Comunidad', en: 'Community' },
  places: ['madrid', 'online'],
  summary: { es: 'Un buen sitio', en: 'A good place' },
  links: [{ label: 'Web', href: 'https://vic.example' }],
  published: true,
  ...extra,
});

function post(value: unknown): Request {
  return new Request('https://numinia.com/api/admin/community-card', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof value === 'string' ? value : JSON.stringify(value),
  });
}

function fakeDesk(overrides: Partial<Record<keyof AccountDesk, unknown>> = {}): AccountDesk {
  return {
    communityCards: answering({ ok: true, cards: [card()] }),
    putCommunityCard: answering({ ok: true, card: card() }),
    ...overrides,
  } as AccountDesk;
}

describe('reading a card', () => {
  const input = (extra: Record<string, unknown> = {}) => ({
    communityId: 'vic',
    name: ' Vic ',
    kind: { es: 'Comunidad', en: ' Community' },
    summary: { es: 'Uno\ndos', en: 'One' },
    places: ['madrid'],
    links: [{ label: 'Web', href: 'https://vic.example' }],
    published: false,
    ...extra,
  });

  it('trims the text and keeps the rest', () => {
    expect(readCardInput(input())).toEqual({
      ok: true,
      card: {
        communityId: 'vic',
        name: 'Vic',
        kind: { es: 'Comunidad', en: 'Community' },
        summary: { es: 'Uno\ndos', en: 'One' },
        places: ['madrid'],
        links: [{ label: 'Web', href: 'https://vic.example' }],
        published: false,
      },
    });
    expect(readCardInput(input({ links: [], name: 'a'.repeat(45) })).ok).toBe(true);
  });

  it('says every problem in words', () => {
    expect(readCardInput(null)).toEqual({
      ok: false,
      problems: [
        COMMUNITY_CARD_PROBLEMS.community,
        COMMUNITY_CARD_PROBLEMS.name,
        COMMUNITY_CARD_PROBLEMS.kind,
        COMMUNITY_CARD_PROBLEMS.summary,
        COMMUNITY_CARD_PROBLEMS.places,
        COMMUNITY_CARD_PROBLEMS.links,
        COMMUNITY_CARD_PROBLEMS.published,
      ],
    });
    expect(readCardInput([]).ok).toBe(false);
  });

  it('refuses each field out of shape, and only that one', () => {
    const problem = (extra: Record<string, unknown>): readonly string[] => {
      const out = readCardInput(input(extra));
      return out.ok ? [] : out.problems;
    };
    expect(problem({ communityId: 'Vic' })).toEqual([COMMUNITY_CARD_PROBLEMS.community]);
    for (const name of ['', '  ', 7, 'a'.repeat(46), 'Vi\u0007c', 'Vi\nc']) {
      expect(problem({ name })).toEqual([COMMUNITY_CARD_PROBLEMS.name]);
    }
    for (const kind of [
      'x',
      [],
      { es: 'a' },
      { en: 'a' },
      { es: 'a', en: '' },
      { es: 'a'.repeat(41), en: 'a' },
      { es: 'a', en: 'a\nb' },
    ]) {
      expect(problem({ kind })).toEqual([COMMUNITY_CARD_PROBLEMS.kind]);
    }
    for (const summary of [
      null,
      { es: 'a', en: ' ' },
      { es: 'a'.repeat(601), en: 'a' },
      { es: 'a', en: 'a\u0000' },
    ]) {
      expect(problem({ summary })).toEqual([COMMUNITY_CARD_PROBLEMS.summary]);
    }
    for (const places of [
      'madrid',
      [],
      ['mars'],
      ['madrid', 'madrid'],
      [
        'madrid',
        'valencia',
        'alicante',
        'buenos-aires',
        'honduras',
        'mesa',
        'online',
        'tba',
        'madrid',
      ],
    ]) {
      expect(problem({ places })).toEqual([COMMUNITY_CARD_PROBLEMS.places]);
    }
    const link = { label: 'Web', href: 'https://vic.example' };
    for (const links of [
      'x',
      Array.from({ length: 9 }, () => link),
      [null],
      [{ label: 'Web' }],
      [{ href: 'https://vic.example' }],
      [{ label: '', href: 'https://vic.example' }],
      [{ label: 'a'.repeat(31), href: 'https://vic.example' }],
      [{ label: 'Web', href: 'http://vic.example' }],
      [{ label: 'Web', href: 'https://vic .example' }],
      [{ label: 'Web', href: `https://${'a'.repeat(300)}` }],
    ]) {
      expect(problem({ links })).toEqual([COMMUNITY_CARD_PROBLEMS.links]);
    }
    expect(problem({ links: Array.from({ length: 8 }, () => link) })).toEqual([]);
    for (const published of ['yes', 1, undefined]) {
      expect(problem({ published })).toEqual([COMMUNITY_CARD_PROBLEMS.published]);
    }
  });

  it('reads the room’s body: the id becomes the card’s, create says whether it is new', () => {
    const edit = readCardBody(body());
    expect(edit).toMatchObject({ ok: true, create: false, card: { communityId: 'vic' } });
    expect(readCardBody(body({ create: true }))).toMatchObject({ ok: true, create: true });
    expect(readCardBody(body({ create: 'true' }))).toMatchObject({ create: false });
    expect(readCardBody(body({ id: 'No' }))).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.community],
    });
    expect(readCardBody(null)).toMatchObject({ ok: false });
  });
});

describe('a card over the register', () => {
  it('overrides name, Spanish and English, places, links and visibility, and keeps the rest', () => {
    const merged = withCard(vic(), card({ published: false }));
    expect(merged).toMatchObject({
      id: 'vic',
      name: 'Vic, la de verdad',
      kind: { es: 'Comunidad', en: 'Community', ja: '古い' },
      summary: { es: 'Un buen sitio', en: 'A good place', ja: '古い要約' },
      places: ['madrid', 'online'],
      links: [{ label: 'Web', href: 'https://vic.example' }],
      visibility: 'house',
      state: 'founder',
      team: 'acc_t_1',
    });
    expect(merged.image?.src).toBe('/images/vic.webp');
    expect(withCard(vic({ visibility: 'house' }), card()).visibility).toBe('public');
  });

  it('makes an opened community of a card the register lacks', () => {
    expect(communityFromCard(card({ published: false }))).toEqual({
      id: 'vic',
      name: 'Vic, la de verdad',
      kind: { es: 'Comunidad', en: 'Community' },
      places: ['madrid', 'online'],
      summary: { es: 'Un buen sitio', en: 'A good place' },
      links: [{ label: 'Web', href: 'https://vic.example' }],
      state: 'opened',
      visibility: 'house',
      operator: undefined,
      image: undefined,
      model: undefined,
      weekly: [],
      sede: undefined,
      worlds: [],
      homeInProgress: false,
      home: undefined,
      archive: undefined,
      archiveItems: [],
      people: undefined,
      team: undefined,
    });
    expect(communityFromCard(card()).visibility).toBe('public');
  });

  it('carries the day a card joined, and the register keeps its own (D-142)', () => {
    expect(communityFromCard(card({ joined: '2026-03-10' })).joined).toBe('2026-03-10');
    expect(communityFromCard(card()).joined).toBeUndefined();
    expect(withCard(vic({ joined: '2026-10-14' }), card({ joined: '2026-03-10' })).joined).toBe(
      '2026-10-14',
    );
  });

  it('ignores a joined day that is not a real day, or that is a 29 February', () => {
    for (const joined of ['2026-13-01', '2026-02-30', '2028-02-29', '10/03/2026', '']) {
      expect(communityFromCard(card({ joined })).joined, joined).toBeUndefined();
    }
  });

  it('gives a community born in the till its anniversary on its own surfaces, not the city', () => {
    const born = communityFromCard(card({ communityId: 'aaa', joined: '2026-03-10' }));
    expect(withAnniversaries([], [born], 'own').map(({ id }) => id)).toEqual([
      'aaa-anniversary-2027',
    ]);
    expect(withAnniversaries([], [born], 'city')).toEqual([]);
  });

  it('merges: overridden, untouched and born, the founder first then by name', () => {
    const born = card({ communityId: 'aaa', name: 'Aaa' });
    const reset_ = reset();
    const merged = mergeRegister([reset_, vic()], [card({ name: 'Zeta' }), born]);
    expect(merged.map((community) => [community.id, community.name])).toEqual([
      ['vic', 'Zeta'],
      ['aaa', 'Aaa'],
      ['reset', 'Reset'],
    ]);
    expect(merged[2]).toBe(reset_);
    expect(mergeRegister([], [])).toEqual([]);
  });
});

describe('GET /api/community-cards', () => {
  it('answers the published cards, cached for a minute, asking the till without the house flag', async () => {
    const desk = fakeDesk();
    const out = await answerCommunityCards(desk, quiet);
    expect(out.status).toBe(200);
    expect(out.headers.get('cache-control')).toBe('public, max-age=60');
    const { editedBy: _by, ...shown } = card();
    // Never the wallet of whoever edited it.
    expect(await json(out)).toEqual({ ok: true, cards: [shown] });
    expect(desk.communityCards).toHaveBeenCalledWith(false);
  });

  it('says 503 without a till or with an older one, 502 when it fails or answers oddly, 400 for its refusal', async () => {
    expect((await answerCommunityCards(null, quiet)).status).toBe(503);
    const old = fakeDesk({
      communityCards: vi
        .fn()
        .mockRejectedValue(new Error(`The desk ${NOT_IMPLEMENTED} "communityCards".`)),
    });
    expect((await answerCommunityCards(old, quiet)).status).toBe(503);
    const broken = fakeDesk({ communityCards: vi.fn().mockRejectedValue(new Error('boom')) });
    expect((await answerCommunityCards(broken, quiet)).status).toBe(502);
    const odd = fakeDesk({ communityCards: answering({ ok: true, cards: 'nope' }) });
    expect((await answerCommunityCards(odd, quiet)).status).toBe(502);
    const refusing = fakeDesk({ communityCards: answering({ ok: false, problems: ['other'] }) });
    expect((await answerCommunityCards(refusing, quiet)).status).toBe(400);
  });
});

describe('GET /api/admin/community-cards', () => {
  it('refuses with 403 whoever is not the house, without asking the till', async () => {
    const desk = fakeDesk();
    for (const asker of [null, NOMAD]) {
      expect((await answerAdminCommunityCards(desk, asker, [vic()], quiet)).status).toBe(403);
    }
    expect(desk.communityCards).not.toHaveBeenCalled();
  });

  it('answers the register with the cards over it, in the room’s shape, unpublished ones included', async () => {
    const desk = fakeDesk({
      communityCards: answering({
        ok: true,
        cards: [
          card({ name: 'Zeta' }),
          card({ communityId: 'aaa', name: 'Aaa', published: false }),
        ],
      }),
    });
    const out = await answerAdminCommunityCards(desk, HOUSE, [reset(), vic()], quiet);
    expect(out.status).toBe(200);
    expect(out.headers.get('cache-control')).toBe('private, no-store');
    expect(desk.communityCards).toHaveBeenCalledWith(true);
    const read = (await json(out)) as {
      places: { id: string; label: string }[];
      communities: Record<string, unknown>[];
    };
    expect(read.places).toHaveLength(9);
    expect(read.places[0]).toEqual({ id: 'madrid', label: 'Madrid, España' });
    expect(read.communities).toEqual([
      {
        id: 'vic',
        name: 'Zeta',
        kind: { es: 'Comunidad', en: 'Community', ja: '古い' },
        places: ['madrid', 'online'],
        summary: { es: 'Un buen sitio', en: 'A good place', ja: '古い要約' },
        links: [{ label: 'Web', href: 'https://vic.example' }],
        published: true,
        founder: true,
        image: '/images/vic.webp',
      },
      expect.objectContaining({ id: 'aaa', published: false, founder: false, image: null }),
      expect.objectContaining({ id: 'reset', published: false, founder: false, image: null }),
    ]);
  });

  it('says 503 without a till, 502 when it fails, 403 or 400 for its refusal', async () => {
    expect((await answerAdminCommunityCards(null, HOUSE, [], quiet)).status).toBe(503);
    const broken = fakeDesk({ communityCards: vi.fn().mockRejectedValue(new Error('boom')) });
    expect((await answerAdminCommunityCards(broken, HOUSE, [], quiet)).status).toBe(502);
    const notHouse = fakeDesk({
      communityCards: answering({ ok: false, problems: [COMMUNITY_CARD_PROBLEMS.notHouse] }),
    });
    expect((await answerAdminCommunityCards(notHouse, HOUSE, [], quiet)).status).toBe(403);
    const other = fakeDesk({ communityCards: answering({ ok: false, problems: ['other'] }) });
    expect((await answerAdminCommunityCards(other, HOUSE, [], quiet)).status).toBe(400);
  });
});

describe('POST /api/admin/community-card', () => {
  it('refuses with 403 whoever is not the house, before reading the body', async () => {
    const desk = fakeDesk();
    for (const asker of [null, NOMAD]) {
      const out = await answerPutCommunityCard(desk, asker, [vic()], post('not json'), quiet);
      expect(out.status).toBe(403);
    }
    expect(desk.putCommunityCard).not.toHaveBeenCalled();
  });

  it('answers 415 or 400 for a body that is not JSON, and 400 with the problem for one out of shape', async () => {
    const desk = fakeDesk();
    const text = new Request('https://numinia.com/x', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: '{}',
    });
    expect((await answerPutCommunityCard(desk, HOUSE, [vic()], text, quiet)).status).toBe(415);
    expect((await answerPutCommunityCard(desk, HOUSE, [vic()], post('{oops'), quiet)).status).toBe(
      400,
    );
    const out = await answerPutCommunityCard(desk, HOUSE, [vic()], post(body({ name: '' })), quiet);
    expect(out.status).toBe(400);
    expect(await json(out)).toEqual({
      ok: false,
      error: 'refused',
      problem: COMMUNITY_CARD_PROBLEMS.name,
      problems: [COMMUNITY_CARD_PROBLEMS.name],
    });
    expect(desk.putCommunityCard).not.toHaveBeenCalled();
  });

  it('edits a community of the register as the house with its own wallet, and answers its id', async () => {
    const desk = fakeDesk({ communityCards: answering({ ok: true, cards: [] }) });
    const out = await answerPutCommunityCard(desk, HOUSE, [vic()], post(body()), quiet);
    expect(out.status).toBe(200);
    expect(await json(out)).toEqual({ ok: true, id: 'vic' });
    expect(desk.putCommunityCard).toHaveBeenCalledWith(HOUSE.wallet, true, {
      communityId: 'vic',
      name: 'Vic, la de verdad',
      kind: { es: 'Comunidad', en: 'Community' },
      summary: { es: 'Un buen sitio', en: 'A good place' },
      places: ['madrid', 'online'],
      links: [{ label: 'Web', href: 'https://vic.example' }],
      published: true,
    });
  });

  it('edits a community only the till has, and creates one neither has', async () => {
    const desk = fakeDesk();
    expect((await answerPutCommunityCard(desk, HOUSE, [], post(body()), quiet)).status).toBe(200);
    expect(
      (
        await answerPutCommunityCard(
          desk,
          HOUSE,
          [],
          post(body({ id: 'new', create: true })),
          quiet,
        )
      ).status,
    ).toBe(200);
  });

  it('refuses with 409 to create what exists (register or till) and to edit what does not', async () => {
    const desk = fakeDesk();
    const taken = body({ create: true });
    for (const register of [[vic()], []]) {
      const out = await answerPutCommunityCard(desk, HOUSE, register, post(taken), quiet);
      expect(out.status).toBe(409);
      expect(await json(out)).toEqual({ ok: false, problem: 'taken' });
    }
    const empty = fakeDesk({ communityCards: answering({ ok: true, cards: [] }) });
    const unknown = await answerPutCommunityCard(empty, HOUSE, [reset()], post(body()), quiet);
    expect(unknown.status).toBe(409);
    expect(await json(unknown)).toEqual({ ok: false, problem: 'unknown' });
    expect(desk.putCommunityCard).not.toHaveBeenCalled();
    expect(empty.putCommunityCard).not.toHaveBeenCalled();
  });

  it('says 503 without a till, and whatever the till says when it cannot list or write', async () => {
    const post1 = () => post(body());
    expect((await answerPutCommunityCard(null, HOUSE, [vic()], post1(), quiet)).status).toBe(503);
    const cannotList = fakeDesk({ communityCards: vi.fn().mockRejectedValue(new Error('boom')) });
    expect((await answerPutCommunityCard(cannotList, HOUSE, [vic()], post1(), quiet)).status).toBe(
      502,
    );
    const broken = fakeDesk({ putCommunityCard: vi.fn().mockRejectedValue(new Error('boom')) });
    expect((await answerPutCommunityCard(broken, HOUSE, [vic()], post1(), quiet)).status).toBe(502);
    const odd = fakeDesk({ putCommunityCard: answering({ ok: true, card: 'nope' }) });
    expect((await answerPutCommunityCard(odd, HOUSE, [vic()], post1(), quiet)).status).toBe(502);
  });

  it('turns the till’s refusal into 403 or 400, with its first problem for the room', async () => {
    const notHouse = fakeDesk({
      putCommunityCard: answering({ ok: false, problems: [COMMUNITY_CARD_PROBLEMS.notHouse] }),
    });
    expect(
      (await answerPutCommunityCard(notHouse, HOUSE, [vic()], post(body()), quiet)).status,
    ).toBe(403);
    const other = fakeDesk({ putCommunityCard: answering({ ok: false, problems: ['other'] }) });
    const out = await answerPutCommunityCard(other, HOUSE, [vic()], post(body()), quiet);
    expect(out.status).toBe(400);
    expect(await json(out)).toMatchObject({ ok: false, problem: 'other', problems: ['other'] });
    const nothing = fakeDesk({ putCommunityCard: answering({ ok: false, problems: [] }) });
    const empty = await answerPutCommunityCard(nothing, HOUSE, [vic()], post(body()), quiet);
    expect(await json(empty)).toMatchObject({ problem: 'refused' });
  });

  it('logs the edit, once', async () => {
    const log = vi.fn();
    await answerPutCommunityCard(fakeDesk(), HOUSE, [vic()], post(body()), log);
    expect(log).toHaveBeenCalledWith({
      level: 'info',
      kind: 'community-cards',
      action: 'put',
      community: 'vic',
    });
  });
});

/** The card as the house sends it to the till. */
const { editedBy: _by, editedAt: _at, ...INPUT } = card();

/** A bound till with every method a desk needs but the cards’ two. */
const oldBinding = (): Record<string, unknown> =>
  Object.fromEntries(
    DESK_METHODS.filter((method) => !['communityCards', 'putCommunityCard'].includes(method)).map(
      (method) => [method, vi.fn()],
    ),
  );

describe('a till older than the store (boundAccounts)', () => {
  it('is still a desk without the cards’ two methods, and passes each through once the till has them', async () => {
    const old = boundAccounts(oldBinding());
    expect(old).not.toBeNull();
    await expect(old?.communityCards(true)).rejects.toThrow(/does not implement/);
    await expect(old?.putCommunityCard(HOUSE.wallet, true, INPUT)).rejects.toThrow(
      /does not implement/,
    );
    const communityCards = vi.fn(async () => ({ ok: true, cards: [] }));
    const putCommunityCard = vi.fn(async () => ({ ok: true, card: card() }));
    const desk = boundAccounts({ ...oldBinding(), communityCards, putCommunityCard });
    await desk?.communityCards(false);
    expect(communityCards).toHaveBeenCalledWith(false);
    await desk?.putCommunityCard(HOUSE.wallet, true, INPUT);
    expect(putCommunityCard).toHaveBeenCalledWith(HOUSE.wallet, true, INPUT);
  });
});

describe('GET /api/admin/communities (the register with the till’s cards)', () => {
  const born = card({ communityId: 'prueba', name: 'Prueba' });

  it('refuses with 403 whoever is not the house, without asking the till', async () => {
    const desk = fakeDesk();
    for (const asker of [null, NOMAD]) {
      expect((await answerHouseCommunities(desk, asker, [vic()], quiet)).status).toBe(403);
    }
    expect(desk.communityCards).not.toHaveBeenCalled();
  });

  it('lists the register’s communities under the card’s name, and the ones only the till has', async () => {
    const desk = fakeDesk({
      communityCards: answering({ ok: true, cards: [card({ name: 'Zeta' }), born] }),
    });
    const out = await answerHouseCommunities(desk, HOUSE, [reset(), vic()], quiet);
    expect(out.status).toBe(200);
    expect(desk.communityCards).toHaveBeenCalledWith(true);
    const read = (await json(out)) as {
      communities: { id: string; name: string; team: unknown }[];
    };
    expect(read.communities.map(({ id, name }) => [id, name])).toEqual([
      ['vic', 'Zeta'],
      ['prueba', 'Prueba'],
      ['reset', 'Reset'],
    ]);
    expect(read.communities.find((entry) => entry.id === 'prueba')?.team).toBeNull();
  });

  it('keeps the register’s list when the till is missing, older or failing', async () => {
    const broken = fakeDesk({ communityCards: vi.fn().mockRejectedValue(new Error('boom')) });
    for (const desk of [null, broken]) {
      const out = await answerHouseCommunities(desk, HOUSE, [vic()], quiet);
      expect(out.status).toBe(200);
      const read = (await json(out)) as { communities: { id: string }[] };
      expect(read.communities.map((entry) => entry.id)).toEqual(['vic']);
    }
  });
});

describe('a published card as a page served on demand (readBornCommunity)', () => {
  const born = card({ communityId: 'prueba', name: 'Prueba' });
  const desk = () => fakeDesk({ communityCards: answering({ ok: true, cards: [card(), born] }) });

  it('makes a community of a card the register lacks, asking only for the published ones', async () => {
    const d = desk();
    const out = await readBornCommunity(d, [reset()], 'prueba', quiet);
    expect(out).toMatchObject({ status: 200, community: { id: 'prueba', name: 'Prueba' } });
    expect(d.communityCards).toHaveBeenCalledWith(false);
  });

  it('puts the card over a community the register only prepared', async () => {
    const out = await readBornCommunity(desk(), [reset(), vic()], 'vic', quiet);
    expect(out).toMatchObject({
      status: 200,
      community: { id: 'vic', name: 'Vic, la de verdad', visibility: 'public', state: 'founder' },
    });
  });

  it('says 404 for a card the till has not published, or for what is no id', async () => {
    expect(await readBornCommunity(desk(), [], 'otra', quiet)).toEqual({ status: 404 });
    expect(await readBornCommunity(desk(), [], 'No Id!', quiet)).toEqual({ status: 404 });
    expect(await readBornCommunity(desk(), [], undefined, quiet)).toEqual({ status: 404 });
  });

  it('says 503 without a till or with an older one, 502 when it fails', async () => {
    expect(await readBornCommunity(null, [], 'prueba', quiet)).toEqual({ status: 503 });
    const old = fakeDesk({
      communityCards: vi
        .fn()
        .mockRejectedValue(new Error(`The desk ${NOT_IMPLEMENTED} "communityCards".`)),
    });
    expect(await readBornCommunity(old, [], 'prueba', quiet)).toEqual({ status: 503 });
    const broken = fakeDesk({ communityCards: vi.fn().mockRejectedValue(new Error('boom')) });
    expect(await readBornCommunity(broken, [], 'prueba', quiet)).toEqual({ status: 502 });
  });
});

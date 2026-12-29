/**
 * A community's card in the till (house community cards, 2026-12-01): the
 * pure rules, migration 0028 on the D1 shim, and the account desk as
 * numinia.com's binding calls it. One describe per rule or per door.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommunityCardAnswer, CommunityCardsAnswer } from '../src/db/community-cards';
import {
  COMMUNITY_CARD_PROBLEMS,
  COMMUNITY_PLACES,
  joinedDay,
  readCardCommunityId,
  readCardKind,
  readCardLinks,
  readCardName,
  readCardPlaces,
  readCardSummary,
  readCommunityCard,
  type CommunityCard,
} from '../src/lib/community-cards';
import { ORG_PROBLEMS } from '../src/lib/organizations';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const PABLO = wallet('ab');
const HOUSE = wallet('99');
const ctx = {} as ExecutionContext;

type Shim = ReturnType<typeof migratedTill>;

function scene(): Shim & { readonly desk: AccountDesk } {
  const shim = migratedTill();
  return { ...shim, desk: new AccountDesk(ctx, { TILL_DB: shim.db }) };
}

const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  communityId: 'numen-games',
  name: 'Numen Games',
  kind: { es: 'Estudio', en: 'Studio' },
  summary: { es: 'Hacemos mundos.', en: 'We make worlds.' },
  places: ['valencia', 'online'],
  links: [{ label: 'Site', href: 'https://numen.games/' }],
  published: true,
  ...over,
});

const cardOf = (answer: CommunityCardAnswer): CommunityCard => {
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer.card;
};

const cardsOf = (answer: CommunityCardsAnswer): CommunityCard[] => answer.cards;

const count = (sqlite: Shim['sqlite'], table: string): number =>
  Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.['n']);

describe('the rules of a community card', () => {
  it('reads a community id like a world id, 1 to 63 characters', () => {
    expect(readCardCommunityId('numen-games')).toBe('numen-games');
    expect(readCardCommunityId('a'.repeat(63))).toBe('a'.repeat(63));
    for (const value of ['', 'a'.repeat(64), 'Numen', '-a', 'a-', 'a--b', 'a b', 7, null, {}]) {
      expect(readCardCommunityId(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('reads a name trimmed, 1 to 45 characters, with no control character', () => {
    expect(readCardName('  Numen Games ')).toBe('Numen Games');
    expect(readCardName('a'.repeat(45))).toBe('a'.repeat(45));
    for (const value of ['', '   ', 'a'.repeat(46), 'a\tb', 'a\nb', 7, undefined, {}]) {
      expect(readCardName(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('reads a kind and a summary in both languages, trimmed', () => {
    expect(readCardKind({ es: ' Estudio ', en: 'Studio' })).toEqual({
      es: 'Estudio',
      en: 'Studio',
    });
    expect(readCardKind({ es: 'a'.repeat(40), en: 'b' })).toEqual({
      es: 'a'.repeat(40),
      en: 'b',
    });
    for (const value of [
      { es: 'a'.repeat(41), en: 'b' },
      { es: 'a', en: '' },
      { es: 'a' },
      { en: 'a' },
      { es: 'a\nb', en: 'b' },
      ['a', 'b'],
      'Studio',
      null,
      undefined,
    ]) {
      expect(readCardKind(value), JSON.stringify(value)).toBeUndefined();
    }
    expect(readCardSummary({ es: 'Uno.\nDos.', en: 'One.\nTwo.' })).toEqual({
      es: 'Uno.\nDos.',
      en: 'One.\nTwo.',
    });
    expect(readCardSummary({ es: 'a'.repeat(600), en: 'b' })?.es).toHaveLength(600);
    for (const value of [
      { es: 'a'.repeat(601), en: 'b' },
      { es: 'a\tb', en: 'b' },
      { es: 'a\u0000b', en: 'b' },
      { es: ' ', en: 'b' },
      {},
    ]) {
      expect(readCardSummary(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('reads 1 to 8 different known places', () => {
    expect(COMMUNITY_PLACES).toHaveLength(9);
    expect(readCardPlaces(['madrid'])).toEqual(['madrid']);
    expect(readCardPlaces(COMMUNITY_PLACES.slice(0, 8))).toEqual(COMMUNITY_PLACES.slice(0, 8));
    expect(readCardPlaces(['home'])).toEqual(['home']);
    for (const value of [
      [],
      ['madrid', 'madrid'],
      ['nowhere'],
      ['madrid', 7],
      [...COMMUNITY_PLACES],
      [...COMMUNITY_PLACES, 'madrid'],
      'madrid',
      null,
      undefined,
    ]) {
      expect(readCardPlaces(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('reads 0 to 8 links with an https address, dropping any other key', () => {
    expect(readCardLinks([])).toEqual([]);
    expect(
      readCardLinks([{ label: ' Site ', href: 'https://numen.games/a?b=1', extra: true }]),
    ).toEqual([{ label: 'Site', href: 'https://numen.games/a?b=1' }]);
    const eight = Array.from({ length: 8 }, (_, n) => ({ label: `L${n}`, href: 'https://a.io' }));
    expect(readCardLinks(eight)).toHaveLength(8);
    const href = `https://a.io/${'a'.repeat(300 - 13)}`;
    expect(href).toHaveLength(300);
    expect(readCardLinks([{ label: 'x', href }])).toHaveLength(1);
    for (const value of [
      [...eight, eight[0]],
      [{ label: 'x', href: 'http://a.io' }],
      [{ label: 'x', href: 'javascript:alert(1)' }],
      [{ label: 'x', href: 'https://' }],
      [{ label: 'x', href: 'https:///path' }],
      [{ label: 'x', href: 'https://user@a.io' }],
      [{ label: 'x', href: 'https://a.io\\evil' }],
      [{ label: 'x', href: 'https://[bad' }],
      [{ label: 'x', href: 'https://a b.io' }],
      [{ label: 'x', href: 'https://a.io/\u0001' }],
      [{ label: 'x', href: `${href}a` }],
      [{ label: 'x', href: 7 }],
      [{ label: '', href: 'https://a.io' }],
      [{ label: 'a'.repeat(31), href: 'https://a.io' }],
      [{ label: 'x' }],
      [{ href: 'https://a.io' }],
      ['https://a.io'],
      [null],
      {},
      'https://a.io',
      undefined,
    ]) {
      expect(readCardLinks(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('reads a whole card, or names every field that is wrong', () => {
    expect(readCommunityCard(sent({ name: ' Numen ' }))).toEqual({
      ok: true,
      card: {
        communityId: 'numen-games',
        name: 'Numen',
        kind: { es: 'Estudio', en: 'Studio' },
        summary: { es: 'Hacemos mundos.', en: 'We make worlds.' },
        places: ['valencia', 'online'],
        links: [{ label: 'Site', href: 'https://numen.games/' }],
        published: true,
      },
    });
    expect(readCommunityCard(sent({ published: false, links: [] }))).toMatchObject({
      ok: true,
      card: { published: false, links: [] },
    });
    const all = {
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
    };
    for (const value of [undefined, null, 7, 'card', [], {}]) {
      expect(readCommunityCard(value), JSON.stringify(value)).toEqual(all);
    }
    expect(readCommunityCard(sent({ published: 1 }))).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.published],
    });
  });

  it('words its refusals plainly', () => {
    expect(COMMUNITY_CARD_PROBLEMS).toEqual({
      notHouse: 'only the house edits a community card',
      community: 'communityId must be a community id: lowercase letters, digits and single hyphens',
      name: 'name must be 1 to 45 characters, with no leading or trailing blank',
      kind: 'kind must be { es, en }, each 1 to 40 characters, with no leading or trailing blank',
      summary:
        'summary must be { es, en }, each 1 to 600 characters, with no leading or trailing blank',
      places:
        'places must be 1 to 8 different places: madrid, valencia, alicante, buenos-aires, honduras, mesa, online, tba, home',
      links:
        'links must be 0 to 8 { label, href }: a label of 1 to 30 characters and an https:// address of up to 300',
      published: 'published must be true or false',
      wallet: 'wallet must be a lowercase 0x wallet',
      account: 'account must be a community account id',
      does: 'does must be { es, en }, each a sentence of 1 to 110 characters or null',
      logoKey: 'logo must be the key of a picture uploaded for this community, or null',
      base: 'base must be { published }, as the register has it',
      upload: 'a logo must be a PNG, JPEG or WebP picture of at most 200 KB, sent as base64',
      noLogo: 'this community has no such logo',
      notYours: 'not a member: that account is not the organization of this community',
    });
  });
});

describe('migration 0028: one card per community, the house alone writes it', () => {
  it('is a STRICT table with the community id as its key', () => {
    const { sqlite } = migratedTill();
    expect(
      sqlite
        .prepare(
          `SELECT name, type, "notnull", pk FROM pragma_table_info('community_cards') ORDER BY cid`,
        )
        .all()
        .map((row) => ({ ...row })),
    ).toEqual([
      { name: 'community_id', type: 'TEXT', notnull: 1, pk: 1 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'kind_es', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'kind_en', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'summary_es', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'summary_en', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'places', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'links', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'published', type: 'INTEGER', notnull: 1, pk: 0 },
      { name: 'edited_by', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'edited_at', type: 'TEXT', notnull: 1, pk: 0 },
      // Migration 0030 added the face: what the community does, and its logo.
      { name: 'does_es', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'does_en', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'logo', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'account_id', type: 'TEXT', notnull: 0, pk: 0 },
      // Migration 0041: the day it joined, written once.
      { name: 'created_at', type: 'TEXT', notnull: 0, pk: 0 },
    ]);
    expect(
      sqlite.prepare("SELECT strict FROM pragma_table_list WHERE name = 'community_cards'").get()?.[
        'strict'
      ],
    ).toBe(1);
  });

  it('refuses at the database a field out of shape', () => {
    const { sqlite } = migratedTill();
    const base = {
      id: 'numen-games',
      name: 'Numen',
      kindEs: 'Estudio',
      kindEn: 'Studio',
      summaryEs: 'Uno',
      summaryEn: 'One',
      places: '["madrid"]',
      links: '[]',
      published: 1,
      by: HOUSE,
      at: '2026-12-01T09:30:00.000Z',
    };
    const insert = (over: Partial<typeof base>): void => {
      const row = { ...base, ...over };
      sqlite
        .prepare(
          `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es,
             summary_en, places, links, published, edited_by, edited_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          row.id,
          row.name,
          row.kindEs,
          row.kindEn,
          row.summaryEs,
          row.summaryEn,
          row.places,
          row.links,
          row.published,
          row.by,
          row.at,
        );
    };
    const bad: Partial<typeof base>[] = [
      { id: 'Numen' },
      { id: 'a--b' },
      { id: '-a' },
      { id: '' },
      { name: '' },
      { name: ' padded ' },
      { name: 'a'.repeat(81) },
      { kindEs: '' },
      { kindEn: 'a'.repeat(121) },
      { summaryEs: ' padded' },
      { summaryEn: 'a'.repeat(1201) },
      { places: 'not json' },
      { places: '{}' },
      { places: '[]' },
      { places: JSON.stringify(Array(9).fill('madrid')) },
      { links: '{}' },
      { links: JSON.stringify(Array(9).fill({})) },
      { published: 2 },
      { by: 'nobody' },
      { at: 'yesterday' },
    ];
    for (const over of bad) {
      expect(() => insert(over), JSON.stringify(over)).toThrow(/CHECK constraint failed/);
    }
    expect(count(sqlite, 'community_cards')).toBe(0);
    insert({});
    expect(count(sqlite, 'community_cards')).toBe(1);
  });
});

async function own(desk: AccountDesk, id: string): Promise<void> {
  expect((await desk.appointStandIn(HOUSE, true, id, HOUSE, 'Club')).ok).toBe(true);
}

describe('the account desk: one prepared card', () => {
  it('checks the exact owner at read time, even after handover and closure', async () => {
    const { desk, sqlite } = scene();
    const owner = wallet('ac');
    const other = wallet('ad');
    const draft = sent({ communityId: 'club', name: 'Private', published: false });
    const saved = await desk.putCommunityCard(HOUSE, true, draft);
    expect(saved.ok).toBe(true);
    const read = () => desk.preparedCommunityCard(owner, 'club');
    const denied = await read();
    expect(denied).toEqual({ ok: false, problems: ['not-found'] });
    await own(desk, 'elsewhere');
    expect(await desk.preparedCommunityCard(HOUSE, 'club')).toEqual(denied);
    expect(await desk.preparedCommunityCard(HOUSE, 'elsewhere')).toEqual(denied);
    expect(await desk.preparedCommunityCard('bad', 'club')).toEqual(denied);
    expect(await desk.preparedCommunityCard(owner, ['club'])).toEqual(denied);
    expect((await desk.appointStandIn(HOUSE, true, 'club', other, 'Club')).ok).toBe(true);
    expect(await desk.preparedCommunityCard(other, 'club')).toEqual(saved);
    const invitation = await desk.inviteOwner(HOUSE, true, 'club', 'Club');
    if (!invitation.ok) throw new Error(invitation.problems.join());
    expect(await read()).toEqual(denied);
    const accepted = await desk.acceptInvitation(owner, invitation.token);
    if (!accepted.ok) throw new Error(accepted.problems.join());
    expect(await desk.preparedCommunityCard(other, 'club')).toEqual(denied);
    for (const role of ['member', 'admin'] as const) {
      expect((await desk.setMember(owner, accepted.accountId, other, role)).ok).toBe(true);
      expect(await desk.preparedCommunityCard(other, 'club')).toEqual(denied);
    }
    expect(await read()).toEqual(saved);
    expect((await desk.closeCommunity(owner, 'club', false)).ok).toBe(true);
    expect(await read()).toEqual(denied);
    expect((await desk.restoreCommunity(owner, 'club', false)).ok).toBe(true);
    expect(await read()).toEqual(saved);
    expect((await desk.putCommunityCard(HOUSE, true, { ...draft, published: true })).ok).toBe(true);
    expect(await read()).toEqual(denied);
    expect((await desk.closeCommunity(owner, 'club', false)).ok).toBe(true);
    expect(await desk.communityCards(false)).toEqual({ ok: true, cards: [] });
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});

describe('the account desk: saving a community card', () => {
  it('refuses publication before acceptance and leaves the private card untouched', async () => {
    const { desk } = scene();
    const draft = sent({ communityId: 'club', published: false });
    const publish = () => desk.putCommunityCard(HOUSE, true, { ...draft, published: true });
    expect(await publish()).toEqual({ ok: false, problems: ['owner'] });
    const saved = cardOf(await desk.putCommunityCard(HOUSE, true, draft));
    const invite = await desk.inviteOwner(HOUSE, true, 'club', 'Club');
    if (!invite.ok) throw new Error(invite.problems.join());
    expect(await publish()).toEqual({ ok: false, problems: ['owner'] });
    expect(cardsOf(await desk.communityCards(true))).toEqual([saved]);
    expect(cardsOf(await desk.communityCards(false))).toEqual([]);

    const owner = wallet('ac');
    expect((await desk.acceptInvitation(owner, invite.token)).ok).toBe(true);
    expect(cardOf(await publish()).published).toBe(true);
    const encounter = {
      communityId: 'club',
      title: 'Test',
      start: '2031-02-01',
      mode: 'online',
      where: 'Lab',
    };
    expect(await desk.createRitual(owner, encounter, false)).toMatchObject({
      ok: true,
      ritual: { communityId: 'club' },
    });
  });

  it('keeps a card published before without an owner, and once retired asks for one', async () => {
    const { desk, sqlite } = scene();
    sqlite.exec(
      `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
         places, links, published, edited_by, edited_at)
       VALUES ('club', 'Old', 'k', 'k', 's', 's', '["madrid"]', '[]', 1, '${HOUSE}',
               '2026-12-01T09:30:00.000Z')`,
    );
    const save = (over: Record<string, unknown>) =>
      desk.putCommunityCard(HOUSE, true, sent({ communityId: 'club', ...over }));
    expect(cardOf(await save({ name: 'New', published: true }))).toMatchObject({
      name: 'New',
      published: true,
    });
    expect(cardsOf(await desk.communityCards(false)).map((card) => card.name)).toEqual(['New']);
    expect(cardOf(await save({ published: false })).published).toBe(false);
    expect(await save({ published: true })).toEqual({ ok: false, problems: ['owner'] });
    await own(desk, 'club');
    expect(cardOf(await save({ published: true })).published).toBe(true);
  });

  it('saves a card for the house alone, and answers it with the wallet and the instant', async () => {
    const { desk, sqlite } = scene();
    await own(desk, String(sent()['communityId']));
    const card = cardOf(await desk.putCommunityCard(HOUSE, true, sent({ name: ' Numen Games ' })));
    expect(card).toMatchObject({
      communityId: 'numen-games',
      name: 'Numen Games',
      kind: { es: 'Estudio', en: 'Studio' },
      summary: { es: 'Hacemos mundos.', en: 'We make worlds.' },
      places: ['valencia', 'online'],
      links: [{ label: 'Site', href: 'https://numen.games/' }],
      published: true,
      editedBy: HOUSE,
    });
    expect(new Date(card.editedAt).toISOString()).toBe(card.editedAt);
    expect(
      sqlite
        .prepare(
          'SELECT community_id, name, places, links, published, edited_by FROM community_cards',
        )
        .all()
        .map((row) => ({ ...row })),
    ).toEqual([
      {
        community_id: 'numen-games',
        name: 'Numen Games',
        places: '["valencia","online"]',
        links: '[{"label":"Site","href":"https://numen.games/"}]',
        published: 1,
        edited_by: HOUSE,
      },
    ]);
  });

  it('replaces the card whole when saved again, whoever of the house saves it', async () => {
    const { desk, sqlite } = scene();
    await own(desk, String(sent()['communityId']));
    expect((await desk.putCommunityCard(HOUSE, true, sent())).ok).toBe(true);
    const second = cardOf(
      await desk.putCommunityCard(
        wallet('98'),
        true,
        sent({ name: 'Numen', published: false, links: [], places: ['mesa'] }),
      ),
    );
    expect(second).toMatchObject({
      name: 'Numen',
      published: false,
      links: [],
      editedBy: wallet('98'),
    });
    expect(count(sqlite, 'community_cards')).toBe(1);
    expect(cardsOf(await desk.communityCards(true))).toEqual([second]);
  });

  it('refuses anyone who is not the house, and writes nothing', async () => {
    const { desk, sqlite } = scene();
    const notHouse = { ok: false, problems: [COMMUNITY_CARD_PROBLEMS.notHouse] };
    expect(await desk.putCommunityCard(PABLO, undefined, sent())).toEqual(notHouse);
    expect(await desk.putCommunityCard(PABLO, false, sent())).toEqual(notHouse);
    expect(count(sqlite, 'community_cards')).toBe(0);
  });

  it('answers a bad argument in words, never a throw, and writes nothing', async () => {
    const { desk, sqlite } = scene();
    expect(await desk.putCommunityCard('nobody', 'yes', {})).toEqual({
      ok: false,
      problems: [
        COMMUNITY_CARD_PROBLEMS.wallet,
        ORG_PROBLEMS.house,
        COMMUNITY_CARD_PROBLEMS.community,
        COMMUNITY_CARD_PROBLEMS.name,
        COMMUNITY_CARD_PROBLEMS.kind,
        COMMUNITY_CARD_PROBLEMS.summary,
        COMMUNITY_CARD_PROBLEMS.places,
        COMMUNITY_CARD_PROBLEMS.links,
        COMMUNITY_CARD_PROBLEMS.published,
      ],
    });
    expect(await desk.putCommunityCard(HOUSE, true, sent({ places: ['nowhere'] }))).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.places],
    });
    expect(await desk.putCommunityCard(PABLO, false, undefined)).toMatchObject({ ok: false });
    expect(count(sqlite, 'community_cards')).toBe(0);
  });
});

describe('the account desk: the community cards', () => {
  it('answers an empty list before any card', async () => {
    const { desk } = scene();
    expect(await desk.communityCards(true)).toEqual({ ok: true, cards: [] });
    expect(await desk.communityCards()).toEqual({ ok: true, cards: [] });
  });

  it('lists every card, by id, to the house', async () => {
    const { desk } = scene();
    await desk.putCommunityCard(HOUSE, true, sent({ communityId: 'zeta', published: false }));
    await own(desk, 'alpha');
    await desk.putCommunityCard(HOUSE, true, sent({ communityId: 'alpha' }));
    await own(desk, 'mid');
    await desk.putCommunityCard(HOUSE, true, sent({ communityId: 'mid' }));
    expect(
      cardsOf(await desk.communityCards(true)).map((c) => [c.communityId, c.published]),
    ).toEqual([
      ['alpha', true],
      ['mid', true],
      ['zeta', false],
    ]);
  });

  it('lists only the published ones to anyone else — anything but true is anyone else', async () => {
    const { desk } = scene();
    await desk.putCommunityCard(HOUSE, true, sent({ communityId: 'zeta', published: false }));
    await own(desk, 'alpha');
    await desk.putCommunityCard(HOUSE, true, sent({ communityId: 'alpha' }));
    for (const house of [undefined, false, 'true', 1, null]) {
      expect(
        cardsOf(await desk.communityCards(house)).map((c) => c.communityId),
        String(house),
      ).toEqual(['alpha']);
    }
  });

  it('fails closed on a row the schema does not promise', async () => {
    const { desk, sqlite } = scene();
    const put = (places: string, links: string): void => {
      sqlite.exec('DELETE FROM community_cards');
      sqlite
        .prepare(
          `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
             places, links, published, edited_by, edited_at)
           VALUES ('a', 'A', 'k', 'k', 's', 's', ?, ?, 1, '${HOUSE}', '2026-12-01T09:30:00.000Z')`,
        )
        .run(places, links);
    };
    put('["nowhere"]', '[]');
    await expect(desk.communityCards(true)).rejects.toThrow(/community card/);
    put('["madrid"]', '[{"label":"x","href":"http://a.io"}]');
    await expect(desk.communityCards(true)).rejects.toThrow(/community card/);
    put('["madrid"]', '[]');
    sqlite.exec('UPDATE community_cards SET published = 1');
    expect(cardsOf(await desk.communityCards())).toHaveLength(1);
  });
});

describe('the day a community joined (D-142, migration 0041)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is the UTC day of an instant, and a 29 February joins on 1 March', () => {
    expect(joinedDay('2026-12-21T23:59:59.999Z')).toBe('2026-12-21');
    expect(joinedDay('2028-02-29T10:00:00.000Z')).toBe('2028-03-01');
    expect(joinedDay('2027-02-28T10:00:00.000Z')).toBe('2027-02-28');
  });

  it('is written when the card is first saved, and a later save never moves it', async () => {
    const { desk, sqlite } = scene();
    await own(desk, String(sent()['communityId']));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-10T08:00:00.000Z'));
    const first = cardOf(await desk.putCommunityCard(HOUSE, true, sent()));
    expect(first.joined).toBe('2026-03-10');
    vi.setSystemTime(new Date('2027-01-05T08:00:00.000Z'));
    const second = cardOf(await desk.putCommunityCard(HOUSE, true, sent({ name: 'Numen' })));
    expect(second.joined).toBe('2026-03-10');
    expect(second.editedAt).toBe('2027-01-05T08:00:00.000Z');
    expect(sqlite.prepare('SELECT created_at FROM community_cards').get()?.['created_at']).toBe(
      '2026-03-10T08:00:00.000Z',
    );
    expect(cardsOf(await desk.communityCards(true)).map(({ joined }) => joined)).toEqual([
      '2026-03-10',
    ]);
  });

  it('falls back on the day of the last save for a card written without it', async () => {
    const { desk, sqlite } = scene();
    sqlite.exec(
      `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
         places, links, published, edited_by, edited_at)
       VALUES ('a', 'A', 'k', 'k', 's', 's', '["madrid"]', '[]', 1, '${HOUSE}', '2026-12-01T09:30:00.000Z')`,
    );
    expect(cardsOf(await desk.communityCards(true))[0]?.joined).toBe('2026-12-01');
  });

  it('refuses at the database a day that is not an instant', () => {
    const { sqlite } = scene();
    expect(() =>
      sqlite.exec(
        `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
           places, links, published, edited_by, edited_at, created_at)
         VALUES ('a', 'A', 'k', 'k', 's', 's', '["madrid"]', '[]', 1, '${HOUSE}',
                 '2026-12-01T09:30:00.000Z', '2026-12-01')`,
      ),
    ).toThrow(/CHECK/);
  });
});

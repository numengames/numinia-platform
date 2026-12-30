/**
 * House community cards (2026-12-01) in the fixture desk: the house writes a
 * card, a second write replaces it, and only the house reads the unpublished
 * ones. Mirrors lib/__tests__/accounts-fixture-fields.test.ts.
 */

import { describe, expect, it } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import type {
  AccountDesk,
  DeskCommunityCard,
  DeskCommunityCardAnswer,
  DeskCommunityCardInput,
} from '../accounts';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';
import { COMMUNITY_CARD_PROBLEMS } from '../community-cards';

const NOW = new Date('2026-12-01T10:00:00.000Z');
const HOUSE = `0x${'99'.repeat(20)}`;
const seed = deskSeed as unknown as AccountsSeed;

type Loose = {
  [K in keyof AccountDesk]: (...args: unknown[]) => ReturnType<AccountDesk[K]>;
};
const desk = (): Loose => createAccountsFixtureDesk(seed, () => NOW) as unknown as Loose;
const problems = (answer: DeskCommunityCardAnswer): readonly string[] =>
  (answer as { ok: false; problems: readonly string[] }).problems;

const listed = async (d: Loose, house: unknown): Promise<readonly DeskCommunityCard[]> => {
  const out = await d.communityCards(house);
  if (!out.ok) throw new Error(out.problems.join());
  return out.cards;
};

const card = (extra: Partial<DeskCommunityCardInput> = {}): DeskCommunityCardInput => ({
  communityId: 'vic',
  name: 'Vic',
  kind: { es: 'Comunidad', en: 'Community' },
  summary: { es: 'Un buen sitio', en: 'A good place' },
  places: ['madrid'],
  links: [],
  published: true,
  ...extra,
});

async function withOwners(...ids: string[]): Promise<Loose> {
  const d = desk();
  for (const id of ids) {
    expect((await d.appointStandIn(HOUSE, true, id, HOUSE, id)).ok).toBe(true);
  }
  return d;
}

describe('the house writes a card', () => {
  it('answers the card with who wrote it and when, and the till lists it', async () => {
    const d = await withOwners('vic');
    const out = await d.putCommunityCard(HOUSE, true, card());
    expect(out).toEqual({
      ok: true,
      card: {
        ...card(),
        editedBy: HOUSE,
        editedAt: NOW.toISOString(),
        joined: NOW.toISOString().slice(0, 10),
      },
    });
    expect(await d.communityCards(true)).toEqual({
      ok: true,
      cards: [(out as { card: unknown }).card],
    });
  });

  it('keeps the wallet in lowercase and the answer apart from what the fixture keeps', async () => {
    const d = await withOwners('vic');
    const out = (await d.putCommunityCard(`0x${'AB'.repeat(20)}`, true, card())) as {
      card: { editedBy: string; name: string };
    };
    expect(out.card.editedBy).toBe(`0x${'ab'.repeat(20)}`);
    out.card.name = 'changed';
    expect((await listed(d, true))[0]?.name).toBe('Vic');
  });

  it('replaces the card of the same community, whole', async () => {
    const d = await withOwners('vic');
    await d.putCommunityCard(HOUSE, true, card({ places: ['madrid', 'online'] }));
    await d.putCommunityCard(HOUSE, true, card({ name: 'Vic 2', places: ['tba'] }));
    const cards = await listed(d, true);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ name: 'Vic 2', places: ['tba'] });
  });

  it('keeps the day the card was first saved when it is saved again', async () => {
    const d = await withOwners('vic');
    await d.putCommunityCard(HOUSE, true, card());
    const joined = (await listed(d, true))[0]?.joined;
    expect(joined).toBe(NOW.toISOString().slice(0, 10));
    await d.putCommunityCard(HOUSE, true, { ...card({ name: 'Vic 2' }), joined: '1999-01-01' });
    expect((await listed(d, true))[0]?.joined).toBe(joined);
  });
});

describe('who reads the cards', () => {
  it('hides a closed community from everyone but the house, until it is restored', async () => {
    const d = await withOwners('oak');
    const saved = await d.putCommunityCard(HOUSE, true, card({ communityId: 'oak' }));
    if (!saved.ok) throw new Error(saved.problems.join());
    expect((await d.closeCommunity(HOUSE, 'oak', true)).ok).toBe(true);
    expect(await listed(d, false)).toEqual([]);
    expect(await listed(d, true)).toEqual([saved.card]);
    expect((await d.restoreCommunity(HOUSE, 'oak', true)).ok).toBe(true);
    expect(await listed(d, false)).toEqual([saved.card]);
  });

  it('lists them by community id, and only the published ones unless it is the house', async () => {
    const d = await withOwners('zeta', 'media');
    await d.putCommunityCard(HOUSE, true, card({ communityId: 'zeta' }));
    await d.putCommunityCard(HOUSE, true, card({ communityId: 'alfa', published: false }));
    await d.putCommunityCard(HOUSE, true, card({ communityId: 'media' }));
    const ids = async (house: unknown) => (await listed(d, house)).map((c) => c.communityId);
    expect(await ids(true)).toEqual(['alfa', 'media', 'zeta']);
    expect(await ids(false)).toEqual(['media', 'zeta']);
    expect(await ids('yes')).toEqual(['media', 'zeta']);
  });

  it('lists nothing while the house has written nothing', async () => {
    expect(await desk().communityCards(true)).toEqual({ ok: true, cards: [] });
  });
});

describe('what the till refuses', () => {
  it('refuses publication without an owner and leaves no card behind', async () => {
    const d = desk();
    expect((await d.ensureCommunityTeam(HOUSE, true, 'vic', 'Vic')).ok).toBe(true);
    expect(await d.putCommunityCard(HOUSE, true, card())).toEqual({
      ok: false,
      problems: ['owner'],
    });
    expect(await listed(d, true)).toEqual([]);
  });

  it('keeps the original draft through a refused publication and an accepted invitation', async () => {
    const d = desk();
    const owner = `0x${'ac'.repeat(20)}`;
    const saved = await d.putCommunityCard(HOUSE, true, card({ published: false }));
    if (!saved.ok) throw new Error(saved.problems.join());
    const invite = await d.inviteOwner(HOUSE, true, 'vic', 'Vic');
    if (!invite.ok) throw new Error(invite.problems.join());
    expect(problems(await d.putCommunityCard(HOUSE, true, card()))).toEqual(['owner']);
    expect(await listed(d, true)).toStrictEqual([saved.card]);
    expect((await d.acceptInvitation(owner, invite.token)).ok).toBe(true);
    expect((await d.putCommunityCard(HOUSE, true, card())).ok).toBe(true);
    expect(await listed(d, false)).toHaveLength(1);
  });

  it('creates an unpublished card from the face of a community without an owner', async () => {
    const d = desk();
    const face = {
      communityId: 'oak',
      name: 'Oak',
      places: ['online'],
      does: { es: '', en: '' },
      kind: { es: 'Colectivo', en: 'Collective' },
      summary: { es: 'Sala', en: 'Room' },
      links: [],
      logo: null,
      base: { published: true },
    };
    const account = `acc_t_${'0'.repeat(32)}`;
    const out = await d.editCommunityFace(HOUSE, true, account, face);
    expect(out).toMatchObject({ ok: true, card: { published: false } });
    expect(await listed(d, false)).toEqual([]);
  });

  it('whoever is not the house, a bad wallet or house flag, and a card out of shape', async () => {
    const d = desk();
    expect(problems(await d.putCommunityCard(HOUSE, false, card()))).toEqual([
      COMMUNITY_CARD_PROBLEMS.notHouse,
    ]);
    expect(problems(await d.putCommunityCard('nope', true, card())).length).toBeGreaterThan(0);
    expect(problems(await d.putCommunityCard(HOUSE, 'yes', card())).length).toBeGreaterThan(0);
    expect(problems(await d.putCommunityCard(HOUSE, true, card({ name: '' })))).toEqual([
      COMMUNITY_CARD_PROBLEMS.name,
    ]);
    expect(await d.communityCards(true)).toEqual({ ok: true, cards: [] });
  });
});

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

describe('the house writes a card', () => {
  it('answers the card with who wrote it and when, and the till lists it', async () => {
    const d = desk();
    const out = await d.putCommunityCard(HOUSE, true, card());
    expect(out).toEqual({
      ok: true,
      card: { ...card(), editedBy: HOUSE, editedAt: NOW.toISOString() },
    });
    expect(await d.communityCards(true)).toEqual({
      ok: true,
      cards: [(out as { card: unknown }).card],
    });
  });

  it('keeps the wallet in lowercase and the answer apart from what the fixture keeps', async () => {
    const d = desk();
    const out = (await d.putCommunityCard(`0x${'AB'.repeat(20)}`, true, card())) as {
      card: { editedBy: string; name: string };
    };
    expect(out.card.editedBy).toBe(`0x${'ab'.repeat(20)}`);
    out.card.name = 'changed';
    expect((await listed(d, true))[0]?.name).toBe('Vic');
  });

  it('replaces the card of the same community, whole', async () => {
    const d = desk();
    await d.putCommunityCard(HOUSE, true, card({ places: ['madrid', 'online'] }));
    await d.putCommunityCard(HOUSE, true, card({ name: 'Vic 2', places: ['tba'] }));
    const cards = await listed(d, true);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ name: 'Vic 2', places: ['tba'] });
  });
});

describe('who reads the cards', () => {
  it('lists them by community id, and only the published ones unless it is the house', async () => {
    const d = desk();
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

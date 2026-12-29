/** Who owns a world and who may see it: the rule itself, on invented communities and tills. */

import { describe, expect, it } from 'vitest';
import type { Community, Sede } from '../communities';
import {
  HOUSE_KEEPER,
  HOUSE_ONLY,
  maySee,
  namedWorlds,
  ownerRules,
  shownCommunities,
  sightOf,
  type OwnerDesk,
} from '../world-owner';

const community = (id: string, rest: Partial<Community>): Community =>
  ({ id, name: id.toUpperCase(), ...rest }) as Community;
const sede = (world?: string): Sede => ({ href: 'https://x.test/', name: undefined, world });
const account = async (id: string) => `derived-${id}`;

const till = (home: unknown, mine: unknown = { ok: false }): OwnerDesk => ({
  homeOf: async () => ({ ok: true, home, manage: false }),
  worldsOf: async () => mine,
});
const WALLET = '0x00000000000000000000000000000000000000D1';

describe('the worlds communities declare', () => {
  it('belong to who declares them, a home before anyone’s other worlds', async () => {
    const rules = await ownerRules(
      [
        community('one', { team: 'team-one', sede: sede('a'), worlds: [sede('b'), sede('c')] }),
        community('two', { sede: sede('b') }),
        community('three', { sede: sede() }),
      ] as Community[],
      account,
    );
    expect(rules.house).toEqual(HOUSE_KEEPER);
    expect([...rules.homes]).toEqual([
      ['a', { accountId: 'team-one', accountName: 'ONE' }],
      ['b', { accountId: 'derived-two', accountName: 'TWO' }],
      ['c', { accountId: 'team-one', accountName: 'ONE' }],
    ]);
  });

  it('stay public, and declaring one gives nobody but the house the right to manage it', async () => {
    const rules = await ownerRules([community('one', { sede: sede('a') })], account);
    // Even a member of the account that declares it: the till has not placed it.
    const member = await sightOf(
      till(null, { ok: true }),
      'a',
      { wallet: WALLET, house: false },
      rules,
    );
    expect(member).toMatchObject({ placed: false, manage: false, home: { private: false } });
    expect(maySee(member)).toBe(true);
    const house = await sightOf(till(null), 'a', { wallet: WALLET, house: true }, rules);
    expect(house?.manage).toBe(true);
  });
});

describe('a world nobody claimed', () => {
  it('is private: only the members of the keeper and the house see it', async () => {
    const as = (asker: { wallet: string; house: boolean } | null, mine: unknown) =>
      sightOf(till(null, mine), 'x', asker, HOUSE_ONLY);
    expect(maySee(await as(null, { ok: true }))).toBe(false);
    expect(maySee(await as({ wallet: WALLET, house: false }, { ok: false }))).toBe(false);
    expect(maySee(await as({ wallet: WALLET, house: false }, 'x'))).toBe(false);
    expect(maySee(await as({ wallet: WALLET, house: false }, { ok: true }))).toBe(true);
    expect(maySee(await as({ wallet: WALLET, house: true }, { ok: false }))).toBe(true);
  });
});

describe('a till that cannot say', () => {
  it('means the world is not shown', async () => {
    const down: OwnerDesk = {
      homeOf: async () => {
        throw new Error('down');
      },
      worldsOf: async () => null,
    };
    const answers: OwnerDesk[] = [
      down,
      { ...down, homeOf: async () => null },
      { ...down, homeOf: async () => ({ ok: false }) },
      till('x'),
      till({ accountId: '' }),
      till({ accountId: 'a', accountName: '' }),
    ];
    for (const desk of [null, ...answers]) {
      expect(maySee(await sightOf(desk, 'x', null, HOUSE_ONLY))).toBe(false);
    }
  });

  it('a placement without a date still has one', async () => {
    const sight = await sightOf(till({ accountId: 'a', accountName: 'A' }), 'x', null, HOUSE_ONLY);
    expect(sight?.home.placedAt).toBe('1970-01-01T00:00:00.000Z');
  });
});

describe('the communities as somebody may see them', () => {
  const one = community('one', { sede: sede('a'), worlds: [sede('b'), sede()] });
  const two = community('two', { sede: sede('c') });

  it('lose the hidden worlds, and keep everything else', () => {
    expect(shownCommunities([one, two], new Set())).toEqual([one, two]);
    const [first, second] = shownCommunities([one, two], new Set(['b', 'c']));
    expect(first?.sede).toEqual(one.sede);
    expect(first?.worlds).toHaveLength(1);
    expect(second?.sede).toBeUndefined();
    expect(second?.worlds).toEqual([]);
  });

  it('names each world once', () => {
    expect(namedWorlds([one, two, one, community('none', {})])).toEqual(['a', 'b', 'c']);
  });
});

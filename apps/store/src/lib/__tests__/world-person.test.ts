/** A world that belongs to a person: the readers and the fixture desk. Invented data. */

import { describe, expect, it } from 'vitest';
import seed from '../../../fixtures/accounts/desk.json';
import type { AccountsSeed } from '../accounts-fixture';
import { createAccountsFixtureDesk } from '../accounts-fixture';
import { readHomes, readWorldPage } from '../mundos';
import { myWorlds } from '../my-worlds';
import type { AccountDesk } from '../accounts';
import { HOUSE_ONLY, ownerLabel, sightOf } from '../world-owner';

const HOUSE = '0x00000000000000000000000000000000000000d3';
const OWNER = '0x98c9c09392daf0a9dc9b6b2bbad8874393bf6e1f';
const OTHER = '0x00000000000000000000000000000000000000d1';
const ACCOUNT = `acc_p_${OWNER.slice(2, 26)}`;

const desk = () =>
  createAccountsFixtureDesk({
    ...seed,
    homes: [{ worldId: 'hive', accountId: OWNER, placedDaysAgo: 1, private: true }],
  } as unknown as AccountsSeed);

describe('the fixture desk and a person’s world', () => {
  it('names them only by their public name, and lets only them and the house act', async () => {
    const till = desk();
    const home = await till.homeOf('hive', OWNER, false);
    expect(home).toMatchObject({
      home: { accountId: ACCOUNT, accountName: 'Admin de TRGCON (prueba)', person: true },
      manage: true,
    });
    expect(JSON.stringify(home)).not.toContain(OWNER);
    expect(JSON.stringify(await till.placements(HOUSE, true))).not.toContain(OWNER);
    expect(await till.homeOf('hive', OTHER, false)).toMatchObject({ manage: false });
    expect(await till.worldsOf(OWNER, false, ACCOUNT)).toMatchObject({
      worlds: [{ worldId: 'hive' }],
    });
    expect(await till.worldsOf(HOUSE, true, ACCOUNT)).toMatchObject({ ok: true });
    expect((await till.worldsOf(OTHER, false, ACCOUNT)).ok).toBe(false);
    expect((await till.setWorldPrivacy(OTHER, false, 'hive', false)).ok).toBe(false);
    expect((await till.setWorldPrivacy(OWNER, false, 'hive', false)).ok).toBe(true);
  });

  it('gives a world to a person the site has seen, private, and once', async () => {
    const till = desk();
    const lucia = '0x00000000000000000000000000000000000000a1';
    expect((await till.placeWorld(HOUSE, true, ['forge'], OTHER)).ok).toBe(false);
    expect((await till.placeWorld(HOUSE, true, ['forge', 'hive'], lucia)).ok).toBe(true);
    expect((await till.placeWorld(HOUSE, true, ['forge'], lucia)).ok).toBe(true);
    expect(await till.homeOf('forge', lucia, false)).toMatchObject({
      home: { private: true, person: true },
      manage: true,
    });
    expect(await till.homeOf('hive', OWNER, false)).toMatchObject({ manage: false });
    expect(await till.worldsOf(HOUSE, true, `acc_p_${lucia.slice(2, 26)}`)).toMatchObject({
      worlds: [{ worldId: 'forge' }, { worldId: 'hive' }],
    });
  });
});

describe('reading a person’s world', () => {
  const home = { worldId: 'hive', accountId: 'a', accountName: '', placedAt: 'x', person: true };

  it('accepts no name only from a person', () => {
    expect(readHomes({ homes: [home] })).toEqual([home]);
    expect(readHomes({ homes: [{ ...home, person: false }] })).toBeNull();
    const page = { worldId: 'hive', manage: false, home: { ...home, accountId: '' } };
    expect(readWorldPage(page)?.home).toMatchObject({ person: true, accountName: '' });
    expect(readWorldPage({ ...page, home: { ...page.home, person: false } })).toBeNull();
    expect(readWorldPage({ ...page, home: { person: true } })).toBeNull();
    expect(readWorldPage({ ...page, home: 'x' })).toBeNull();
  });

  it('judges it by the till’s answer, and calls them a person with no name', async () => {
    const answering = (entry: unknown) => ({
      homeOf: async () => ({ ok: true, home: entry, manage: false }),
      worldsOf: async () => null,
    });
    expect(await sightOf(answering(home), 'hive', null, HOUSE_ONLY)).toMatchObject({
      home: { accountName: '', person: true },
    });
    for (const odd of [
      { ...home, person: false },
      { ...home, accountName: 3 },
    ]) {
      expect(await sightOf(answering(odd), 'hive', null, HOUSE_ONLY)).toBeNull();
    }
    expect(ownerLabel('', 'es')).toBe('Una persona');
    expect(ownerLabel('Ada', 'en')).toBe('Ada');
  });

  it('reads no worlds at all when their own cannot be asked', async () => {
    const till = {
      overview: async () => ({ accounts: [{ id: 'p', kind: 'personal' }] }),
      worldsOf: async () => {
        throw new Error('down');
      },
    } as unknown as AccountDesk;
    expect(await myWorlds(till, OWNER)).toBeNull();
  });
});

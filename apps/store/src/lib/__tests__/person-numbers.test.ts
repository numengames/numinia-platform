/**
 * The web's data layer takes a person number (`per_` + 32 hex) wherever it
 * takes a wallet address, and refuses everything else.
 */

import { describe, expect, it, vi } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import priceSeed from '../../../fixtures/prices/desk.json';
import { isWallet, shortWallet, walletOf } from '../accounts';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';
import { readSaldoRequest } from '../accounts-source';
import { readStandInBody } from '../community-invitation-doors';
import { readRequest } from '../community-requests-client';
import { ranksOf } from '../member-ranks';
import { matchesSearch } from '../panel-people';
import { BY_PROBLEM, type DeskDraft } from '../prices';
import { DEFAULT_RULES } from '../prices-data';
import { createFixtureDesk, type FixtureSeed } from '../prices-fixture';

const ADDRESS = `0x${'ab'.repeat(20)}`;
const MIXED = `0x${'Ab'.repeat(20)}`;
const PERSON = `per_${'0f'.repeat(16)}`;
const MALFORMED = [
  `per_${'0'.repeat(31)}`,
  `per_${'0'.repeat(33)}`,
  `per_${'AB'.repeat(16)}`,
  `per_${'g'.repeat(32)}`,
  `0x${'a'.repeat(39)}`,
  'per_',
  'nope',
];

describe('typed and sent numbers', () => {
  it('reads both, lowercasing an address as before', () => {
    expect(walletOf(` ${MIXED} `)).toBe(ADDRESS);
    expect(walletOf(PERSON)).toBe(PERSON);
    for (const bad of MALFORMED) {
      expect(isWallet(bad), bad).toBe(false);
      expect(walletOf(bad), bad).toBeNull();
    }
  });

  it('takes both in a POST to /api/saldo', () => {
    const post = (wallet: string) =>
      readSaldoRequest({ action: 'set-member', accountId: 'a', wallet, role: 'member' });
    expect(post(MIXED)).toMatchObject({ ok: true, request: { wallet: ADDRESS } });
    expect(post(PERSON)).toMatchObject({ ok: true, request: { wallet: PERSON } });
    for (const bad of MALFORMED) expect(post(bad), bad).toMatchObject({ ok: false });
  });

  it('takes both as the Oracle who stands in', () => {
    const read = (wallet: string) => readStandInBody({ community: 'reset', wallet });
    expect(read(PERSON)?.wallet).toBe(PERSON);
    expect(read(ADDRESS)?.wallet).toBe(ADDRESS);
    for (const bad of MALFORMED) expect(read(bad), bad).toBeNull();
  });
});

describe('what the screens read', () => {
  const request = {
    id: `req_${'0'.repeat(32)}`,
    communityId: 'reset',
    kind: 'claim',
    note: '',
    state: 'open',
    createdAt: '2026-10-17T10:00:00.000Z',
    decidedAt: null,
    decidedBy: null,
  } as const;

  it('reads a community request from either', () => {
    for (const wallet of [ADDRESS, PERSON]) {
      expect(readRequest({ ...request, wallet })?.wallet).toBe(wallet);
    }
    for (const wallet of [...MALFORMED, MIXED]) {
      expect(readRequest({ ...request, wallet }), wallet).toBeNull();
    }
  });

  it('asks the rank of either and never of anything else', async () => {
    const census = vi.fn(async () => 'citizen' as const);
    const ranks = await ranksOf([PERSON, ADDRESS, 'per_nope'], { isOracle: () => false, census });
    expect(ranks).toEqual({ [PERSON]: 'citizen', [ADDRESS]: 'citizen', per_nope: null });
    expect(census).toHaveBeenCalledTimes(2);
  });

  it('finds a person by the short form of the number', () => {
    const member = { wallet: PERSON, roles: [] } as unknown as Parameters<typeof matchesSearch>[0];
    expect(matchesSearch(member, shortWallet(PERSON))).toBe(true);
    expect(matchesSearch(member, 'per_ff…0f0f')).toBe(false);
  });
});

describe('the fixture desks', () => {
  const NOW = new Date('2026-10-16T09:30:00.000Z');

  it('carries a census cursor over either, and refuses another', async () => {
    const desk = createAccountsFixtureDesk(deskSeed as unknown as AccountsSeed, () => NOW);
    const citizens = desk.citizens as unknown as (
      ...args: unknown[]
    ) => ReturnType<NonNullable<typeof desk.citizens>>;
    const from = (number: string) =>
      citizens(ADDRESS, true, '', `2026-10-16T09:30:00.000Z~${number}`);
    expect(await from(PERSON)).toMatchObject({ ok: true });
    expect(await from(ADDRESS)).toMatchObject({ ok: true });
    for (const bad of [...MALFORMED, MIXED]) {
      expect(await from(bad), bad).toMatchObject({ ok: false });
    }
  });

  it('lets either publish a price', async () => {
    const at = () => new Date('2026-10-13T10:00:00.000Z');
    const draft: DeskDraft = {
      startsOn: '2026-10-14',
      sizes: {
        small: { runningCentsPerDay: 20, stoppedCentsPerDay: 2 },
        medium: { runningCentsPerDay: 75, stoppedCentsPerDay: 5 },
        large: { runningCentsPerDay: 180, stoppedCentsPerDay: 10 },
        '2g': { runningCentsPerDay: 60, stoppedCentsPerDay: 5 },
      },
      rules: { ...DEFAULT_RULES, quickTopupsCents: [...DEFAULT_RULES.quickTopupsCents] },
      basis: null,
    };
    const publish = (by: string) =>
      createFixtureDesk(priceSeed as unknown as FixtureSeed, at).schedule(draft, by);
    expect(await publish(PERSON)).toMatchObject({ ok: true });
    expect(await publish('per_nope')).toEqual({ ok: false, problems: [BY_PROBLEM] });
  });
});

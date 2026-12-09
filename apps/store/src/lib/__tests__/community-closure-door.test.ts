/**
 * Closing a community (D-131), the store's door to the till: each call read by shape, the
 * refusals turned into statuses, and the lists' hidden accounts.
 */

import { describe, expect, it } from 'vitest';
import type { AccountDesk, Asker, DeskClosure } from '../accounts';
import {
  closedAccounts,
  closureOf,
  openClosure,
  readClosures,
  undoClosure,
} from '../community-closure-door';

const HOUSE: Asker = { wallet: `0x${'A9'.repeat(20)}`, house: true };
const quiet = (): void => undefined;

const closure = (extra: Partial<DeskClosure> = {}): DeskClosure => ({
  communityId: 'vic',
  accountId: 'acc_t_vic',
  state: 'trash',
  requestedAt: '2026-12-09T10:00:00.000Z',
  restoreUntil: '2027-01-08T10:00:00.000Z',
  booksLockedUntil: null,
  refunds: [{ amountCents: 500, state: 'due' }],
  ...extra,
});

const deskOf = (parts: Record<string, unknown>): AccountDesk => parts as unknown as AccountDesk;
const throwing = (message: string) => async (): Promise<never> => {
  throw new Error(message);
};

describe('readClosures', () => {
  it('reads the closures, asking as the house says', async () => {
    const asked: unknown[] = [];
    const desk = deskOf({
      closures: async (house: unknown) => {
        asked.push(house);
        return { ok: true, closures: [closure()] };
      },
    });
    expect(await readClosures(desk, true, quiet)).toEqual({ ok: true, value: [closure()] });
    expect(asked).toEqual([true]);
  });

  it('says 503 without a till or with an older one, 502 when it fails or answers badly', async () => {
    expect(await readClosures(null, true, quiet)).toMatchObject({ ok: false, status: 503 });
    const old = deskOf({
      closures: throwing('The desk does not implement the method "closures".'),
    });
    expect(await readClosures(old, true, quiet)).toMatchObject({ ok: false, status: 503 });
    const down = deskOf({ closures: throwing('down') });
    expect(await readClosures(down, true, quiet)).toMatchObject({ ok: false, status: 502 });
    const odd = deskOf({ closures: async () => ({ ok: true, closures: [{ communityId: 7 }] }) });
    expect(await readClosures(odd, true, quiet)).toMatchObject({ ok: false, status: 502 });
  });

  it('turns the till’s refusal into 403 when it is about the house, 409 otherwise', async () => {
    const house = deskOf({
      closures: async () => ({ ok: false, problems: ['only the house reads the closures'] }),
    });
    expect(await readClosures(house, false, quiet)).toEqual({
      ok: false,
      status: 403,
      problems: ['only the house reads the closures'],
    });
    const other = deskOf({
      closures: async () => ({ ok: false, problems: ['house must be a boolean'] }),
    });
    expect(await readClosures(other, false, quiet)).toMatchObject({ status: 403 });
    const plain = deskOf({ closures: async () => ({ ok: false, problems: ['no'] }) });
    expect(await readClosures(plain, false, quiet)).toMatchObject({ status: 409 });
  });
});

describe('closedAccounts', () => {
  it('names the accounts of closed communities, and nothing when the till cannot say', async () => {
    const desk = deskOf({
      closures: async () => ({
        ok: true,
        closures: [closure(), closure({ accountId: 'acc_t_back', state: 'restored' })],
      }),
    });
    expect([...(await closedAccounts(desk, true, quiet))]).toEqual(['acc_t_vic']);
    expect((await closedAccounts(null, true, quiet)).size).toBe(0);
  });

  it('adds the legacy accounts (deleted before closing existed), whether or not the till can say', async () => {
    const desk = deskOf({
      closures: async () => ({ ok: true, closures: [closure()] }),
    });
    const legacy = new Set(['acc_t_p1']);
    expect([...(await closedAccounts(desk, true, quiet, legacy))].sort()).toEqual([
      'acc_t_p1',
      'acc_t_vic',
    ]);
    expect([...(await closedAccounts(null, true, quiet, legacy))]).toEqual(['acc_t_p1']);
  });
});

describe('closureOf', () => {
  it('is the standing closure of the community, null when it is open, or the failure', async () => {
    const desk = deskOf({
      closures: async () => ({
        ok: true,
        closures: [closure({ state: 'restored' }), closure({ communityId: 'reset' })],
      }),
    });
    expect(await closureOf(desk, true, 'reset', quiet)).toEqual({
      ok: true,
      value: closure({ communityId: 'reset' }),
    });
    expect(await closureOf(desk, true, 'vic', quiet)).toEqual({ ok: true, value: null });
    expect(await closureOf(null, true, 'vic', quiet)).toMatchObject({ ok: false, status: 503 });
  });
});

describe('openClosure and undoClosure', () => {
  it('ask the till as the Oracle’s session, wallet in lower case and the house flag', async () => {
    const calls: unknown[][] = [];
    const desk = deskOf({
      closeCommunity: async (...args: unknown[]) => {
        calls.push(['close', ...args]);
        return { ok: true, closure: closure() };
      },
      restoreCommunity: async (...args: unknown[]) => {
        calls.push(['restore', ...args]);
        return { ok: true, closure: closure({ state: 'restored' }) };
      },
    });
    expect(await openClosure(desk, HOUSE, 'vic', quiet)).toEqual({ ok: true, value: closure() });
    expect(await undoClosure(desk, HOUSE, 'vic', quiet)).toMatchObject({
      ok: true,
      value: { state: 'restored' },
    });
    const wallet = HOUSE.wallet.toLowerCase();
    expect(calls).toEqual([
      ['close', wallet, 'vic', true],
      ['restore', wallet, 'vic', true],
    ]);
  });

  it('say 503 without a till or an older one, 502 when it fails, and carry its refusals', async () => {
    for (const act of [openClosure, undoClosure]) {
      expect(await act(null, HOUSE, 'vic', quiet)).toMatchObject({ ok: false, status: 503 });
    }
    const old = deskOf({
      closeCommunity: throwing('The desk does not implement the method "closeCommunity".'),
      restoreCommunity: throwing('The desk does not implement the method "restoreCommunity".'),
    });
    expect(await openClosure(old, HOUSE, 'vic', quiet)).toMatchObject({ status: 503 });
    expect(await undoClosure(old, HOUSE, 'vic', quiet)).toMatchObject({ status: 503 });
    const down = deskOf({ closeCommunity: throwing('down'), restoreCommunity: throwing('down') });
    expect(await openClosure(down, HOUSE, 'vic', quiet)).toMatchObject({ status: 502 });
    expect(await undoClosure(down, HOUSE, 'vic', quiet)).toMatchObject({ status: 502 });
    const refusing = deskOf({
      closeCommunity: async () => ({
        ok: false,
        problems: ['the community that founded the city cannot be closed'],
      }),
      restoreCommunity: async () => ({ ok: false, problems: ['only the house or an owner may'] }),
    });
    expect(await openClosure(refusing, HOUSE, 'numen-games', quiet)).toEqual({
      ok: false,
      status: 409,
      problems: ['the community that founded the city cannot be closed'],
    });
    expect(await undoClosure(refusing, HOUSE, 'vic', quiet)).toMatchObject({ status: 403 });
  });
});

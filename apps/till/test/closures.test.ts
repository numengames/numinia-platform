/**
 * Closing a community (D-131), the pure part: the three terms, the state of a
 * closure at an instant, the refund orders of a purge, the strip's squares.
 */

import { describe, expect, it } from 'vitest';
import {
  BOOKS_KEPT_YEARS,
  CLOSURE_PROBLEMS,
  FOUNDER_COMMUNITY,
  REFUND_BUSINESS_DAYS,
  TRASH_DAYS,
  booksLockedUntil,
  closureState,
  refundOrders,
  restoreUntil,
  withoutSquare,
} from '../src/lib/closures';
import type { LedgerLine } from '../src/lib/ledger';

const ACCOUNT = 'acc_t_x';

const topup = (
  id: string,
  at: string,
  amountCents: number,
  stripePaymentId: string | null = `pi_${id}`,
): LedgerLine => ({
  id,
  accountId: ACCOUNT,
  kind: 'topup',
  amountCents,
  at,
  vatCents: 0,
  stripePaymentId,
  stripeInvoiceId: null,
});

const gift = (id: string, at: string, amountCents: number): LedgerLine => ({
  id,
  accountId: ACCOUNT,
  kind: 'adjustment',
  amountCents,
  at,
  by: '0x99',
  reason: 'a gift',
  correctsLineId: null,
});

const worldDay = (id: string, at: string, amountCents: number): LedgerLine => ({
  id,
  accountId: ACCOUNT,
  kind: 'world_day',
  amountCents,
  at,
  worldId: 'w',
  machine: 'vps',
  day: '2026-10-13',
  minutesRunning: 1440,
  minutesStopped: 0,
  size: '2g',
  tariffVersionId: 1,
});

const refund = (id: string, at: string, amountCents: number, lotLineId: string): LedgerLine => ({
  id,
  accountId: ACCOUNT,
  kind: 'refund',
  amountCents,
  at,
  lotLineId,
  stripeEventId: `evt_${id}`,
});

describe('the terms: named constants, every one pending the accountant and the lawyer', () => {
  it('names them, not bare numbers', () => {
    expect(TRASH_DAYS).toBe(30);
    expect(BOOKS_KEPT_YEARS).toBe(6);
    expect(REFUND_BUSINESS_DAYS).toBe(10);
    expect(FOUNDER_COMMUNITY).toBe('numen-games');
  });

  it('words the refusals plainly', () => {
    expect(CLOSURE_PROBLEMS).toEqual({
      founder: 'the founding community cannot be closed',
      notOwner: 'only an owner of the community, or the house, may do this',
      noOrganization: 'only the house closes a community that has no organization yet',
      purged: 'the community was purged: a purged closure is final',
      notClosed: 'the community is not closed',
      expired: 'the trash has run out: the community can no longer be restored',
      closed: 'the community is closed: it takes no top-ups',
    });
  });
});

describe('the dates a closure moves between', () => {
  it('restores until TRASH_DAYS days after the request, to the millisecond', () => {
    expect(restoreUntil('2026-12-09T12:15:30.123Z')).toBe('2027-01-08T12:15:30.123Z');
    expect(restoreUntil('2026-12-20T00:00:00.000Z')).toBe('2027-01-19T00:00:00.000Z');
  });

  it('locks the books BOOKS_KEPT_YEARS calendar years after the purge', () => {
    expect(booksLockedUntil('2027-01-08T00:30:00.000Z')).toBe('2033-01-08T00:30:00.000Z');
  });

  it('rolls 29 February to 1 March: later, never earlier', () => {
    expect(booksLockedUntil('2028-02-29T00:00:00.000Z')).toBe('2034-03-01T00:00:00.000Z');
  });

  it('refuses what is not an ISO instant, naming where', () => {
    expect(() => restoreUntil('2026-12-09')).toThrow(RangeError);
    expect(() => restoreUntil('yesterday')).toThrow('restoreUntil: not an ISO instant: yesterday');
    expect(() => booksLockedUntil('')).toThrow('booksLockedUntil: not an ISO instant: ');
    expect(() =>
      closureState(
        { restoreUntil: '2027-01-08T00:00:00.000Z', restoredAt: null, purgedAt: null },
        'now',
      ),
    ).toThrow('closureState: not an ISO instant: now');
  });
});

describe('the state of a closure at an instant', () => {
  const open = { restoreUntil: '2027-01-08T00:00:00.000Z', restoredAt: null, purgedAt: null };

  it('is trash until restoreUntil, exclusive', () => {
    expect(closureState(open, '2026-12-09T12:00:00.000Z')).toBe('trash');
    expect(closureState(open, '2027-01-07T23:59:59.999Z')).toBe('trash');
  });

  it('is due from restoreUntil on, waiting for the night’s purge', () => {
    expect(closureState(open, '2027-01-08T00:00:00.000Z')).toBe('due');
    expect(closureState(open, '2028-01-01T00:00:00.000Z')).toBe('due');
  });

  it('is purged once purged, and restored once restored: final either way', () => {
    const purged = { ...open, purgedAt: '2027-01-09T00:30:00.000Z' };
    expect(closureState(purged, '2027-01-09T00:30:00.000Z')).toBe('purged');
    expect(closureState(purged, '2026-12-09T12:00:00.000Z')).toBe('purged');
    const restored = { ...open, restoredAt: '2026-12-10T00:00:00.000Z' };
    expect(closureState(restored, '2030-01-01T00:00:00.000Z')).toBe('restored');
  });
});

describe('the refund orders of a purge', () => {
  const AT = '2027-01-09T00:30:00.000Z';

  it('is nothing for an account with no lines or no money left', () => {
    expect(refundOrders([], AT)).toEqual([]);
    expect(
      refundOrders(
        [
          topup('a', '2026-10-01T00:00:00.000Z', 1000),
          worldDay('d', '2026-10-02T00:00:00.000Z', -1000),
        ],
        AT,
      ),
    ).toEqual([]);
  });

  it('orders one per top-up lot, for the whole lot when none of it was spent', () => {
    expect(
      refundOrders(
        [
          topup('a', '2026-10-01T00:00:00.000Z', 1000),
          topup('b', '2026-10-05T00:00:00.000Z', 5000),
        ],
        AT,
      ),
    ).toEqual([
      { lotLineId: 'a', stripePaymentId: 'pi_a', amountCents: 1000, state: 'due' },
      { lotLineId: 'b', stripePaymentId: 'pi_b', amountCents: 5000, state: 'due' },
    ]);
  });

  it('gives back only the remainder of a partly spent lot, spent oldest first', () => {
    expect(
      refundOrders(
        [
          topup('a', '2026-10-01T00:00:00.000Z', 1000),
          topup('b', '2026-10-05T00:00:00.000Z', 5000),
          worldDay('d', '2026-10-06T00:00:00.000Z', -1300),
        ],
        AT,
      ),
    ).toEqual([{ lotLineId: 'b', stripePaymentId: 'pi_b', amountCents: 4700, state: 'due' }]);
  });

  it('never gives back a gift of the house — a positive adjustment — but a gift is spent first when older', () => {
    const lines = [
      gift('g', '2026-10-01T00:00:00.000Z', 2000),
      topup('a', '2026-10-02T00:00:00.000Z', 1000),
      worldDay('d', '2026-10-03T00:00:00.000Z', -1500),
    ];
    // the 1500 spent came out of the older gift (2000): the top-up is whole.
    expect(refundOrders(lines, AT)).toEqual([
      { lotLineId: 'a', stripePaymentId: 'pi_a', amountCents: 1000, state: 'due' },
    ]);
    // a gift alone is no order
    expect(refundOrders([gift('g', '2026-10-01T00:00:00.000Z', 2000)], AT)).toEqual([]);
  });

  it('gives back what a refund Stripe already confirmed left of its lot, not the lot', () => {
    expect(
      refundOrders(
        [
          topup('a', '2026-10-01T00:00:00.000Z', 1000),
          refund('r', '2026-10-02T00:00:00.000Z', -1000, 'a'),
          topup('b', '2026-10-03T00:00:00.000Z', 500),
        ],
        AT,
      ),
    ).toEqual([{ lotLineId: 'b', stripePaymentId: 'pi_b', amountCents: 500, state: 'due' }]);
  });

  it('marks a top-up with no payment intent as manual: nothing to send to Stripe', () => {
    expect(refundOrders([topup('a', '2026-10-01T00:00:00.000Z', 1000, null)], AT)).toEqual([
      { lotLineId: 'a', stripePaymentId: null, amountCents: 1000, state: 'manual' },
    ]);
  });

  it('counts only the lines written by the instant', () => {
    expect(
      refundOrders(
        [
          topup('a', '2026-10-01T00:00:00.000Z', 1000),
          topup('later', '2027-02-01T00:00:00.000Z', 700),
        ],
        AT,
      ).map((order) => order.lotLineId),
    ).toEqual(['a']);
  });
});

describe('a strip without a square', () => {
  it('takes the square out of the strip and of its folders, keeping the order', () => {
    expect(
      withoutSquare(
        ['a', 'gone', { folder: 'f-1', name: 'Madrid', items: ['b', 'gone', 'c'] }, 'd'],
        'gone',
      ),
    ).toEqual(['a', { folder: 'f-1', name: 'Madrid', items: ['b', 'c'] }, 'd']);
  });

  it('drops a folder left with no square, and leaves a strip without it as it was', () => {
    expect(withoutSquare([{ folder: 'f-1', name: '', items: ['gone'] }, 'a'], 'gone')).toEqual([
      'a',
    ]);
    expect(withoutSquare(['a', { folder: 'f-1', name: 'X', items: ['b'] }], 'gone')).toEqual([
      'a',
      { folder: 'f-1', name: 'X', items: ['b'] },
    ]);
    expect(withoutSquare([], 'gone')).toEqual([]);
  });
});

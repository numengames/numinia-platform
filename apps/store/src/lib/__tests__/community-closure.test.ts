/**
 * Closing a community (D-131), the pure half: the named terms, which closures hide an
 * account, how the editor reads a closure, and the words dates and money are shown in.
 */

import { describe, expect, it } from 'vitest';
import type { DeskClosure } from '../accounts';
import {
  BOOKS_KEPT_YEARS,
  FOUNDER_COMMUNITY,
  REFUND_BUSINESS_DAYS,
  TRASH_DAYS,
  closedAccountIds,
  closureCard,
  closingOfEntry,
  dayWords,
  euroWords,
  liveClosureOf,
  mayRemoveFromRegister,
  plusYears,
  readClosedEntries,
  trashMsFrom,
  withTerms,
} from '../community-closure';

const closure = (extra: Partial<DeskClosure> = {}): DeskClosure => ({
  communityId: 'vic',
  accountId: 'acc_t_vic',
  state: 'trash',
  requestedAt: '2026-12-09T10:00:00.000Z',
  restoreUntil: '2027-01-08T10:00:00.000Z',
  booksLockedUntil: null,
  refunds: [],
  ...extra,
});

describe('the named terms', () => {
  it('are the ones D-131 notes, still to be confirmed with the accountant and the lawyer', () => {
    expect(TRASH_DAYS).toBe(30);
    expect(BOOKS_KEPT_YEARS).toBe(6);
    expect(REFUND_BUSINESS_DAYS).toBe(10);
    expect(FOUNDER_COMMUNITY).toBe('numen-games');
  });

  it('fill every placeholder of a text', () => {
    expect(
      withTerms('{trashDays} días, {years} años, {refundDays} días hábiles; {trashDays}'),
    ).toBe('30 días, 6 años, 10 días hábiles; 30');
    expect(withTerms('no terms here')).toBe('no terms here');
  });
});

describe('closedAccountIds', () => {
  it('lists the accounts of closures in the trash, due or erased, never a restored one or an account-less one', () => {
    const ids = closedAccountIds([
      closure({ accountId: 'a', state: 'trash' }),
      closure({ accountId: 'b', state: 'due' }),
      closure({ accountId: 'c', state: 'purged' }),
      closure({ accountId: 'd', state: 'restored' }),
      closure({ accountId: null, state: 'trash' }),
    ]);
    expect([...ids].sort()).toEqual(['a', 'b', 'c']);
    expect(closedAccountIds([]).size).toBe(0);
  });
});

describe('liveClosureOf', () => {
  it('is the newest closure of the community that was not taken back', () => {
    const old = closure({ requestedAt: '2026-10-01T00:00:00.000Z', state: 'restored' });
    const mid = closure({ requestedAt: '2026-11-01T00:00:00.000Z', state: 'purged' });
    const newest = closure({ requestedAt: '2026-12-01T00:00:00.000Z' });
    const other = closure({ communityId: 'reset', requestedAt: '2026-12-09T00:00:00.000Z' });
    expect(liveClosureOf([old, mid, newest, other], 'vic')).toBe(newest);
    expect(liveClosureOf([old, mid], 'vic')).toBe(mid);
  });

  it('is null for an open community: nothing, or only restored closures', () => {
    expect(liveClosureOf([], 'vic')).toBeNull();
    expect(liveClosureOf([closure({ state: 'restored' })], 'vic')).toBeNull();
  });
});

describe('closureCard', () => {
  it('is null for no closure and for one taken back', () => {
    expect(closureCard(null)).toBeNull();
    expect(closureCard(closure({ state: 'restored' }))).toBeNull();
  });

  it('tells the editor the stage, the dates and what is still to be sent back', () => {
    expect(closureCard(closure())).toEqual({
      state: 'trash',
      restoreUntil: '2027-01-08T10:00:00.000Z',
      booksLockedUntil: null,
      refundDueCents: 0,
    });
    const purged = closure({
      state: 'purged',
      booksLockedUntil: '2033-01-08T10:00:00.000Z',
      refunds: [
        { amountCents: 500, state: 'due' },
        { amountCents: 300, state: 'sent' },
        { amountCents: 200, state: 'failed' },
      ],
    });
    expect(closureCard(purged)).toMatchObject({
      state: 'purged',
      booksLockedUntil: '2033-01-08T10:00:00.000Z',
      refundDueCents: 700,
    });
  });
});

describe('mayRemoveFromRegister', () => {
  it('is only for what the till has erased', () => {
    expect(mayRemoveFromRegister('purged')).toBe(true);
    expect(mayRemoveFromRegister('trash')).toBe(false);
    expect(mayRemoveFromRegister('due')).toBe(false);
    expect(mayRemoveFromRegister(null)).toBe(false);
  });
});

describe('trashMsFrom', () => {
  it('is TRASH_DAYS days, or the seconds a positive number names (the local twin)', () => {
    const days = TRASH_DAYS * 86_400_000;
    expect(trashMsFrom(undefined)).toBe(days);
    expect(trashMsFrom('')).toBe(days);
    expect(trashMsFrom('soon')).toBe(days);
    expect(trashMsFrom('0')).toBe(days);
    expect(trashMsFrom('-5')).toBe(days);
    expect(trashMsFrom('Infinity')).toBe(days);
    expect(trashMsFrom('90')).toBe(90_000);
  });
});

describe('plusYears', () => {
  it('moves an instant forward whole calendar years', () => {
    expect(plusYears(new Date('2027-01-08T10:00:00.000Z'), BOOKS_KEPT_YEARS)).toBe(
      '2033-01-08T10:00:00.000Z',
    );
  });
});

describe('closed.json, as the local twin keeps it', () => {
  it('reads each entry by shape and drops what is not one', () => {
    expect(
      readClosedEntries({
        vic: {
          published: true,
          requestedAt: '2026-12-09T10:00:00.000Z',
          accountId: 'acc_t_vic',
          purgedAt: '2026-12-09T10:01:00.000Z',
          refundCents: 700,
        },
        legacy: { published: false },
        open: { published: false, accountId: null },
        odd: {
          published: true,
          requestedAt: 'tomorrow',
          accountId: 7,
          purgedAt: 5,
          refundCents: -1,
        },
        fraction: { published: true, refundCents: 1.5 },
        'Not An Id': { published: true },
        nothing: null,
        text: 'x',
        unsure: { published: 'yes' },
      }),
    ).toEqual({
      vic: {
        published: true,
        requestedAt: '2026-12-09T10:00:00.000Z',
        accountId: 'acc_t_vic',
        purgedAt: '2026-12-09T10:01:00.000Z',
        refundCents: 700,
      },
      legacy: { published: false },
      open: { published: false, accountId: null },
      odd: { published: true },
      fraction: { published: true },
    });
    expect(readClosedEntries(null)).toEqual({});
    expect(readClosedEntries(['vic'])).toEqual({});
    expect(readClosedEntries('closed')).toEqual({});
  });

  it('turns an entry into the closure the fixture takes up again', () => {
    const asked = { published: true, requestedAt: '2026-12-09T10:00:00.000Z' };
    expect(closingOfEntry('vic', { published: true }, 60_000)).toBeNull();
    expect(closingOfEntry('vic', asked, 60_000)).toEqual({
      communityId: 'vic',
      accountId: null,
      requestedAt: '2026-12-09T10:00:00.000Z',
      restoreUntil: '2026-12-09T10:01:00.000Z',
      refundCents: 0,
    });
    expect(
      closingOfEntry(
        'vic',
        {
          ...asked,
          accountId: 'acc_t_vic',
          purgedAt: '2026-12-09T10:00:05.000Z',
          refundCents: 700,
        },
        60_000,
      ),
    ).toEqual({
      communityId: 'vic',
      accountId: 'acc_t_vic',
      requestedAt: '2026-12-09T10:00:00.000Z',
      restoreUntil: '2026-12-09T10:00:05.000Z',
      refundCents: 700,
    });
  });
});

describe('dayWords and euroWords', () => {
  it('say a day and an amount in the reader’s language, a day read in UTC', () => {
    expect(dayWords('2027-01-08T23:30:00.000Z', 'en')).toBe('January 8, 2027');
    expect(dayWords('2027-01-08T23:30:00.000Z', 'es')).toBe('8 de enero de 2027');
    expect(dayWords('not a date', 'en')).toBe('not a date');
    expect(euroWords(1250, 'en')).toBe('€12.50');
  });
});

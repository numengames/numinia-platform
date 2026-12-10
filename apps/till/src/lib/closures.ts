/**
 * Closing a community (decision D-131, 2026-12-09), the pure part: the three
 * terms as named constants, the state of a closure at an instant, the refund
 * orders of the purge and the strip's squares a purge takes out. Pure — no
 * clock, no database: every instant is passed in.
 *
 * The three phases:
 *  1. Trash — `TRASH_DAYS` days, reversible: the community can be restored.
 *  2. The purge — when the trash runs out the night's run erases the page,
 *     the people and the content, and orders the refund of the PAID balance,
 *     each top-up to whoever paid it. What the house gave (a positive
 *     adjustment) is never given back.
 *  3. The books stay locked `BOOKS_KEPT_YEARS` years and are then destroyed
 *     (a manual step in this cut: the ledger is append-only by design).
 *
 * Every term below is a parameter still to be confirmed with the accountant
 * and the lawyer, and every text that shows one says so.
 */

import { lotsAt, type LedgerLine, type TopupLine } from './ledger';
import type { StripEntry } from './strip-layouts';
import { isInstant } from './utc-day';

/**
 * How long a closed community stays in the trash, restorable, in days.
 * PARAMETER PENDING CONFIRMATION with the accountant/lawyer (D-131).
 */
export const TRASH_DAYS = 30;

/**
 * How long the books of a closed community stay locked after the purge, in
 * years: the legal term noted is 6 (Código de Comercio art. 30; blocking under
 * LOPDGDD art. 32). PARAMETER PENDING CONFIRMATION with the accountant/lawyer.
 */
export const BOOKS_KEPT_YEARS = 6;

/**
 * Business days within which a refund order reaches the payer, as the texts
 * say it; nothing in the till counts them. PARAMETER PENDING CONFIRMATION
 * with the accountant/lawyer.
 */
export const REFUND_BUSINESS_DAYS = 10;

/** The founding community of the city: it cannot be closed. */
export const FOUNDER_COMMUNITY = 'numen-games';

const DAY_MS = 86_400_000;

export const CLOSURE_PROBLEMS = {
  founder: 'the founding community cannot be closed',
  notOwner: 'only an owner of the community, or the house, may do this',
  noOrganization: 'only the house closes a community that has no organization yet',
  purged: 'the community was purged: a purged closure is final',
  notClosed: 'the community is not closed',
  expired: 'the trash has run out: the community can no longer be restored',
  closed: 'the community is closed: it takes no top-ups',
} as const;

/** What a closure row says of itself: the three instants that move it. */
export interface ClosureRow {
  readonly restoreUntil: string;
  readonly restoredAt: string | null;
  readonly purgedAt: string | null;
}

/**
 * `trash`: restorable until `restoreUntil`; `due`: the trash has run out and
 * the night's run has not purged it yet (no longer restorable); `purged`:
 * final; `restored`: it came back and the closure is over.
 */
export type ClosureState = 'trash' | 'due' | 'purged' | 'restored';

function instantOf(value: string, what: string): number {
  if (!isInstant(value)) throw new RangeError(`${what}: not an ISO instant: ${value}`);
  return Date.parse(value);
}

/** The last instant a community closed at `requestedAt` may be restored: `TRASH_DAYS` later. */
export function restoreUntil(requestedAt: string): string {
  return new Date(instantOf(requestedAt, 'restoreUntil') + TRASH_DAYS * DAY_MS).toISOString();
}

/**
 * Until when the books stay locked, for a purge at `purgedAt`: `BOOKS_KEPT_YEARS`
 * calendar years later (29 February rolls to 1 March: later, never earlier).
 */
export function booksLockedUntil(purgedAt: string): string {
  const until = new Date(instantOf(purgedAt, 'booksLockedUntil'));
  until.setUTCFullYear(until.getUTCFullYear() + BOOKS_KEPT_YEARS);
  return until.toISOString();
}

/** A closure's state at `now`: restored and purged are final; otherwise the trash runs until `restoreUntil`. */
export function closureState(row: ClosureRow, now: string): ClosureState {
  const at = instantOf(now, 'closureState');
  if (row.restoredAt !== null) return 'restored';
  if (row.purgedAt !== null) return 'purged';
  return at < instantOf(row.restoreUntil, 'closureState') ? 'trash' : 'due';
}

/**
 * `due`: to be sent to Stripe by its payment intent; `manual`: the top-up
 * carries no payment intent, so an Oracle pays it back by hand.
 */
export type RefundOrderState = 'due' | 'manual';

/** One refund order: the remainder of one top-up lot, to whoever paid it. */
export interface RefundOrder {
  readonly lotLineId: string;
  readonly stripePaymentId: string | null;
  readonly amountCents: number;
  readonly state: RefundOrderState;
}

/**
 * The refund orders of a purge at `instant`: one per TOP-UP lot with a
 * remainder, for exactly that remainder (a partly spent lot gives back what
 * is left, a refunded one what the refund left). A positive adjustment is a
 * gift of the house and is never refunded. Lines of one account only
 * (`lotsAt` checks); oldest lot first.
 */
export function refundOrders(lines: readonly LedgerLine[], instant: string): RefundOrder[] {
  const topups = new Map<string, TopupLine>();
  for (const line of lines) {
    if (line.kind === 'topup') topups.set(line.id, line);
  }
  const orders: RefundOrder[] = [];
  for (const lot of lotsAt(lines, instant).lots) {
    // A lot that is no top-up is a gift of the house: never given back.
    const topup = topups.get(lot.lineId);
    if (topup === undefined || lot.remainderCents <= 0) continue;
    orders.push({
      lotLineId: lot.lineId,
      stripePaymentId: topup.stripePaymentId,
      amountCents: lot.remainderCents,
      state: topup.stripePaymentId === null ? 'manual' : 'due',
    });
  }
  return orders;
}

/**
 * A strip without the square `key`: a folder left with no square goes too.
 * The layout's other entries keep their order.
 */
export function withoutSquare(layout: readonly StripEntry[], key: string): StripEntry[] {
  const kept: StripEntry[] = [];
  for (const entry of layout) {
    if (typeof entry === 'string') {
      if (entry !== key) kept.push(entry);
      continue;
    }
    const items = entry.items.filter((item) => item !== key);
    if (items.length > 0) kept.push({ ...entry, items });
  }
  return kept;
}

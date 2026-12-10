/**
 * Closing a community (D-131, 2026-12-09), the pure half: three phases, each with its term.
 *
 *  1. The trash: the community is closed but can be taken back, for TRASH_DAYS days.
 *  2. When the trash runs out, its page, people and content are erased and the paid balance
 *     goes back to whoever paid each top-up (what the house gave is not given back).
 *  3. The books stay locked for BOOKS_KEPT_YEARS years, and are then destroyed.
 *
 * Every term is a named constant, never a bare number, and every text that shows one says
 * it is still to be confirmed with the accountant and the lawyer. The
 * till (apps/till `lib/closures.ts`) holds the same constants and the real rules; the store
 * only shows them and asks the till. The desk's door is community-closure-door.ts.
 */

import type { DeskClosure } from './accounts';
import { readCommunityId } from './community-teams';

/** Days a closed community stays in the trash, undoable. To confirm with the accountant and the lawyer. */
export const TRASH_DAYS = 30;
/** Years the books stay locked after the purge (Código de Comercio art. 30; LOPDGDD art. 32). To confirm with the accountant and the lawyer. */
export const BOOKS_KEPT_YEARS = 6;
/** Business days a refund takes to reach the card (text only). To confirm with the accountant and the lawyer. */
export const REFUND_BUSINESS_DAYS = 10;

export const DAY_MS = 86_400_000;

/** The founder of the city: it is never closed (the store refuses, and so does the till). */
export const FOUNDER_COMMUNITY = 'numen-games';

/** Where a closure shows to the screens: the till's `restored` is not here, a restored community is open. */
export type ClosureStage = 'trash' | 'due' | 'purged';

/** The closures that hide a community's account from every list. */
const HIDING: readonly DeskClosure['state'][] = ['trash', 'due', 'purged'];

/** The account of every community that is closed (in the trash, due or erased), for the lists to hide. */
export function closedAccountIds(closures: readonly DeskClosure[]): Set<string> {
  return new Set(
    closures
      .filter((closure) => HIDING.includes(closure.state))
      .flatMap((closure) => (closure.accountId === null ? [] : [closure.accountId])),
  );
}

/** The community's closure that is still standing — the newest that was not taken back — or null. */
export function liveClosureOf(
  closures: readonly DeskClosure[],
  communityId: string,
): DeskClosure | null {
  const own = closures
    .filter((closure) => closure.communityId === communityId && closure.state !== 'restored')
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  return own[0] ?? null;
}

/** What the cover's editor is told of a closure. */
export interface ClosureCard {
  readonly state: ClosureStage;
  readonly restoreUntil: string;
  readonly booksLockedUntil: string | null;
  /** What is still to be sent back, in cents: every refund that is not `sent`. */
  readonly refundDueCents: number;
}

/** The closure as the editor reads it; a taken-back or missing one is no closure at all. */
export function closureCard(closure: DeskClosure | null): ClosureCard | null {
  if (closure === null || closure.state === 'restored') return null;
  return {
    state: closure.state,
    restoreUntil: closure.restoreUntil,
    booksLockedUntil: closure.booksLockedUntil,
    refundDueCents: closure.refunds
      .filter((refund) => refund.state !== 'sent')
      .reduce((sum, refund) => sum + refund.amountCents, 0),
  };
}

/** Whether the card of a purged community may leave the register: only once the till has erased it. */
export const mayRemoveFromRegister = (stage: ClosureStage | null): boolean => stage === 'purged';

/**
 * What the local twin remembers of a closed community (`closed.json`, next to the register):
 * whether its page was published (so restoring puts it back as it was) and what the fixture
 * desk needs to bring the closure back after a restart — when it was asked, its account, and,
 * once the term ran out, when and how much is due back. Local trial only.
 */
export interface ClosedEntry {
  readonly published: boolean;
  readonly requestedAt?: string;
  readonly accountId?: string | null;
  readonly purgedAt?: string;
  readonly refundCents?: number;
}

const isInstant = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

/** `closed.json` read as untrusted: only the entries and fields that have the right shape are kept. */
export function readClosedEntries(raw: unknown): Record<string, ClosedEntry> {
  const all: Record<string, ClosedEntry> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return all;
  for (const [id, value] of Object.entries(raw)) {
    const item = (typeof value === 'object' && value !== null ? value : {}) as Record<
      string,
      unknown
    >;
    if (readCommunityId(id) !== id || typeof item['published'] !== 'boolean') continue;
    const { requestedAt, accountId, purgedAt, refundCents } = item;
    all[id] = {
      published: item['published'],
      ...(isInstant(requestedAt) ? { requestedAt } : {}),
      ...(typeof accountId === 'string' || accountId === null ? { accountId } : {}),
      ...(isInstant(purgedAt) ? { purgedAt } : {}),
      ...(typeof refundCents === 'number' && Number.isInteger(refundCents) && refundCents >= 0
        ? { refundCents }
        : {}),
    };
  }
  return all;
}

/** A closure the fixture desk takes up again from a `closed.json` entry. */
export interface ClosingSeed {
  readonly communityId: string;
  readonly accountId: string | null;
  readonly requestedAt: string;
  readonly restoreUntil: string;
  readonly refundCents: number;
}

/** The closure a `closed.json` entry stands for, or null without a `requestedAt` (an entry that only remembers the page). */
export function closingOfEntry(
  communityId: string,
  entry: ClosedEntry,
  trashMs: number,
): ClosingSeed | null {
  if (entry.requestedAt === undefined) return null;
  return {
    communityId,
    accountId: entry.accountId ?? null,
    requestedAt: entry.requestedAt,
    // Erased already: the term ended when the till erased it.
    restoreUntil: entry.purgedAt ?? new Date(Date.parse(entry.requestedAt) + trashMs).toISOString(),
    refundCents: entry.refundCents ?? 0,
  };
}

/**
 * How long the fixture's trash lasts, in milliseconds: TRASH_DAYS days, or the seconds
 * CLOSURE_TRASH_SECONDS names when it is a positive number (the local twin's walk-through).
 */
export function trashMsFrom(seconds: string | undefined): number {
  const wanted = Number(seconds);
  return Number.isFinite(wanted) && wanted > 0 ? wanted * 1000 : TRASH_DAYS * DAY_MS;
}

/** The instant `years` calendar years after `from`, as an ISO string. */
export function plusYears(from: Date, years: number): string {
  const later = new Date(from.getTime());
  later.setUTCFullYear(later.getUTCFullYear() + years);
  return later.toISOString();
}

/** Fills the term placeholders of a text: `{trashDays}`, `{years}`, `{refundDays}`. */
export function withTerms(text: string): string {
  return text
    .replaceAll('{trashDays}', String(TRASH_DAYS))
    .replaceAll('{years}', String(BOOKS_KEPT_YEARS))
    .replaceAll('{refundDays}', String(REFUND_BUSINESS_DAYS));
}

/** A day as a person reads it in their language: «9 de enero de 2027». The instant is read in UTC. */
export function dayWords(iso: string, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(at);
}

/** An amount in euros as a person reads it in their language. */
export function euroWords(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/**
 * Closing a community (D-131), the store's door to the till: the three desk calls
 * (`closeCommunity`, `restoreCommunity`, `closures`) with their answers read by shape, and
 * the lists' use of them. Server only. The pure half is community-closure.ts; the trust model
 * is accounts-source.ts's: who asks is the session's (an Oracle's, the house), never a body's.
 */

import { z } from 'zod';
import type { AccountDesk, Asker, DeskClosure } from './accounts';
import { closedAccountIds, liveClosureOf } from './community-closure';
import { ask, lowercase, type Log } from './worlds-homes';

const refusal = z.object({ ok: z.literal(false), problems: z.array(z.string()) });
const closure = z.object({
  communityId: z.string(),
  accountId: z.string().nullable(),
  state: z.enum(['trash', 'due', 'purged', 'restored']),
  requestedAt: z.string(),
  restoreUntil: z.string(),
  booksLockedUntil: z.string().nullable(),
  refunds: z.array(
    z.object({
      amountCents: z.number().int().nonnegative(),
      state: z.enum(['due', 'sent', 'failed', 'manual']),
    }),
  ),
});
const oneAnswer = z.union([z.object({ ok: z.literal(true), closure }), refusal]);
/** The till answers a restore with no closure (`RestoreAnswer`); the fixture desk sends one. */
const restoreAnswer = z.union([
  oneAnswer,
  z.object({ ok: z.literal(true), communityId: z.string(), restoredAt: z.string() }),
]);
const manyAnswer = z.union([
  z.object({ ok: z.literal(true), closures: z.array(closure) }),
  refusal,
]);

/** What a call to the till came to: its value, or the status and words the route answers with. */
export type Outcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly status: number; readonly problems: readonly string[] };

const NOT_BOUND = ['the till is not reachable'];

/** A refusal of the till, in the route's words: 403 when it is about the house, else 409. */
function refused(problems: readonly string[]): Outcome<never> {
  const status = problems.some((problem) => /\bhouse\b/.test(problem)) ? 403 : 409;
  return { ok: false, status, problems };
}

/** Every closure the till keeps, or why not (503 without a till or with an older one, 502 when it fails). */
export async function readClosures(
  desk: AccountDesk | null,
  house: boolean,
  log: Log,
): Promise<Outcome<readonly DeskClosure[]>> {
  if (desk === null) return { ok: false, status: 503, problems: NOT_BOUND };
  const asked = await ask(log, 'closures', () => desk.closures(house), manyAnswer);
  if (!asked.ok) return { ok: false, status: asked.response.status, problems: NOT_BOUND };
  return 'problems' in asked.value
    ? refused(asked.value.problems)
    : { ok: true, value: asked.value.closures };
}

/**
 * The accounts the lists hide because their community is closed, read from the till at request
 * time, together with `legacy`: the accounts of communities deleted before closing existed
 * (`deleted.json`), which count as already erased. A till that cannot say (no till, an older
 * one, a failure) adds nothing: the lists stay as the till's own overview gives them, minus the
 * legacy ones, and the failure is logged by rule.
 */
export async function closedAccounts(
  desk: AccountDesk | null,
  house: boolean,
  log: Log,
  legacy: ReadonlySet<string> = new Set(),
): Promise<ReadonlySet<string>> {
  const read = await readClosures(desk, house, log);
  return new Set([...legacy, ...(read.ok ? closedAccountIds(read.value) : [])]);
}

/** The community's standing closure, or null when it is open. */
export async function closureOf(
  desk: AccountDesk | null,
  house: boolean,
  communityId: string,
  log: Log,
): Promise<Outcome<DeskClosure | null>> {
  const read = await readClosures(desk, house, log);
  return read.ok ? { ok: true, value: liveClosureOf(read.value, communityId) } : read;
}

async function act(
  which: 'closeCommunity' | 'restoreCommunity',
  desk: AccountDesk | null,
  asker: Asker,
  communityId: string,
  log: Log,
): Promise<Outcome<DeskClosure | null>> {
  if (desk === null) return { ok: false, status: 503, problems: NOT_BOUND };
  const asked = await ask(
    log,
    which,
    () => desk[which](lowercase(asker), communityId, asker.house),
    which === 'restoreCommunity' ? restoreAnswer : oneAnswer,
  );
  if (!asked.ok) return { ok: false, status: asked.response.status, problems: NOT_BOUND };
  return 'problems' in asked.value
    ? refused(asked.value.problems)
    : { ok: true, value: 'closure' in asked.value ? asked.value.closure : null };
}

/** The house closes a community: it goes to the trash. */
export const openClosure = (
  desk: AccountDesk | null,
  asker: Asker,
  communityId: string,
  log: Log,
): Promise<Outcome<DeskClosure>> =>
  act('closeCommunity', desk, asker, communityId, log) as Promise<Outcome<DeskClosure>>;

/** The house takes a community out of the trash, while its term has not run out. */
export const undoClosure = (
  desk: AccountDesk | null,
  asker: Asker,
  communityId: string,
  log: Log,
): Promise<Outcome<DeskClosure | null>> => act('restoreCommunity', desk, asker, communityId, log);

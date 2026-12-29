// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
/**
 * Restoring an earlier copy of the till's database must not bring back what
 * was closed after the copy. Two things live OUTSIDE the database for that:
 *
 * - the restore epoch (`RESTORE_EPOCH`, an environment variable the recovery
 *   procedure raises): every session and every agent token issued under an
 *   earlier epoch stops being valid;
 * - the closure log (binding `CLOSURES`, a KV namespace): one small record per
 *   closure, written after the database write, that `reapplyClosures` replays
 *   on the restored database.
 *
 * A KV namespace was chosen over R2 because a record is a few bytes of
 * metadata. Writes are idempotent. Erasures also include the original cutoff
 * in their keys: a delayed delivery cannot overwrite a subsequent erasure.
 */
import { z } from 'zod';
import { isInstant } from './utc-day';

/** Largest epoch accepted: far below 2^53, so it round-trips through SQLite and JSON. */
export const MAX_RESTORE_EPOCH = 2_147_483_647;

const epochSchema = z.union([
  z.number().int().min(0).max(MAX_RESTORE_EPOCH),
  z
    .string()
    .regex(/^(0|[1-9][0-9]{0,9})$/)
    .transform(Number)
    .pipe(z.number().max(MAX_RESTORE_EPOCH)),
]);

/**
 * The restore epoch of an environment: 0 when unset or empty, the integer
 * otherwise. Anything else (negative, fractional, text, too large) THROWS:
 * the till fails closed rather than guess which sessions still count.
 */
export function parseRestoreEpoch(value: unknown): number {
  if (value === undefined || value === '') return 0;
  const parsed = epochSchema.safeParse(value);
  if (!parsed.success) throw new Error('RESTORE_EPOCH must be a whole number from 0 to 2147483647');
  return parsed.data;
}

/** SHA-256 of a text, as lowercase hex. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The session generation the till shows for a stored one under an epoch. Epoch
 * 0 shows it as stored (nothing changes until a restore); a later epoch shows
 * a derived value, so a cookie that carries the generation of an earlier epoch
 * no longer matches. The result keeps the 40 hex characters the site expects.
 */
export async function sessionGeneration(stored: string, epoch: number): Promise<string> {
  if (epoch === 0) return stored;
  return (await sha256Hex(`${stored}:restore:${epoch}`)).slice(0, 40);
}

/** What a closure closed. Wallets never leave the database in the clear: only their SHA-256. */
export type Closure =
  | { readonly kind: 'erasure'; readonly walletHash: string; readonly at: string }
  | {
      readonly kind: 'token-revoked';
      readonly accountId: string;
      readonly agentId: string;
      readonly at: string;
    }
  | {
      readonly kind: 'member-removed';
      readonly accountId: string;
      readonly walletHash: string;
      readonly at: string;
    }
  | {
      readonly kind: 'invitation-accepted' | 'invitation-revoked';
      readonly invitationId: string;
      readonly at: string;
    };

/** The place closures are kept outside the database. */
export interface ClosureLog {
  /** False when no destination is configured: `record` does nothing. */
  readonly enabled: boolean;
  /** Repeated delivery of a closure results in one record. */
  record(closure: Closure): Promise<void>;
  /** Every closure kept, in no particular order. */
  list(): Promise<Closure[]>;
}

/** The part of a KV namespace the log uses. */
export interface ClosureStore {
  put(key: string, value: string, options: { metadata: unknown }): Promise<void>;
  list(options: { prefix: string; cursor?: string }): Promise<{
    keys: { name: string; metadata?: unknown }[];
    list_complete: boolean;
    cursor?: string;
  }>;
}

const PREFIX = 'closure:';
const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const when = z.string().refine(isInstant);
const identifier = z.string().min(1).max(64);
const closureSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('erasure'), walletHash: hex64, at: when }),
  z.strictObject({
    kind: z.literal('token-revoked'),
    accountId: identifier,
    agentId: identifier,
    at: when,
  }),
  z.strictObject({
    kind: z.literal('member-removed'),
    accountId: identifier,
    walletHash: hex64,
    at: when,
  }),
  z.strictObject({
    kind: z.enum(['invitation-accepted', 'invitation-revoked']),
    invitationId: identifier,
    at: when,
  }),
]);

/** Use the original cutoff, never the retry time. */
export function closureKey(closure: Closure): string {
  switch (closure.kind) {
    case 'erasure':
      return `${PREFIX}erasure:${closure.walletHash}:${closure.at}`;
    case 'token-revoked':
      return `${PREFIX}token:${closure.accountId}:${closure.agentId}`;
    case 'member-removed':
      return `${PREFIX}member:${closure.accountId}:${closure.walletHash}`;
    case 'invitation-accepted':
    case 'invitation-revoked':
      return `${PREFIX}invitation:${closure.invitationId}`;
  }
}

/** A log that keeps nothing: no `CLOSURES` binding. */
export const NO_CLOSURE_LOG: ClosureLog = {
  enabled: false,
  record: async () => undefined,
  list: async () => [],
};

/** A log in a KV namespace: the closure is the key's metadata, the value is empty. */
export function kvClosureLog(store: ClosureStore): ClosureLog {
  return {
    enabled: true,
    record: (closure) => store.put(closureKey(closure), '1', { metadata: closure }),
    list: async () => {
      const closures: Closure[] = [];
      const cursors = new Set<string>();
      let cursor: string | undefined;
      for (;;) {
        const page = await store.list(
          cursor === undefined ? { prefix: PREFIX } : { prefix: PREFIX, cursor },
        );
        for (const key of page.keys) {
          const parsed = closureSchema.safeParse(key.metadata);
          // A record the till does not understand must stop the replay, not be skipped.
          if (
            !parsed.success ||
            (key.name !== closureKey(parsed.data) &&
              !(
                parsed.data.kind === 'erasure' &&
                key.name === `${PREFIX}erasure:${parsed.data.walletHash}`
              ))
          )
            throw new Error(`closure log: unreadable record ${key.name}`);
          closures.push(parsed.data);
        }
        if (page.list_complete === true) return closures;
        if (page.list_complete !== false || !page.cursor || cursors.has(page.cursor))
          throw new Error('closure log: incomplete pagination');
        cursors.add(page.cursor);
        cursor = page.cursor;
      }
    },
  };
}

/** The log of an environment: KV when `CLOSURES` is bound, none otherwise. */
export function closureLogFor(env: { readonly CLOSURES?: ClosureStore }): ClosureLog {
  return env.CLOSURES === undefined ? NO_CLOSURE_LOG : kvClosureLog(env.CLOSURES);
}

/** One line for the health answer: what the till runs with, said plainly. */
export function restoreStatus(env: {
  readonly RESTORE_EPOCH?: unknown;
  readonly CLOSURES?: ClosureStore;
}): { readonly restoreEpoch: number | 'invalid'; readonly closures: 'kv' | 'none' } {
  let restoreEpoch: number | 'invalid';
  try {
    restoreEpoch = parseRestoreEpoch(env.RESTORE_EPOCH);
  } catch {
    restoreEpoch = 'invalid';
  }
  return { restoreEpoch, closures: env.CLOSURES === undefined ? 'none' : 'kv' };
}

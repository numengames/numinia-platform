// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
/**
 * `reapplyClosures`: after a copy of the database is restored, close again what
 * was closed after that copy. The closures come from the log kept OUTSIDE the
 * database (`lib/restore.ts`); each is applied by a statement that changes
 * something only while the closed thing is open and was made no later than the
 * closure, so replaying twice changes nothing, and what somebody made after the
 * closure (a renewed token, a returning member, a new account) is left alone.
 */
import { readPerson, readWallet } from '../lib/accounts';
import { sha256Hex, type Closure, type ClosureLog } from '../lib/restore';
import { refuse, type Refusal } from './accounts';
import type { Row, TillDatabase } from './repository';

export type ReapplyAnswer =
  | {
      readonly ok: true;
      /** Closures read from the log. */
      readonly read: number;
      /** Closures that changed something this run; 0 on a repeat. */
      readonly applied: number;
    }
  | Refusal;

export const REAPPLY_PROBLEMS = {
  notHouse: 'only the house replays the closures',
  noLog: 'no closure log is configured (binding CLOSURES)',
  wallet: 'wallet must be a wallet address',
  mixed: 'mixed erasure history',
} as const;

const OLD_BOOKS = `
  SELECT w.wallet AS wallet FROM account_wallets w JOIN accounts a ON a.id = w.account_id
   WHERE a.kind = 'personal' AND a.created_at <= ?1`;
// A single attribution can be the only trace of a wallet. Use the same
// column and event clock for discovery, the marker, and the residual check.
// Publication dates the stored release, not the signature. A later message
// timestamp independently prevents deletion of a signed row below.
const attributions = [
  ['community_requests', 'decided_by', 'decided_at'],
  ['team_profiles', 'created_by', 'created_at'],
  ['team_members', 'added_by', 'added_at'],
  ['team_agents', 'created_by', 'created_at'],
  ['rituals', 'created_by', 'created_at'],
  ['community_cards', 'edited_by', 'edited_at'],
  ['community_logos', 'uploaded_by', 'uploaded_at'],
  ['community_fields', 'edited_by', 'edited_at'],
  ['community_terms', 'published_by', 'published_at'],
  ['community_closures', 'requested_by', 'requested_at'],
  ['community_closures', 'restored_by', 'restored_at'],
  ['world_names', 'renamed_by', 'renamed_at'],
  ['world_placements', 'placed_by', 'placed_at'],
  ['world_placement_log', 'placed_by', 'placed_at'],
  ['world_privacy_log', 'changed_by', 'changed_at'],
  ['tariff_versions', 'created_by', 'created_at'],
  ['fleet_releases', 'published_by', 'published_at'],
  ['fleet_releases', 'signer', 'published_at'],
  ['checkouts', 'wallet', 'created_at'],
] as const;
const OLD_ATTRIBUTIONS = attributions
  .map(([table, actor, clock]) => `SELECT ${actor} FROM ${table} WHERE ${clock}<=?1`)
  .join(' UNION ');
const LATER_ATTRIBUTIONS = attributions
  .map(([table, actor, clock]) => `SELECT 1 FROM ${table} WHERE ${clock}>?1 AND ${actor}=?2`)
  .join(' UNION ALL ');
const GUARDED = `${OLD_BOOKS}
  UNION ${OLD_ATTRIBUTIONS}
  UNION SELECT wallet FROM community_requests WHERE created_at<=?1
  UNION SELECT created_by FROM community_invitations WHERE created_at<=?1
  UNION SELECT accepted_by FROM community_invitations WHERE accepted_at<=?1
  UNION SELECT wallet FROM team_members WHERE added_at<=?1
  UNION SELECT responsible_wallet FROM team_agents WHERE created_at<=?1`;
// Match the same literals as finish_erasure, including adjustments on
// another book. Never use free text outside these redaction targets.
const LOG_REFERENCE = `(actor=?2 OR instr(lower(subject),?2)>0 OR instr(lower(detail),?2)>0)`;
const ADJUSTMENT_REFERENCE = `(kind='adjustment' AND (instr(lower("by"),?2)>0 OR instr(lower(reason),?2)>0))`;
const OLD_REFERENCE = `EXISTS (
  SELECT 1 FROM team_log WHERE at<=?1 AND ${LOG_REFERENCE}
  UNION ALL SELECT 1 FROM ledger_lines WHERE at<=?1 AND ${ADJUSTMENT_REFERENCE}
)`;
const NEEDS_MARKER = `(?2 IN (${GUARDED}) OR ${OLD_REFERENCE})`;
const BOOK_IN_SCOPE = `(NOT EXISTS (SELECT 1 FROM account_wallets WHERE wallet=?2) OR ?2 IN (${OLD_BOOKS}))`;
// Deleting a responsible agent also removes passes and cascades to its roles
// and worlds. Grants have no timestamp; their actor need not be the wallet.
// Follow the same team and agent, not a namesake in another organization.
const LATER_TEAM = `EXISTS (
  SELECT 1 FROM team_agents a WHERE responsible_wallet=?2 AND (
    updated_at>?1 OR token_created_at>?1 OR
    EXISTS (SELECT 1 FROM team_agent_passes p WHERE p.account_id=a.account_id
      AND p.agent_id=a.agent_id AND p.t>unixepoch(?1)) OR
    EXISTS (SELECT 1 FROM team_agent_worlds w JOIN world_placements p USING(world_id,account_id)
      WHERE w.account_id=a.account_id AND w.agent_id=a.agent_id AND p.placed_at>?1) OR
    EXISTS (SELECT 1 FROM team_log l WHERE l.account_id=a.account_id AND l.subject=a.agent_id
      AND l.act LIKE 'agent-%' AND l.at>?1)
  )
  UNION ALL SELECT 1 FROM team_profiles WHERE created_at>?1 AND account_id IN (
    SELECT account_id FROM team_members WHERE wallet=?2 OR added_by=?2
    UNION ALL SELECT account_id FROM team_agents WHERE responsible_wallet=?2 OR created_by=?2
  )
)`;

// The account's creation date does not date its contents. A checkout can
// match either side; an adjustment can mention the wallet on any book.
// Compare recorded events at their stored precision, not future deadlines.
const LATER_BOOK = `EXISTS (
  WITH own AS (SELECT account_id FROM account_wallets WHERE wallet=?2)
  SELECT 1 FROM ledger_lines WHERE at>?1 AND (account_id IN own OR ${ADJUSTMENT_REFERENCE})
  UNION ALL SELECT 1 FROM checkouts WHERE created_at>?1 AND account_id IN own
  UNION ALL SELECT 1 FROM closure_refunds r JOIN ledger_lines l ON l.id=r.lot_line_id
    WHERE r.created_at>?1 AND r.stripe_payment_id IS NOT NULL AND l.account_id IN own
  UNION ALL SELECT 1 FROM world_placements WHERE account_id IN own AND placed_at>?1
  UNION ALL SELECT 1 FROM world_placement_log WHERE account_id IN own AND placed_at>?1
  UNION ALL SELECT 1 FROM worlds WHERE account_id IN own AND first_seen_on>date(?1)
  UNION ALL SELECT 1 FROM keep_marks WHERE account_id IN own AND marked_on>date(?1)
  UNION ALL SELECT 1 FROM close_reports WHERE account_id IN own AND reported_on>date(?1)
  UNION ALL SELECT 1 FROM at_zero_periods WHERE account_id IN own AND
    (started_at>?1 OR starts_on>date(?1) OR ends_on>date(?1))
)`;

// The wallets a person signs releases with, when their number is not one.
const LINKED_WALLETS = `SELECT key_id FROM person_keys WHERE person=?2 AND method='wallet'`;

// 0035 redacts the entire wallet, even when only a pending request or an
// old log entry activated it. Check the timestamp of the field being changed,
// not an unrelated event on that row (e.g. restoration after a closure).
const LATER_REFERENCE = `(${LATER_TEAM} OR ${LATER_BOOK} OR EXISTS (
  SELECT 1 FROM team_log WHERE at>?1 AND ${LOG_REFERENCE}
  UNION ALL ${LATER_ATTRIBUTIONS}
  UNION ALL SELECT 1 FROM fleet_releases WHERE issued_at>unixepoch(?1) AND signer=?2
  UNION ALL SELECT 1 FROM fleet_releases WHERE (published_at>?1 OR issued_at>unixepoch(?1))
    AND signer IN (${LINKED_WALLETS})
  UNION ALL SELECT 1 FROM community_requests WHERE decided_at>?1 AND wallet=?2
  UNION ALL SELECT 1 FROM community_invitations WHERE revoked_at>?1 AND created_by=?2
  UNION ALL SELECT 1 FROM community_invitations WHERE accepted_by IS NOT NULL
    AND (created_at>?1 OR accepted_at>?1) AND (created_by=?2 OR accepted_by=?2)
))`;
const WILL_ERASE = `(${NEEDS_MARKER} OR EXISTS (
  SELECT 1 FROM personal_erasure_requests WHERE wallet=?2 AND requested_at<=?1
))`;
const UNSAFE = `(NOT ${BOOK_IN_SCOPE} OR ${LATER_REFERENCE} OR EXISTS (
  SELECT 1 FROM personal_erasure_requests WHERE wallet=?2 AND requested_at>?1
))`;

// These tables can exist without a personal book. First and last sign-in
// share a row, so retain only the known later instant if they span the cut.
const oldRows = [
  ['wallet_profiles', 'updated_at<=?1'],
  ['wallet_sign_ins', 'last_seen_at<=?1'],
  ['wallet_strip_layouts', 'updated_at<=?1'],
  ['ritual_rsvps', 'created_at<=?1'],
  ['community_follows', 'created_at<=?1'],
  ['device_sessions', 'issued_at<=unixepoch(?1)'],
  ['wallet_session_epochs', "coalesce(issued_at,'')<=?1"],
] as const;
const PERSONAL_WALLETS = [
  GUARDED,
  'SELECT wallet FROM personal_erasure_requests WHERE requested_at<=?1',
  'SELECT wallet FROM wallet_sign_ins WHERE first_seen_at<=?1',
  ...oldRows.map(([table, predicate]) => `SELECT wallet FROM ${table} WHERE ${predicate}`),
  // A person stays only while a key made after the cutoff holds them.
  'SELECT person FROM person_keys WHERE created_at<=?1',
  `SELECT number FROM persons p WHERE created_at<=?1
    AND NOT EXISTS (SELECT 1 FROM person_keys WHERE person=p.number)`,
].join(' UNION ');

// Only send candidate addresses to the hash comparison, not audit details.
// Text substr stops at NUL, unlike the trigger's instr. After folding case,
// scan bytes with a binary prefix so positions agree even after multibyte
// characters. Skip just the prefix; a later match may overlap a bad one.
const CANDIDATES = `WITH RECURSIVE fields(body) AS (
  SELECT lower(subject) FROM team_log WHERE at<=?1
  UNION ALL SELECT lower(detail) FROM team_log WHERE at<=?1
  UNION ALL SELECT lower("by") FROM ledger_lines WHERE kind='adjustment' AND at<=?1
  UNION ALL SELECT lower(reason) FROM ledger_lines WHERE kind='adjustment' AND at<=?1
), shapes(mark,size) AS (
  SELECT CAST('0x' AS BLOB),42 UNION ALL SELECT CAST('per_' AS BLOB),36
), mentions(rest,mark,size) AS (
  SELECT CAST(body AS BLOB),mark,size FROM fields,shapes WHERE instr(CAST(body AS BLOB),mark)>0
  UNION ALL SELECT substr(rest,instr(rest,mark)+length(mark)),mark,size FROM mentions
    WHERE instr(rest,mark)>0
), literals(candidate,size) AS (
  SELECT CAST(substr(rest,instr(rest,mark),size) AS TEXT),size FROM mentions
    WHERE instr(rest,mark)>0
)
${PERSONAL_WALLETS}
UNION SELECT actor FROM team_log WHERE at<=?1
UNION SELECT candidate FROM literals WHERE length(candidate)=size`;

function erasureSteps(db: TillDatabase, wallet: string, cutoff: string) {
  // Candidate selection is not authorization. Recheck every boundary in one
  // batch. Never turn a later book or a later request into an old one.
  const statement = (sql: string) => db.prepare(sql).bind(cutoff, wallet);
  // Assert the same precondition even on a pre-existing request. The NOT NULL
  // check runs before conflict handling, so an unsafe marker aborts the batch.
  const marker = statement(`INSERT OR ABORT INTO personal_erasure_requests(wallet,requested_at)
    SELECT CASE WHEN ${UNSAFE} THEN NULL ELSE ?2 END,?1 WHERE ${WILL_ERASE}
    ON CONFLICT(wallet) DO NOTHING`);
  const steps = [
    statement(`UPDATE personal_erasure_requests SET alias='0x'||lower(hex(randomblob(20))),
      book_id='closed_'||lower(hex(randomblob(20))),replay_through=?1
      WHERE wallet=?2 AND requested_at<=?1 AND alias IS NULL AND ${BOOK_IN_SCOPE}
        AND NOT ${LATER_REFERENCE}`),
    ...oldRows.map(([table, predicate]) =>
      statement(`DELETE FROM ${table} WHERE wallet=?2 AND ${predicate}`),
    ),
    statement(`UPDATE wallet_sign_ins SET first_seen_at=last_seen_at
      WHERE wallet=?2 AND first_seen_at<=?1 AND last_seen_at>?1`),
    // Without a book there is no request to consume, so no trigger does this.
    statement(`DELETE FROM person_keys WHERE person=?2 AND created_at<=?1`),
    statement(`DELETE FROM persons WHERE number=?2 AND created_at<=?1
      AND NOT EXISTS (SELECT 1 FROM person_keys WHERE person=?2)`),
    // A SELECT checked after batch() returns is too late to roll back a
    // skipped redaction. Assert the postcondition inside the transaction:
    // 0034 forbids a NULL wallet, so a residual row aborts the whole batch.
    statement(`INSERT OR ABORT INTO personal_erasure_requests(wallet,requested_at)
      SELECT NULL,?1 WHERE ?2 IN (${PERSONAL_WALLETS}) OR ${OLD_REFERENCE}`),
  ];
  return { cutoff, wallet, marker, steps };
}

// Plan every identity before changing anything, even when a removal comes
// first in the journal. Run the guarded erasures together so a trigger abort
// (e.g. the last owner) cannot commit an earlier identity's erasure.
async function replayErasures(db: TillDatabase, latest: ReadonlyMap<string, string>) {
  // Scan the log once. The widest cutoff is for discovery only; every
  // decision and mutation below uses that wallet's own confirmed cutoff.
  if (!latest.size) return 0;
  let through = '';
  for (const at of latest.values()) if (at > through) through = at;
  const candidates = await db.prepare(CANDIDATES).bind(through).all<Row>();
  if (!candidates.success) throw new Error('incomplete erasure candidates');
  const plans: ReturnType<typeof erasureSteps>[] = [];
  for (const row of candidates.results) {
    const wallet = readPerson(row['wallet']);
    if (!wallet) continue;
    const cutoff = latest.get(await sha256Hex(wallet));
    if (!cutoff) continue;
    if (await db.prepare(`SELECT 1 WHERE ${WILL_ERASE} AND ${UNSAFE}`).bind(cutoff, wallet).first())
      return null;
    plans.push(erasureSteps(db, wallet, cutoff));
  }
  if (!plans.length) return 0;
  // Shared memberships make order observable. Sort only the local plans.
  plans.sort((a, b) => {
    if (a.cutoff !== b.cutoff) return a.cutoff < b.cutoff ? -1 : 1;
    return a.wallet === b.wallet ? 0 : a.wallet < b.wallet ? -1 : 1;
  });
  // Validate ALL markers in the same transaction before consuming any. An
  // earlier erasure can otherwise delete a shared row that proves a conflict
  // for another wallet between the out-of-batch read and the first write.
  const batch = [...plans.map((p) => p.marker), ...plans.flatMap((p) => p.steps)];
  const results = await db.batch(batch).catch((error: unknown) => {
    if (
      error instanceof Error &&
      error.message.includes('NOT NULL constraint failed: personal_erasure_requests.wallet')
    )
      throw new Error('incomplete erasure replay', { cause: error });
    throw error;
  });
  let applied = 0;
  let start = plans.length;
  for (const [index, { steps: plan }] of plans.entries()) {
    const group = results.slice(start, start + plan.length);
    if (
      !results[index]?.success ||
      group.length !== plan.length ||
      group.at(-1)?.meta.changes !== 0 ||
      group.some((result) => !result.success)
    )
      throw new Error('incomplete erasure replay');
    if (group.some((result) => result.meta.changes > 0)) applied++;
    start += plan.length;
  }
  return applied;
}

const CLOSE_TOKEN = `
  UPDATE team_agents
     SET token_hash = NULL, token_prefix = NULL, token_created_at = NULL, enabled = 0, updated_at = ?3
   WHERE account_id = ?1 AND agent_id = ?2 AND auth_kind = 'token' AND token_hash IS NOT NULL
     AND token_created_at <= ?4`;

const MEMBERS_OF = `
  SELECT wallet FROM team_members WHERE account_id = ?1 AND owner = 0 AND added_at <= ?2`;

const CLOSE_INVITATION = `
  UPDATE community_invitations SET revoked_at = ?2
   WHERE id = ?1 AND accepted_at IS NULL AND revoked_at IS NULL`;

/** The person among `candidates` whose SHA-256 is `walletHash`, if any. */
async function walletOf(candidates: readonly Row[], walletHash: string): Promise<string[]> {
  const found: string[] = [];
  for (const row of candidates) {
    const wallet = readPerson(row['wallet']);
    if (wallet !== undefined && (await sha256Hex(wallet)) === walletHash) found.push(wallet);
  }
  return found;
}

/** Applies one closure; true when it changed something. */
async function apply(
  db: TillDatabase,
  closure: Exclude<Closure, { kind: 'erasure' }>,
  now: Date,
): Promise<boolean> {
  const at = now.toISOString();
  switch (closure.kind) {
    case 'token-revoked': {
      const done = await db
        .prepare(CLOSE_TOKEN)
        .bind(closure.accountId, closure.agentId, at, closure.at)
        .run();
      return done.meta.changes > 0;
    }
    case 'member-removed': {
      const { results } = await db
        .prepare(MEMBERS_OF)
        .bind(closure.accountId, closure.at)
        .all<Row>();
      const wallets = await walletOf(results, closure.walletHash);
      for (const wallet of wallets) {
        await db.batch([
          db
            .prepare('DELETE FROM team_member_roles WHERE account_id = ?1 AND wallet = ?2')
            .bind(closure.accountId, wallet),
          db
            .prepare('DELETE FROM team_members WHERE account_id = ?1 AND wallet = ?2')
            .bind(closure.accountId, wallet),
          db
            .prepare('UPDATE team_profiles SET revision = revision + 1 WHERE account_id = ?1')
            .bind(closure.accountId),
        ]);
      }
      return wallets.length > 0;
    }
    case 'invitation-accepted':
    case 'invitation-revoked': {
      // An accepted invitation is closed as withdrawn: the till does not keep who accepted it outside itself.
      const done = await db.prepare(CLOSE_INVITATION).bind(closure.invitationId, closure.at).run();
      return done.meta.changes > 0;
    }
  }
}

/** `AccountDesk.reapplyClosures`: only the house; nothing without a closure log. */
export async function reapplyClosures(
  db: TillDatabase,
  log: ClosureLog,
  sentWallet: unknown,
  sentHouse: unknown,
  now: Date,
): Promise<ReapplyAnswer> {
  if (readWallet(sentWallet) === undefined) return refuse(REAPPLY_PROBLEMS.wallet);
  if (sentHouse !== true) return refuse(REAPPLY_PROBLEMS.notHouse);
  if (!log.enabled) return refuse(REAPPLY_PROBLEMS.noLog);
  const closures = await log.list();
  // A snapshot taken between SQL commit and external publication cannot
  // certify its own recovery. Never promote pending work to a closure here.
  const pending = await db.prepare('SELECT wallet_hash,at FROM erasure_outbox').all<{
    wallet_hash: string;
    at: string;
  }>();
  if (
    !pending.success ||
    pending.results.some(
      (row) =>
        !closures.some(
          (entry) =>
            entry.kind === 'erasure' && entry.walletHash === row.wallet_hash && entry.at === row.at,
        ),
    )
  )
    throw new Error('unconfirmed erasure delivery');
  // A later erasure subsumes earlier cutoffs of the same identity. Do not
  // replay an obsolete, potentially ambiguous intermediate state first.
  const latest = new Map<string, string>();
  for (const closure of closures) {
    if (closure.kind === 'erasure' && closure.at > (latest.get(closure.walletHash) ?? ''))
      latest.set(closure.walletHash, closure.at);
  }
  let applied = await replayErasures(db, latest);
  if (applied === null) return refuse(REAPPLY_PROBLEMS.mixed);
  for (const closure of closures) {
    if (closure.kind === 'erasure') continue;
    if (await apply(db, closure, now)) applied += 1;
  }
  // Acknowledge only exact matches observed before replay. Do not write to
  // the journal from a restored database or count a receipt as a new closure.
  if (pending.results.length) {
    const receipts = await db.batch([
      ...pending.results.map((row) =>
        db
          .prepare('DELETE FROM erasure_outbox WHERE wallet_hash=?1 AND at=?2')
          .bind(row.wallet_hash, row.at),
      ),
      db.prepare('SELECT 1 FROM erasure_outbox LIMIT 1'),
    ]);
    if (receipts.at(-1)?.results.length !== 0 || receipts.some((result) => !result.success))
      throw new Error('incomplete erasure acknowledgement');
  }
  return { ok: true, read: closures.length, applied };
}

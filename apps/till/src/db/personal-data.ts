import { readPerson, readWallet } from '../lib/accounts';
import { sha256Hex, type ClosureLog } from '../lib/restore';
import { accessReady } from './device-sessions';
import type { Row, TillDatabase } from './repository';

// Only the site supplies the verified session wallet. Never expand team access
// into a copy of the team's books, credentials, contacts or audit details.
const personal = `(SELECT a.id FROM accounts a JOIN account_wallets w ON a.id=w.account_id WHERE w.wallet=?1 AND a.kind='personal')`;
const ownAgents = `(SELECT account_id,agent_id FROM team_agents WHERE responsible_wallet=?1)`;

// A person signs a release with a linked wallet; who was here first, with their number.
const signedBy = (person: string) =>
  `(signer=${person} OR signer IN (SELECT key_id FROM person_keys WHERE person=${person} AND method='wallet'))`;

// What an erasure waits for, each on a request `r`. Whoever asked reads it in
// the export; the nightly run leaves the request alone until it is settled.
const book = 'SELECT account_id FROM account_wallets WHERE wallet=r.wallet';
const waits = {
  waits_last_owner: `EXISTS (SELECT 1 FROM team_members m WHERE m.wallet=r.wallet AND m.owner=1
    AND NOT EXISTS (SELECT 1 FROM team_members o WHERE o.account_id=m.account_id AND o.owner=1 AND o.wallet<>m.wallet))`,
  waits_balance: `(SELECT coalesce(sum(amount_cents),0)<>0 FROM ledger_lines WHERE account_id IN (${book}))`,
  waits_open_checkout: `EXISTS (SELECT 1 FROM checkouts WHERE state='open' AND (wallet=r.wallet OR account_id IN (${book})))`,
  waits_refund: `EXISTS (SELECT 1 FROM closure_refunds c JOIN ledger_lines l ON l.id=c.lot_line_id
    WHERE c.state IN ('due','failed') AND l.account_id IN (${book}))`,
  waits_signed_release: `EXISTS (SELECT 1 FROM fleet_releases f WHERE ${signedBy('r.wallet')}
    AND f.seq=(SELECT max(seq) FROM fleet_releases WHERE engine=f.engine))`,
};
const waiting = Object.entries(waits).map(([name, sql]) => `${sql} AS ${name}`);

// `?1` is the wallet, `?2` its digest. A row shared with somebody else says
// what the person did in it, never the other person's words or address.
// test/personal-inventory.ts declares every column, exported or not.
const projections: Record<string, string> = {
  persons: 'created_at FROM persons WHERE number=?1',
  person_keys: 'id,method,alg,key_id,created_at,revoked_at FROM person_keys WHERE person=?1',
  wallet_profiles: 'name,avatar,updated_at FROM wallet_profiles WHERE wallet=?1',
  wallet_sign_ins: 'first_seen_at,last_seen_at FROM wallet_sign_ins WHERE wallet=?1',
  wallet_strip_layouts: 'layout,updated_at FROM wallet_strip_layouts WHERE wallet=?1',
  ritual_rsvps: 'ritual_id,created_at FROM ritual_rsvps WHERE wallet=?1',
  community_follows: 'community_id,created_at FROM community_follows WHERE wallet=?1',
  personal_erasure_requests: `requested_at,${waiting.join(',')} FROM personal_erasure_requests r WHERE wallet=?1`,
  wallet_session_epochs: 'issued_at FROM wallet_session_epochs WHERE wallet=?1',
  device_sessions: 'device,issued_at,expires_at FROM device_sessions WHERE wallet=?1',
  account_blocks:
    'blocked,changed_at,wallet_hash=?2 AS own,actor_hash=?2 AS decided FROM account_blocks WHERE wallet_hash=?2 OR actor_hash=?2',
  community_requests:
    'id,community_id,kind,CASE WHEN wallet=?1 THEN note END AS note,state,created_at,decided_at,wallet=?1 AS own,decided_by IS ?1 AS decided FROM community_requests WHERE wallet=?1 OR decided_by=?1',
  account_wallets: 'wallet,account_id FROM account_wallets WHERE wallet=?1',
  accounts: `id,kind,created_at FROM accounts WHERE id IN ${personal}`,
  checkouts: 'account_id,amount_key,created_at,state FROM checkouts WHERE wallet=?1',
  ledger_lines: `id,account_id,kind,amount_cents,at,vat_cents,world_id,day,minutes_running,minutes_stopped,size,tariff_version_id,reason,corrects_line_id,lot_line_id FROM ledger_lines WHERE account_id IN ${personal} ORDER BY at,id`,
  at_zero_periods: `starts_on,started_at,ends_on,ended_by_line_id FROM at_zero_periods WHERE account_id IN ${personal}`,
  closure_refunds: `lot_line_id,amount_cents,state,created_at FROM closure_refunds WHERE lot_line_id IN (SELECT id FROM ledger_lines WHERE account_id IN ${personal})`,
  worlds: `id,first_seen_on FROM worlds WHERE account_id IN ${personal}`,
  keep_marks: `world_id,delete_on,marked_on FROM keep_marks WHERE account_id IN ${personal}`,
  close_reports: `world_id,day,reason,reported_on FROM close_reports WHERE account_id IN ${personal}`,
  team_members: 'account_id,role,added_at,owner,stand_in FROM team_members WHERE wallet=?1',
  team_member_roles: 'account_id,role_id FROM team_member_roles WHERE wallet=?1',
  team_profiles: 'account_id,created_at FROM team_profiles WHERE created_by=?1',
  team_log:
    'seq,account_id,at,act,actor=?1 AS performed FROM team_log WHERE actor=?1 OR subject=?1',
  community_invitations:
    'id,community_id,CASE WHEN accepted_by=?1 THEN email END AS email,created_at,expires_at,accepted_at,created_by=?1 AS issued,accepted_by IS ?1 AS accepted FROM community_invitations WHERE created_by=?1 OR accepted_by=?1',
  team_agents: `account_id,agent_id,${[
    'name',
    'auth_kind',
    'token_created_at',
    'enabled',
    'state',
    'updated_at',
    'connected_via',
    'hears',
    'presence_json',
    'worlds_mode',
  ]
    .map((column) => `CASE WHEN responsible_wallet=?1 THEN ${column} END AS ${column}`)
    .join(
      ',',
    )},responsible_wallet=?1 AS responsible,created_by=?1 AS creator,created_at FROM team_agents WHERE responsible_wallet=?1 OR created_by=?1`,
  team_agent_passes: `account_id,agent_id,aud,t FROM team_agent_passes WHERE (account_id,agent_id) IN ${ownAgents}`,
  team_agent_roles: `account_id,agent_id,role_id FROM team_agent_roles WHERE (account_id,agent_id) IN ${ownAgents}`,
  team_agent_worlds: `account_id,agent_id,world_id FROM team_agent_worlds WHERE (account_id,agent_id) IN ${ownAgents}`,
  rituals: 'id,community_id,created_at FROM rituals WHERE created_by=?1',
  community_cards: 'community_id,edited_at FROM community_cards WHERE edited_by=?1',
  community_logos: 'community_id,uploaded_at FROM community_logos WHERE uploaded_by=?1',
  community_fields: 'community_id,edited_at FROM community_fields WHERE edited_by=?1',
  community_terms: 'account_id,seq,version,published_at FROM community_terms WHERE published_by=?1',
  community_closures:
    'id,community_id,requested_by=?1 AS requested,restored_by=?1 AS restored FROM community_closures WHERE requested_by=?1 OR restored_by=?1',
  world_names: 'world_id,renamed_at FROM world_names WHERE renamed_by=?1',
  world_placements: `world_id,placed_at FROM world_placements WHERE placed_by=?1 OR account_id IN ${personal}`,
  world_placement_log: `seq,world_id,placed_at FROM world_placement_log WHERE placed_by=?1
    OR account_id IN ${personal} OR from_account_id IN ${personal}`,
  world_privacy_log: 'seq,world_id,changed_at FROM world_privacy_log WHERE changed_by=?1',
  fleet_releases:
    'engine,seq,published_at,published_by=?1 AS published,' +
    `${signedBy('?1')} AS signed FROM fleet_releases WHERE published_by=?1 OR ${signedBy('?1')}`,
  tariff_versions: 'id,created_at FROM tariff_versions WHERE created_by=?1',
};

export async function exportPersonalData(db: TillDatabase, identity: unknown) {
  const wallet = readPerson(identity);
  if (!wallet) return { ok: false } as const;
  const walletHash = await sha256Hex(wallet);
  const entries = Object.entries(projections);
  const rows = await db.batch<Row>(
    entries.map(([, sql]) => {
      const query = db.prepare(`SELECT ${sql}`);
      return sql.includes('?2') ? query.bind(wallet, walletHash) : query.bind(wallet);
    }),
  );
  const tables: Record<string, Row[]> = {};
  for (const [index, [name]] of entries.entries()) {
    const result = rows[index];
    if (!result?.success) throw new Error('incomplete export');
    tables[name] = result.results;
  }
  return { ok: true, wallet, tables } as const;
}

// Only issuance may allocate a generation. Verification must never recreate one.
export async function sessionEpoch(
  db: TillDatabase,
  identity: unknown,
  create: boolean,
  epoch: number,
) {
  const wallet = readWallet(identity);
  if (!wallet) return null;
  const walletHash = await sha256Hex(wallet);
  const now = Math.floor(Date.now() / 1000);
  const allowed = `${accessReady('?3', '?4')} AND NOT EXISTS (SELECT 1 FROM account_blocks WHERE wallet_hash=?2 AND blocked=1)`;
  if (create === true) {
    await db
      .prepare(
        `INSERT INTO wallet_session_epochs(wallet,epoch,issued_at) SELECT ?1,lower(hex(randomblob(20))),?5 WHERE ${allowed}
      ON CONFLICT(wallet) DO NOTHING`,
      )
      .bind(wallet, walletHash, epoch, now, new Date().toISOString())
      .run();
  }
  return db
    .prepare(`SELECT epoch FROM wallet_session_epochs WHERE wallet=?1 AND ${allowed}`)
    .bind(wallet, walletHash, epoch, now)
    .first<string>('epoch');
}

// Pending legal review. No timed disposal of accounting records is scheduled.
export const booksRetentionDays: number | null = null;

/** Puts one erasure in the log, unless a lost answer already did, and checks that it is there. */
async function publish(log: ClosureLog, walletHash: string, at: string, fresh: boolean) {
  const recorded = async () =>
    (await log.list()).some(
      (entry) => entry.kind === 'erasure' && entry.walletHash === walletHash && entry.at === at,
    );
  if (!fresh && (await recorded())) return;
  await log.record({ kind: 'erasure', walletHash, at });
  if (!(await recorded())) throw new Error('unconfirmed erasure delivery');
}

export async function finishErasure(db: TillDatabase, identity: unknown, log: ClosureLog) {
  const wallet = readPerson(identity);
  if (!wallet || !log.enabled) return { ok: false } as const;
  const walletHash = await sha256Hex(wallet);
  // The trigger consumes and enqueues atomically. While delivery is pending,
  // a retry may publish that cutoff only, never erase a returning person.
  const [consumed, pending] = await db.batch<{ at: string }>([
    db
      .prepare(
        `UPDATE personal_erasure_requests SET alias='0x'||lower(hex(randomblob(20))),
      book_id='closed_'||lower(hex(randomblob(20))),delivery_hash=?2,delivery_at=?3
      WHERE wallet=?1 AND alias IS NULL AND NOT EXISTS
        (SELECT 1 FROM erasure_outbox WHERE wallet_hash=?2)`,
      )
      .bind(wallet, walletHash, new Date().toISOString()),
    db.prepare('SELECT at FROM erasure_outbox WHERE wallet_hash=?1').bind(walletHash),
  ]);
  if (!consumed?.success || !pending?.success) throw new Error('incomplete erasure transaction');
  const at = pending.results[0]?.at;
  if (!at) return { ok: false } as const;

  await publish(log, walletHash, at, consumed.meta.changes > 0);
  const [receipt, remaining] = await db.batch([
    db.prepare('DELETE FROM erasure_outbox WHERE wallet_hash=?1 AND at=?2').bind(walletHash, at),
    db
      .prepare(
        `SELECT 1 FROM personal_erasure_requests WHERE wallet=?1
      UNION SELECT 1 FROM erasure_outbox WHERE wallet_hash=?2`,
      )
      .bind(wallet, walletHash),
  ]);
  if (!receipt?.success || !remaining?.success)
    throw new Error('incomplete erasure acknowledgement');
  return { ok: remaining.results.length === 0 } as const;
}

/** The most requests one night takes: each one reads the closure log. */
const ERASURES_PER_RUN = 50;

/**
 * The nightly run: delivers what an earlier night left in the queue, then
 * finishes every request that waits for nothing, oldest first. One that fails
 * stops no other. It throws when a delivery fails, never with an address in the
 * words; a request that waits is not a failure. Without a closure log the door
 * is closed: the night leaves everything as it is and does not fail.
 */
export async function finishDueErasures(db: TillDatabase, log: ClosureLog): Promise<void> {
  if (!log.enabled) return;
  const [queue, due] = await db.batch<Row>([
    db
      .prepare('SELECT wallet_hash,at FROM erasure_outbox ORDER BY at LIMIT ?1')
      .bind(ERASURES_PER_RUN),
    db
      .prepare(
        `SELECT wallet FROM personal_erasure_requests r WHERE alias IS NULL
          AND NOT (${Object.values(waits).join(' OR ')}) ORDER BY requested_at LIMIT ?1`,
      )
      .bind(ERASURES_PER_RUN),
  ]);
  if (!queue?.success || !due?.success) throw new Error('incomplete erasure queue');
  const jobs = [
    ...queue.results.map((row) => async () => {
      const [walletHash, at] = [String(row['wallet_hash']), String(row['at'])];
      await publish(log, walletHash, at, false);
      await db
        .prepare('DELETE FROM erasure_outbox WHERE wallet_hash=?1 AND at=?2')
        .bind(walletHash, at)
        .run();
      return true;
    }),
    ...due.results.map((row) => async () => (await finishErasure(db, row['wallet'], log)).ok),
  ];
  let unfinished = 0;
  for (const job of jobs) if (!(await job().catch(() => false))) unfinished++;
  if (unfinished > 0)
    throw new Error(`${unfinished} erasure(s) unfinished: tried again next night`);
}

// One atomic first stage. No owner transfer, grant revocation or financial
// write here. Requests must stay pending until all remaining stores agree.
// Without a closure log a restored copy would bring the account back, so the
// door is closed: nothing is recorded and nothing is deleted.
export async function startErasure(
  db: TillDatabase,
  identity: unknown,
  log: ClosureLog,
  now: Date,
) {
  const wallet = readPerson(identity);
  if (!wallet || !log.enabled) return { ok: false } as const;
  await db.batch([
    db
      .prepare(
        'INSERT INTO personal_erasure_requests(wallet,requested_at) VALUES (?1,?2) ON CONFLICT(wallet) DO NOTHING',
      )
      .bind(wallet, now.toISOString()),
    ...[
      'wallet_profiles',
      'wallet_sign_ins',
      'wallet_strip_layouts',
      'ritual_rsvps',
      'community_follows',
    ].map((table) => db.prepare(`DELETE FROM ${table} WHERE wallet=?1`).bind(wallet)),
  ]);
  return { ok: true, status: 'pending' } as const;
}

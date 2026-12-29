/**
 * Closing a community (decision D-131, 2026-12-09), the database work behind
 * `AccountDesk.closeCommunity`, `restoreCommunity` and `closures`, and the
 * nightly purge (`purgeDue`). The pure rules and the three terms live in
 * `../lib/closures`; the tables in migration 0031.
 *
 * Who may close or restore: an owner of the community's organization, or the
 * house (numinia.com's word, `house === true`). A community with no
 * organization has no owner: only the house. The founding community
 * (`numen-games`) is never closed. Every argument is read as untrusted; a
 * refusal is an answer with problems in words, never a throw.
 *
 * What the purge does to what the community held — decided table by table,
 * from the inventory of migrations 0003 to 0031:
 *
 * ERASED — people and content (everything that is not the books):
 *   team_members, team_member_roles, team_roles   members and their roles
 *   team_agents, team_agent_roles, team_agent_worlds, team_agent_passes
 *                                                 the community's AIs and
 *                                                 their access tokens/keys
 *   organization_settings, organization_ai_brain  settings and the AI brain
 *   community_terms                               published terms (migration
 *                                                 0031 lifts their guard for
 *                                                 a purged closure only)
 *   world_placements                              which worlds were placed in it
 *   community_requests, community_follows         claims, joins and followers
 *   community_invitations                         invitations (an email, the
 *                                                 wallets of who invited and
 *                                                 who accepted)
 *   rituals and their ritual_rsvps                encounters and who was going
 *   community_cards, community_logos,
 *   community_fields                              the page: card, face, logo and
 *                                                 what the house wrote over it
 *   wallet_strip_layouts                          only the square of the
 *                                                 account, out of every strip
 *                                                 (the strips themselves stay:
 *                                                 they are people's, not the
 *                                                 community's)
 *
 * KEPT — the books and what the database itself refuses to delete:
 *   accounts, ledger_lines, checkouts, worlds     the money and who paid
 *   team_profiles                                 the name the books carry
 *   at_zero_periods, keep_marks, close_reports    the close's own tables
 *   team_log, world_placement_log                 append-only logs (triggers)
 *   organization_repositories                     the link to the repository
 *                                                 (guarded by a trigger of 0027)
 *   community_closures, closure_refunds           this cut's own rows
 *   world_names, fleet_releases, tariff_versions  not the community's
 *   account_wallets, wallet_profiles, wallet_sign_ins
 *                                                 a person's, not a community's
 * The logs keep the wallets of whoever acted: the lawyer decides whether they
 * are erased with the books when the term runs out (phase 3).
 *
 * The purge writes `purged_at` FIRST and then deletes, all in one batch (a
 * transaction): the two triggers of 0031 that guard the last owner and the
 * published terms look for a purged closure of the account, and a failure
 * anywhere leaves the community in the trash untouched.
 *
 * Nothing here calls Stripe. A refund order stays `due`: sending it to Stripe
 * by payment intent is the next cut and needs Pablo (keys, an Oracle's
 * approval). The sender must work out the remainder of the lot again at the
 * moment of sending (`lotsAt`): the order was worked out at the purge, and a
 * refund booked since (the minute's poll books `charge.refunded` as a refund
 * line) would otherwise be refunded twice.
 */

import { readWallet } from '../lib/accounts';
import {
  CLOSURE_PROBLEMS,
  FOUNDER_COMMUNITY,
  booksLockedUntil,
  closureState,
  refundOrders,
  restoreUntil,
  withoutSquare,
  type ClosureState,
  type RefundOrderState,
} from '../lib/closures';
import { COMMUNITY_PROBLEMS, communityAccountId, readCommunityId } from '../lib/community-teams';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { readStripLayout } from '../lib/strip-layouts';
import { PROBLEMS, SELECT_LINES, ledgerLineOf, refuse, type Refusal } from './accounts';
import { loadOrganization, memberIn } from './organizations';
import { column, text, instant, type Row, type TillDatabase } from './repository';

/** One refund order as the store shows it: how much, and where it stands. */
export interface RefundView {
  readonly amountCents: number;
  readonly state: RefundOrderState | 'sent' | 'failed';
}

/** One closure that is not over. `trash`: restorable; `due`: the trash ran out, the night's run purges it; `purged`: final. */
export interface ClosureView {
  readonly communityId: string;
  /** The community's till account; null when it never had one. */
  readonly accountId: string | null;
  readonly state: Exclude<ClosureState, 'restored'>;
  readonly requestedAt: string;
  readonly restoreUntil: string;
  /** Set at the purge: the books stay locked until then. */
  readonly booksLockedUntil: string | null;
  /** The refund orders of the purge; only for the house (empty for anyone else, and before the purge). */
  readonly refunds: readonly RefundView[];
}

export type CloseAnswer = { readonly ok: true; readonly closure: ClosureView } | Refusal;
export type RestoreAnswer =
  { readonly ok: true; readonly communityId: string; readonly restoredAt: string } | Refusal;
export type ClosuresAnswer =
  { readonly ok: true; readonly closures: readonly ClosureView[] } | Refusal;

/** What one night's purge did. */
export interface PurgeRun {
  /** Closures purged. */
  readonly purged: number;
  /** Refund orders written, `manual` ones included. */
  readonly orders: number;
}

interface ClosureRecord {
  readonly id: string;
  readonly communityId: string;
  readonly accountId: string | null;
  readonly requestedAt: string;
  readonly restoreUntil: string;
  readonly restoredAt: string | null;
  readonly purgedAt: string | null;
  readonly booksLockedUntil: string | null;
}

const COLUMNS = `id, community_id, account_id, requested_at, restore_until, restored_at, purged_at,
                 books_locked_until`;

const SELECT_LIVE = `SELECT ${COLUMNS} FROM community_closures WHERE community_id = ?1 AND restored_at IS NULL`;

const SELECT_ALL_LIVE = `
  SELECT ${COLUMNS} FROM community_closures WHERE restored_at IS NULL ORDER BY requested_at, id`;

const SELECT_DUE = `
  SELECT ${COLUMNS} FROM community_closures
   WHERE restored_at IS NULL AND purged_at IS NULL AND restore_until <= ?1
   ORDER BY restore_until, id`;

const SELECT_REFUNDS = `
  SELECT closure_id, amount_cents, state FROM closure_refunds ORDER BY closure_id, created_at, lot_line_id`;

/** The account is recorded only when it exists: a community with no till account can still be closed. */
const INSERT_CLOSURE = `
  INSERT INTO community_closures (id, community_id, account_id, requested_by, requested_at, restore_until)
  SELECT ?1, ?2, (SELECT id FROM accounts WHERE id = ?3), ?4, ?5, ?6
   WHERE true
  ON CONFLICT (community_id) WHERE restored_at IS NULL DO NOTHING`;

/** Restored only inside the trash; the trigger of 0031 and this guard agree. */
const RESTORE = `
  UPDATE community_closures SET restored_at = ?2, restored_by = ?3
   WHERE id = ?1 AND restored_at IS NULL AND purged_at IS NULL AND restore_until > ?2`;

const MARK_PURGED = `
  UPDATE community_closures SET purged_at = ?2, books_locked_until = ?3
   WHERE id = ?1 AND purged_at IS NULL AND restored_at IS NULL AND restore_until <= ?2`;

/** True while closure ?1 is purged: every deletion below is guarded by it. */
const PURGED = `EXISTS (
  SELECT 1 FROM community_closures WHERE id = ?1 AND purged_at IS NOT NULL AND restored_at IS NULL)`;

const INSERT_REFUNDS = `
  INSERT INTO closure_refunds (closure_id, lot_line_id, stripe_payment_id, amount_cents, state, created_at)
  SELECT ?1, json_extract(value, '$.lotLineId'), json_extract(value, '$.stripePaymentId'),
         json_extract(value, '$.amountCents'), json_extract(value, '$.state'), ?3
    FROM json_each(?2) WHERE ${PURGED}`;

const SELECT_STRIPS_WITH = `SELECT wallet, layout FROM wallet_strip_layouts WHERE instr(layout, ?1) > 0`;

/** Every strip in `?2` (`[{ wallet, layout }]`, the layout as JSON text) gets that layout. */
const UPDATE_STRIPS = `
  UPDATE wallet_strip_layouts
     SET layout = (SELECT json_extract(e.value, '$.layout') FROM json_each(?2) AS e
                    WHERE json_extract(e.value, '$.wallet') = wallet_strip_layouts.wallet),
         updated_at = ?3
   WHERE wallet IN (SELECT json_extract(value, '$.wallet') FROM json_each(?2)) AND ${PURGED}`;

/**
 * The tables erased by the account's id, children before parents: roles held
 * go before the members and roles they point at, agents' rows before agents.
 */
const ERASED_BY_ACCOUNT = [
  'team_member_roles',
  'team_agent_roles',
  'team_agent_worlds',
  'team_agent_passes',
  'team_agents',
  'team_members',
  'team_roles',
  'world_placements',
  'organization_settings',
  'organization_ai_brain',
  'community_terms',
] as const;

/** The tables erased by the community's id. */
const ERASED_BY_COMMUNITY = [
  'community_requests',
  'community_follows',
  // Invitations carry an email and the wallets that invited and accepted.
  'community_invitations',
] as const;

/** Rituals go with their RSVPs, and the card with its logo: the page. */
const ERASED_PAGE = [
  `DELETE FROM ritual_rsvps WHERE ritual_id IN (SELECT id FROM rituals WHERE community_id = ?2) AND ${PURGED}`,
  `DELETE FROM rituals WHERE community_id = ?2 AND ${PURGED}`,
  `DELETE FROM community_logos WHERE community_id = ?2 AND ${PURGED}`,
  `DELETE FROM community_cards WHERE community_id = ?2 AND ${PURGED}`,
  `DELETE FROM community_fields WHERE community_id = ?2 AND ${PURGED}`,
] as const;

function nullableInstant(row: Row, name: string): string | null {
  return column(row, name) === null ? null : instant(row, name);
}

function recordOf(row: Row): ClosureRecord {
  return {
    id: text(row, 'id'),
    communityId: text(row, 'community_id'),
    accountId: column(row, 'account_id') === null ? null : text(row, 'account_id'),
    requestedAt: instant(row, 'requested_at'),
    restoreUntil: instant(row, 'restore_until'),
    restoredAt: nullableInstant(row, 'restored_at'),
    purgedAt: nullableInstant(row, 'purged_at'),
    booksLockedUntil: nullableInstant(row, 'books_locked_until'),
  };
}

function viewOf(record: ClosureRecord, now: string, refunds: readonly RefundView[]): ClosureView {
  // A live record is never restored: its state is trash, due or purged.
  const state = closureState(record, now) as ClosureView['state'];
  return {
    communityId: record.communityId,
    accountId: record.accountId,
    state,
    requestedAt: record.requestedAt,
    restoreUntil: record.restoreUntil,
    booksLockedUntil: record.booksLockedUntil,
    refunds,
  };
}

function refundStateOf(value: string): RefundView['state'] {
  if (value === 'due' || value === 'sent' || value === 'failed' || value === 'manual') return value;
  throw new TypeError(`till database: unknown refund state ${value}`);
}

async function liveClosure(db: TillDatabase, communityId: string): Promise<ClosureRecord | null> {
  const row = await db.prepare(SELECT_LIVE).bind(communityId).first<Row>();
  return row === null ? null : recordOf(row);
}

/** The words of a refusal for whoever may not close or restore, or null: an owner of the organization, or the house. */
async function mayAct(
  db: TillDatabase,
  wallet: string,
  accountId: string,
  house: boolean,
): Promise<Refusal | null> {
  if (house) return null;
  const org = await loadOrganization(db, accountId);
  if (org === null) return refuse(CLOSURE_PROBLEMS.noOrganization);
  return memberIn(org, wallet)?.isOwner === true ? null : refuse(CLOSURE_PROBLEMS.notOwner);
}

interface Asked {
  readonly wallet: string;
  readonly communityId: string;
  readonly house: boolean;
}

/** The three arguments every act reads, or the refusal naming what is wrong. */
function read(sentWallet: unknown, sentCommunity: unknown, sentHouse: unknown): Asked | Refusal {
  const wallet = readWallet(sentWallet);
  const communityId = readCommunityId(sentCommunity);
  const house = readHouse(sentHouse);
  if (wallet === undefined || communityId === undefined || house === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(communityId === undefined ? [COMMUNITY_PROBLEMS.community] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
    );
  }
  return { wallet, communityId, house };
}

/**
 * `AccountDesk.closeCommunity`: the community goes to the trash for
 * `TRASH_DAYS` days. Closing a community already in the trash (or due) answers
 * the closure it has, unchanged; a purged one is final.
 */
export async function closeCommunity(
  db: TillDatabase,
  sentWallet: unknown,
  sentCommunity: unknown,
  sentHouse: unknown,
  now: Date,
  founder: string = FOUNDER_COMMUNITY,
): Promise<CloseAnswer> {
  const asked = read(sentWallet, sentCommunity, sentHouse);
  if ('problems' in asked) return asked;
  const { wallet, communityId, house } = asked;
  if (communityId === founder) return refuse(CLOSURE_PROBLEMS.founder);
  const refused = await mayAct(db, wallet, await communityAccountId(communityId), house);
  if (refused !== null) return refused;
  const at = now.toISOString();
  const live = await liveClosure(db, communityId);
  if (live !== null && live.purgedAt !== null) return refuse(CLOSURE_PROBLEMS.purged);
  if (live !== null) return { ok: true, closure: viewOf(live, at, []) };
  await db
    .prepare(INSERT_CLOSURE)
    .bind(
      `clo_${crypto.randomUUID().replaceAll('-', '')}`,
      communityId,
      await communityAccountId(communityId),
      wallet,
      at,
      restoreUntil(at),
    )
    .run();
  // Another call may have closed it first: the closure that stands is answered.
  const closed = await liveClosure(db, communityId);
  if (closed === null) throw new Error('till database: a closure is not there');
  return { ok: true, closure: viewOf(closed, at, []) };
}

/** `AccountDesk.restoreCommunity`: out of the trash, only while the trash has not run out and nothing was purged. */
export async function restoreCommunity(
  db: TillDatabase,
  sentWallet: unknown,
  sentCommunity: unknown,
  sentHouse: unknown,
  now: Date,
): Promise<RestoreAnswer> {
  const asked = read(sentWallet, sentCommunity, sentHouse);
  if ('problems' in asked) return asked;
  const { wallet, communityId, house } = asked;
  const refused = await mayAct(db, wallet, await communityAccountId(communityId), house);
  if (refused !== null) return refused;
  const live = await liveClosure(db, communityId);
  if (live === null) return refuse(CLOSURE_PROBLEMS.notClosed);
  if (live.purgedAt !== null) return refuse(CLOSURE_PROBLEMS.purged);
  const at = now.toISOString();
  if (closureState(live, at) === 'due') return refuse(CLOSURE_PROBLEMS.expired);
  const restored = await db.prepare(RESTORE).bind(live.id, at, wallet).run();
  // Guarded by the same rule: nothing changed means somebody got there first.
  if (restored.meta.changes !== 1) return refuse(CLOSURE_PROBLEMS.notClosed);
  return { ok: true, communityId, restoredAt: at };
}

/**
 * `AccountDesk.closures`: every closure that is not over — in the trash, due or
 * purged — for numinia.com to hide the community and to show «Recuperar»
 * with its date. Ids, states and dates only; the refund orders (amounts) only
 * when the caller is the house. Writes nothing.
 */
export async function listClosures(
  db: TillDatabase,
  sentHouse: unknown,
  now: Date,
): Promise<ClosuresAnswer> {
  const house = readHouse(sentHouse);
  if (house === undefined) return refuse(ORG_PROBLEMS.house);
  const results = await db.batch<Row>([
    db.prepare(SELECT_ALL_LIVE),
    ...(house ? [db.prepare(SELECT_REFUNDS)] : []),
  ]);
  const records = (results[0]?.results ?? []).map(recordOf);
  const refunds = new Map<string, RefundView[]>();
  for (const row of results[1]?.results ?? []) {
    const id = text(row, 'closure_id');
    const amountCents = column(row, 'amount_cents');
    if (typeof amountCents !== 'number') throw new TypeError('till database: amount_cents');
    refunds.set(id, [
      ...(refunds.get(id) ?? []),
      { amountCents, state: refundStateOf(text(row, 'state')) },
    ]);
  }
  const at = now.toISOString();
  return {
    ok: true,
    closures: records.map((record) => viewOf(record, at, refunds.get(record.id) ?? [])),
  };
}

/** The strips that hold the account's square, each without it, as `[{ wallet, layout }]`. */
async function stripsWithout(
  db: TillDatabase,
  accountId: string,
): Promise<{ wallet: string; layout: string }[]> {
  const { results } = await db.prepare(SELECT_STRIPS_WITH).bind(accountId).all<Row>();
  const strips: { wallet: string; layout: string }[] = [];
  for (const row of results) {
    // What was written was read first; a strip that no longer reads is left as it is.
    const layout = readStripLayout(JSON.parse(text(row, 'layout')));
    if (layout === undefined) continue;
    strips.push({
      wallet: text(row, 'wallet'),
      layout: JSON.stringify(withoutSquare(layout, accountId)),
    });
  }
  return strips;
}

/** Purges one closure whose trash has run out, in ONE batch; the number of refund orders, or null when it was no longer due. */
async function purgeOne(
  db: TillDatabase,
  record: ClosureRecord,
  at: string,
): Promise<number | null> {
  const { id, communityId, accountId } = record;
  const lines =
    accountId === null
      ? []
      : (await db.prepare(SELECT_LINES).bind(accountId).all<Row>()).results.map(ledgerLineOf);
  const orders = refundOrders(lines, at);
  const strips = accountId === null ? [] : await stripsWithout(db, accountId);
  const statements: D1PreparedStatement[] = [
    // First: the two guards of 0031 look for it.
    db.prepare(MARK_PURGED).bind(id, at, booksLockedUntil(at)),
    ...(orders.length === 0
      ? []
      : [db.prepare(INSERT_REFUNDS).bind(id, JSON.stringify(orders), at)]),
    ...(strips.length === 0
      ? []
      : [db.prepare(UPDATE_STRIPS).bind(id, JSON.stringify(strips), at)]),
    ...(accountId === null
      ? []
      : ERASED_BY_ACCOUNT.map((table) =>
          db
            .prepare(`DELETE FROM ${table} WHERE account_id = ?2 AND ${PURGED}`)
            .bind(id, accountId),
        )),
    ...ERASED_BY_COMMUNITY.map((table) =>
      db
        .prepare(`DELETE FROM ${table} WHERE community_id = ?2 AND ${PURGED}`)
        .bind(id, communityId),
    ),
    ...ERASED_PAGE.map((sql) => db.prepare(sql).bind(id, communityId)),
  ];
  const results = await db.batch(statements);
  return results[0]?.meta.changes === 1 ? orders.length : null;
}

/**
 * The nightly purge (phase 2): every closure whose trash has run out is
 * purged — refund orders written, people and content erased, `purged_at` and
 * `books_locked_until` set. Run after the nightly close, so the world days
 * the community really used are charged before its remainder is worked out.
 * A purged closure is final; a second run writes nothing.
 */
export async function purgeDue(db: TillDatabase, now: Date): Promise<PurgeRun> {
  const at = now.toISOString();
  const { results } = await db.prepare(SELECT_DUE).bind(at).all<Row>();
  let purged = 0;
  let orders = 0;
  for (const row of results) {
    const written = await purgeOne(db, recordOf(row), at);
    if (written === null) continue;
    purged += 1;
    orders += written;
  }
  return { purged, orders };
}

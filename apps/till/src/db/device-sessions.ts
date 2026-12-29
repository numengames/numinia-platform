import { readWallet } from '../lib/accounts';
import { holderOf } from './persons';
import { sha256Hex } from '../lib/restore';
import type { TillDatabase } from './repository';

function seconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Use in the statement itself. Arguments are SQL parameter references, never caller input. */
export function accessReady(epoch: string, at: string) {
  return `EXISTS (SELECT 1 FROM access_recovery WHERE id=1 AND epoch=${epoch} AND opens_at<=${at})`;
}

/** The unique insert decides the winner, never a read followed by a write. */
export async function consumeLoginNonce(
  db: TillDatabase,
  epoch: number,
  digest: string,
  expiresAt: number,
) {
  const now = seconds();
  if (
    typeof digest !== 'string' ||
    !/^[0-9a-f]{64}$/.test(digest) ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now
  )
    return false;
  // The store sends floor(untilMs / 1000) + 1 for retention. Undo that extra
  // second only when deriving the issuance of the five-minute challenge.
  const issuedAt = expiresAt - 1 - 5 * 60;
  const [, claim] = await db.batch([
    db.prepare('DELETE FROM login_nonces WHERE expires_at <= ?1').bind(now),
    db
      .prepare(
        `INSERT INTO login_nonces(digest,expires_at) SELECT ?1,?2 WHERE ${accessReady('?3', '?4')}
         ON CONFLICT(digest) DO NOTHING`,
      )
      .bind(digest, expiresAt, epoch, Math.min(now, issuedAt)),
  ]);
  return claim?.success === true && claim.meta.changes === 1;
}

function randomHex(length: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The site supplies a general label, never a raw request header. */
function deviceLabel(device: string) {
  return (
    typeof device === 'string' &&
    device.length <= 64 &&
    device.trim() !== '' &&
    /^[\p{L}\p{M}\p{N} ()·•/.,_–—-]+$/u.test(device) &&
    !/(?:\d+\.){3}\d+|\/\d|0x[0-9a-f]{40}|per_[0-9a-f]{32}/i.test(device)
  );
}

export async function openDeviceSession(
  db: TillDatabase,
  epoch: number,
  wallet: string,
  device: string,
  issuedAt: number,
  expiresAt: number,
) {
  const now = seconds();
  if (
    !readWallet(wallet) ||
    !deviceLabel(device) ||
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(expiresAt) ||
    issuedAt > now ||
    expiresAt <= now ||
    expiresAt - issuedAt > 12 * 60 * 60
  )
    return null;
  const sid = randomHex(20);
  const [hash, walletHash] = await Promise.all([sha256Hex(sid), sha256Hex(wallet)]);
  // Guard the insert itself: a concurrent block either prevents it or deletes it.
  const [, opened] = await db.batch([
    db.prepare('DELETE FROM device_sessions WHERE expires_at <= ?1').bind(now),
    db
      .prepare(
        `INSERT INTO device_sessions(id,sid_hash,wallet,device,issued_at,expires_at,restore_epoch)
      SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE ${accessReady('?7', '?5')} AND NOT EXISTS
        (SELECT 1 FROM account_blocks WHERE wallet_hash=?8 AND blocked=1)`,
      )
      .bind(randomHex(16), hash, wallet, device.trim(), issuedAt, expiresAt, epoch, walletHash),
  ]);
  return opened?.success && opened.meta.changes === 1 ? sid : null;
}

const live = `wallet=?1 AND restore_epoch=?2 AND issued_at<=?3 AND expires_at>?3 AND ${accessReady('?2', '?3')}`;
const current = `SELECT 1 FROM device_sessions WHERE ${live} AND sid_hash=?4`;

function validKey(wallet: string, sid: string) {
  return readWallet(wallet) !== undefined && typeof sid === 'string' && /^[a-f0-9]{40}$/.test(sid);
}

export async function validDeviceSession(
  db: TillDatabase,
  epoch: number,
  wallet: string,
  sid: string,
) {
  if (!validKey(wallet, sid)) return false;
  const hash = await sha256Hex(sid);
  return (await db.prepare(current).bind(wallet, epoch, seconds(), hash).first()) !== null;
}

interface DeviceRow {
  id: string;
  device: string;
  issuedAt: number;
  expiresAt: number;
  current: number;
}

export async function listDeviceSessions(
  db: TillDatabase,
  epoch: number,
  wallet: string,
  sid: string,
) {
  if (!validKey(wallet, sid)) return [];
  const hash = await sha256Hex(sid);
  const { results } = await db
    .prepare(
      `SELECT id, device, issued_at AS issuedAt, expires_at AS expiresAt,
      sid_hash=?4 AS current FROM device_sessions WHERE ${live} AND EXISTS (${current})
      ORDER BY current DESC, issued_at DESC, id`,
    )
    .bind(wallet, epoch, seconds(), hash)
    .all<DeviceRow>();
  return results.map((row) => ({ ...row, current: row.current === 1 }));
}

/** Authorize the caller and remove the selected devices in the same statement. */
export async function revokeDeviceSession(
  db: TillDatabase,
  epoch: number,
  wallet: string,
  sid: string,
  target: string,
) {
  if (
    !validKey(wallet, sid) ||
    typeof target !== 'string' ||
    !/^(?:current|others|[0-9a-f]{32})$/.test(target)
  )
    return false;
  const hash = await sha256Hex(sid);
  const removed = await db
    .prepare(
      `DELETE FROM device_sessions WHERE ${live} AND EXISTS (${current})
      AND ((?5='current' AND sid_hash=?4) OR (?5='others' AND sid_hash<>?4) OR id=?5)`,
    )
    .bind(wallet, epoch, seconds(), hash, target)
    .run();
  return removed.success && removed.meta.changes > 0;
}

/** The site checks the actor's current platform permission and relative rank. */
export async function setAccountBlock(
  db: TillDatabase,
  epoch: number,
  named: string,
  blocked: boolean,
  actor: string,
  reason: string,
) {
  // A typed wallet blocks whoever holds it: sessions carry the person number.
  const wallet = readWallet(named) ? ((await holderOf(db, named)) ?? named) : undefined;
  if (
    wallet === undefined ||
    !readWallet(actor) ||
    wallet === actor ||
    typeof blocked !== 'boolean' ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.trim().length > 300 ||
    reason.includes('\0')
  )
    return false;
  const [walletHash, actorHash] = await Promise.all([sha256Hex(wallet), sha256Hex(actor)]);
  const now = seconds();
  const decision = db
    .prepare(
      `INSERT INTO account_blocks(wallet_hash,blocked,actor_hash,reason,changed_at)
    SELECT ?1,?2,?3,?4,?5 WHERE ${accessReady('?6', '?5')} ON CONFLICT(wallet_hash) DO UPDATE SET
      blocked=excluded.blocked, actor_hash=excluded.actor_hash, reason=excluded.reason,
      changed_at=excluded.changed_at, revision=account_blocks.revision+1`,
    )
    .bind(
      walletHash,
      Number(blocked),
      actorHash,
      reason.trim().replace(/0x[0-9a-f]{40}|per_[0-9a-f]{32}/gi, '[wallet]'),
      now,
      epoch,
    );
  const statements = [decision];
  if (blocked) {
    for (const table of ['wallet_session_epochs', 'device_sessions']) {
      statements.push(
        db
          .prepare(`DELETE FROM ${table} WHERE wallet=?1 AND ${accessReady('?2', '?3')}`)
          .bind(wallet, epoch, now),
      );
    }
  }
  const results = await db.batch(statements);
  return (
    results.length === statements.length &&
    results.every((row) => row.success) &&
    results[0]?.meta.changes === 1
  );
}

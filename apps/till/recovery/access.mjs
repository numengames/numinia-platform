// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import process from 'node:process';
import { DatabaseSync } from 'node:sqlite';

const columns = 'wallet_hash,blocked,actor_hash,reason,changed_at,revision';
const read = (db) => db.prepare(`SELECT ${columns} FROM account_blocks ORDER BY wallet_hash`).all();
const state = (db) => db.prepare('SELECT * FROM access_recovery WHERE id=1').get();
const hash = (rows) => createHash('sha256').update(JSON.stringify(rows)).digest('hex');

function decisions(db) {
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
    throw new Error('database integrity check failed');
  const rows = read(db);
  const hex = /^[0-9a-f]{64}$/;
  for (const row of rows) {
    if (
      !hex.test(row.wallet_hash) ||
      !hex.test(row.actor_hash) ||
      row.wallet_hash === row.actor_hash ||
      ![0, 1].includes(row.blocked) ||
      !Number.isSafeInteger(row.revision) ||
      row.revision < 1 ||
      !Number.isSafeInteger(row.changed_at) ||
      row.changed_at < 0 ||
      typeof row.reason !== 'string' ||
      !row.reason.trim() ||
      row.reason.includes('\0') ||
      row.reason.length > 300
    )
      throw new Error('invalid decision');
  }
  return rows;
}

function inspect(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec('BEGIN');
    const { epoch } = state(db);
    if (!Number.isSafeInteger(epoch) || epoch < 0) throw new Error('invalid source epoch');
    const rows = decisions(db);
    const digest = hash(rows);
    return { epoch, rows, digest, proof: `${epoch}:${rows.length}:${digest}` };
  } finally {
    db.close();
  }
}

function reconcile(source, target, epochText, expected) {
  const a = statSync(source, { bigint: true });
  const b = statSync(target, { bigint: true });
  if (!a.isFile() || !b.isFile() || (a.dev === b.dev && a.ino === b.ino))
    throw new Error('an independent source is required');
  const { epoch, rows, digest, proof } = inspect(source);
  const next = epoch + 1;
  if (proof !== expected || String(next) !== epochText || next > 2147483647)
    throw new Error('source or epoch mismatch');
  const db = new DatabaseSync(target);
  try {
    db.exec('BEGIN IMMEDIATE');
    const current = state(db);
    const previous = decisions(db);
    if (current.epoch === next) {
      if (current.source_digest !== digest || hash(previous) !== digest)
        throw new Error('already reconciled with different decisions');
      db.exec('COMMIT');
      return `applied=0 opens_at=${current.opens_at}`;
    }
    if (current.epoch > epoch) throw new Error('epoch rollback');
    // Both blocks and unblocks persist, including through erasure. No key may disappear.
    const byWallet = new Map(rows.map((row) => [row.wallet_hash, row]));
    for (const old of previous) {
      const last = byWallet.get(old.wallet_hash);
      if (
        !last ||
        last.revision < old.revision ||
        (last.revision === old.revision && JSON.stringify(last) !== JSON.stringify(old))
      )
        throw new Error('incomplete, stale or divergent source');
    }
    db.exec(
      'DELETE FROM account_blocks; DELETE FROM device_sessions; DELETE FROM wallet_session_epochs',
    );
    const insert = db.prepare(`INSERT INTO account_blocks(${columns}) VALUES (?,?,?,?,?,?)`);
    for (const row of rows) insert.run(...Object.values(row));
    // Start the full five-minute challenge lifetime plus a minute of clock margin here.
    const opens = Math.ceil(Date.now() / 1000) + 360;
    db.prepare('UPDATE access_recovery SET epoch=?, opens_at=?, source_digest=? WHERE id=1').run(
      next,
      opens,
      digest,
    );
    const gate = state(db);
    if (
      hash(read(db)) !== digest ||
      gate.epoch !== next ||
      gate.opens_at !== opens ||
      gate.source_digest !== digest
    )
      throw new Error('replay mismatch');
    db.exec('COMMIT');
    return `applied=1 opens_at=${opens}`;
  } finally {
    // SQLite rolls back any uncommitted transaction on close.
    db.close();
  }
}

const [command, source, ...args] = process.argv.slice(2);
if (command === 'inspect' && source && args.length === 0) {
  process.stdout.write(`${inspect(source).proof}\n`);
} else if (command === 'apply' && source && args.length === 3) {
  process.stdout.write(`${reconcile(source, ...args)}\n`);
} else throw new Error('invalid recovery command');

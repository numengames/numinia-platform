import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { MIGRATIONS, migrationFiles, sqliteD1 } from '../test/sqlite-d1.ts';

const hash = (data) => createHash('sha256').update(data).digest('hex');
const key = () => randomBytes(32).toString('hex');
const log = (data) => process.stdout.write(JSON.stringify(data) + '\n');
function inspect(db) {
  const tables = {};
  for (const { name } of db
    .prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")
    .all()) {
    const query = db.prepare(`SELECT * FROM "${name}"`);
    query.setReadBigInts(true);
    const rows = query
      .all()
      .map((row) =>
        JSON.stringify(row, (_, v) => (typeof v === 'bigint' ? { integer: String(v) } : v)),
      )
      .sort();
    tables[name] = { count: rows.length, sha256: hash(JSON.stringify(rows)) };
  }
  return tables;
}
function run(n) {
  const root = mkdtempSync(join(tmpdir(), 'till-drill-'));
  const target = join(root, 'till.sqlite');
  const secret = key();
  function call(script, args, expectedError, provided = secret) {
    const started = performance.now();
    const result = spawnSync(
      'python3',
      ['-B', fileURLToPath(new URL(script + '.py', import.meta.url)), ...args],
      {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, TILL_BACKUP_KEY: provided, TMPDIR: root },
      },
    );
    const ms = Number((performance.now() - started).toFixed(2));
    assert.equal(result.status, expectedError ? 1 : 0, result.stderr);
    if (expectedError) assert.equal(result.stderr.trim(), expectedError);
    log({ n, script, ms, result: expectedError ?? 'ok' });
    return result.stdout.trim();
  }
  try {
    const { sqlite } = sqliteD1();
    const files = migrationFiles().slice(0, n);
    assert.equal(files.length, n);
    for (const file of files) sqlite.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
    const at = '2026-01-01T00:00:00.000Z';
    const purge = '2026-02-01T00:00:00.000Z';
    const closure = 'clo_' + '1'.repeat(32);
    sqlite.exec(`INSERT INTO accounts VALUES ('demo','team','${at}'),('demo-2','personal','${at}');
    INSERT INTO worlds VALUES ('demo-world','demo','2026-01-01');
    INSERT INTO close_reports VALUES ('demo-world','2026-01-01','unmeasured','demo','2026-01-02');
    INSERT INTO ledger_lines (id,account_id,kind,amount_cents,at,vat_cents,stripe_payment_id) VALUES ('lot-a','demo','topup',1200,'${at}',0,'fake-a'),('lot-b','demo','topup',300,'${at}',0,NULL);
    INSERT INTO ledger_lines (id,account_id,kind,amount_cents,at,lot_line_id) VALUES ('return','demo','refund',-200,'${at}','lot-a');
    INSERT INTO community_closures (id,community_id,account_id,requested_by,requested_at,restore_until,purged_at,books_locked_until) VALUES ('${closure}','demo','demo','0x${'0'.repeat(40)}','${at}','2026-01-31T00:00:00.000Z','${purge}','2032-02-01T00:00:00.000Z');
    INSERT INTO closure_refunds VALUES ('${closure}','lot-a','fake-a',1000,'due','${purge}'),('${closure}','lot-b',NULL,300,'manual','${purge}');`);
    const before = inspect(sqlite);
    sqlite.prepare('VACUUM INTO ?').run(target);
    sqlite.close();
    log({ n, source: 'ready', tables: Object.keys(before).length });
    const archive = call('backup', [target, root]);
    assert.match(archive, /till-\d{8}T\d{12}Z\.sql\.enc$/);
    const raw = readFileSync(archive);
    assert(!raw.includes('demo-world'));
    const side = archive + '.sha256';
    assert.equal(readFileSync(side, 'utf8').trim(), hash(raw));
    rmSync(target);
    assert(!existsSync(target));
    log({ n, source: 'destroyed', bytes: raw.length });
    const reject = (label, error, provided = secret) => {
      const filesBefore = readdirSync(root);
      call('restore', [archive, target], error, provided);
      assert.deepEqual(readdirSync(root), filesBefore);
      assert(!existsSync(target));
      log({ n, label, targetAbsent: true });
    };
    writeFileSync(archive, raw.subarray(0, -1));
    reject('truncated', 'checksum mismatch');
    writeFileSync(side, hash(raw.subarray(0, -1)) + '\n');
    reject('truncated with new checksum', 'authentication failed');
    writeFileSync(archive, raw);
    writeFileSync(side, hash(raw) + '\n');
    reject('wrong key', 'authentication failed', key());
    writeFileSync(side, hash('changed') + '\n');
    reject('altered checksum', 'checksum mismatch');
    writeFileSync(side, hash(raw) + '\n');
    assert.equal(call('restore', [archive]), 'verified');
    assert(!existsSync(target));
    call('restore', [archive, target]);
    const start = performance.now();
    const restored = new DatabaseSync(target, { readOnly: true });
    const after = inspect(restored);
    restored.close();
    assert.deepEqual(after, before);
    log({
      n,
      comparisonMs: Number((performance.now() - start).toFixed(2)),
      tables: Object.keys(after).length,
      rows: Object.values(after).reduce((a, b) => a + b.count, 0),
      equal: true,
      after,
    });
    const previous = hash(readFileSync(target));
    call('restore', [archive, target], 'destination exists');
    assert.equal(hash(readFileSync(target)), previous);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
for (const n of new Set([32, migrationFiles().length])) run(n);

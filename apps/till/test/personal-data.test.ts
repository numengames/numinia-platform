import { expect, it } from 'vitest';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { a, at, b, fixture, transfer, type Local } from './personal-fixture';
import { migratedTill, seedTeam } from './sqlite-d1';

const cleared = [
  'wallet_profiles',
  'wallet_sign_ins',
  'wallet_strip_layouts',
  'community_follows',
  'ritual_rsvps',
];

function scan(sqlite: Local, extra: string[] = []) {
  const tables = sqlite
    .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all();
  const markers = extra.length
    ? extra
    : [
        a,
        'personal-a',
        'private-a',
        'contact-a@test.invalid',
        'cs_test_a',
        'pay-secret',
        'invoice-secret',
        'event-secret',
      ];
  const residues: string[] = [];
  for (const row of tables) {
    const name = String(row['name']);
    const values = sqlite.prepare(`SELECT * FROM "${name.replaceAll('"', '""')}"`).all();
    for (const record of values)
      for (const [key, value] of Object.entries(record)) {
        const text = (
          value instanceof Uint8Array ? new TextDecoder().decode(value) : String(value)
        ).toLowerCase();
        if (markers.some((marker) => text.includes(marker))) residues.push(`${name}.${key}`);
      }
  }
  if (residues.length) throw new Error(residues.join(', '));
  return tables.length;
}

it('separates deterministic accounts from their books across two closures and re-entry', async () => {
  const { db, sqlite } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db, CLOSURES: new FakeKv() });
  for (const wallet of [a, b]) {
    await desk.overview(wallet);
    const id = String(
      sqlite.prepare('SELECT account_id FROM account_wallets WHERE wallet=?').get(wallet)?.[
        'account_id'
      ],
    );
    expect(id).toMatch(/^acc_p_/);
    sqlite
      .prepare(
        `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,vat_cents,at,stripe_payment_id,stripe_invoice_id) VALUES (?,?,'topup',700,1,?,?,?)`,
      )
      .run(crypto.randomUUID(), id, at, crypto.randomUUID(), crypto.randomUUID());
    await desk.requestErasure(wallet);
    expect((await desk.finishErasure(wallet)).ok).toBe(true);
    expect(scan(sqlite, [id, wallet])).toBe(47);
    await desk.overview(wallet);
    expect(sqlite.prepare('SELECT id FROM ledger_lines WHERE account_id=?').all(id)).toEqual([]);
  }
  expect(
    sqlite
      .prepare(
        'SELECT count(distinct account_id) AS books,count(distinct stripe_payment_id) AS payments,count(distinct stripe_invoice_id) AS invoices,sum(amount_cents) AS total FROM ledger_lines',
      )
      .get(),
  ).toEqual({ books: 2, payments: 2, invoices: 2, total: 1400 });
});

it('refuses a residual identity in a protected line key, without breaking the ledger', async () => {
  const { desk, sqlite } = fixture();
  transfer(sqlite);
  sqlite
    .prepare(
      `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,vat_cents,at) VALUES (?,'personal-a','topup',200,1,?)`,
    )
    .run(`embedded-${a}`, at);
  await desk.requestErasure(a);
  await expect(desk.finishErasure(a)).rejects.toThrow('protected identifier');
  expect(sqlite.prepare('SELECT wallet FROM personal_erasure_requests').get()).toEqual({
    wallet: a,
  });
});

it('invalidates stale writes on teams where the departing member was not the founder', async () => {
  const { db, sqlite } = migratedTill();
  seedTeam(sqlite, 'group', 'test', b);
  sqlite.exec(
    `INSERT INTO team_members(account_id,wallet,role,added_by,added_at) VALUES ('group','${a}','member','${b}','${at}')`,
  );
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db, CLOSURES: new FakeKv() });
  const rev = () =>
    Number(sqlite.prepare('SELECT revision FROM team_profiles').get()?.['revision']);
  const initial = rev();
  await desk.requestErasure(a);
  expect((await desk.finishErasure(a)).ok).toBe(true);
  expect(rev()).toBe(initial + 1);
  expect(scan(sqlite)).toBe(47);
});

it('revokes all sessions for just the closing account, even after re-entry', async () => {
  const { desk, sqlite } = fixture();
  transfer(sqlite);
  expect(typeof desk.sessionEpoch).toBe('function');
  expect(await desk.sessionEpoch('invalid', true)).toBeNull();
  expect(await desk.sessionEpoch(a, false)).toBeNull();
  const epoch = await desk.sessionEpoch(a, true);
  expect(epoch).toMatch(/^[a-f0-9]{40}$/);
  expect(await desk.sessionEpoch(a, true)).toBe(epoch);
  const other = await desk.sessionEpoch(b, true);
  await desk.requestErasure(a);
  expect(await desk.finishErasure(a)).toEqual({ ok: true });
  expect(await desk.sessionEpoch(a, false)).toBeNull();
  expect(await desk.sessionEpoch(b, false)).toBe(other);
  expect(scan(sqlite)).toBe(47);
  expect(await desk.sessionEpoch(a, true)).not.toBe(epoch);
});

it('rejects a formerly valid agent token without revoking another account', async () => {
  const { desk, sqlite } = fixture();
  transfer(sqlite);
  for (const [agent, marker] of [
    ['test-a', 'c'],
    ['test-b', 'd'],
  ] as const) {
    sqlite
      .prepare(
        `UPDATE team_agents SET token_hash=?, token_prefix='test1234', token_created_at=? WHERE agent_id=?`,
      )
      .run(marker.repeat(64), at, agent);
    expect((await desk.agentByToken(marker.repeat(64))).ok).toBe(true);
  }
  await desk.requestErasure(a);
  await desk.finishErasure(a);
  expect((await desk.agentByToken('c'.repeat(64))).ok).toBe(false);
  expect((await desk.agentByToken('d'.repeat(64))).ok).toBe(true);
});

it('blocks active releases, open checkouts and unsettled orders before redaction', async () => {
  const { desk, sqlite } = fixture();
  transfer(sqlite);
  await desk.requestErasure(a);
  sqlite.exec(`UPDATE fleet_releases SET seq=1003 WHERE signer='${a}'`);
  await expect(desk.finishErasure(a)).rejects.toThrow('replace signed release');
  sqlite.exec(
    `UPDATE fleet_releases SET seq=1001 WHERE signer='${a}'; INSERT INTO checkouts VALUES ('cs_pending','personal-a','${a}','10','${at}','open')`,
  );
  await expect(desk.finishErasure(a)).rejects.toThrow('open checkout');
  sqlite.exec(
    `UPDATE checkouts SET state='expired' WHERE id='cs_pending'; INSERT INTO closure_refunds VALUES ('clo_${'a'.repeat(32)}','extra','pay-secret',1,'due','${at}')`,
  );
  await expect(desk.finishErasure(a)).rejects.toThrow('unsettled refund');
  sqlite.exec(`UPDATE closure_refunds SET state='sent' WHERE lot_line_id='extra'`);
  expect(await desk.finishErasure(a)).toEqual({ ok: true });
  expect(scan(sqlite)).toBe(47);
});

it('consumes the request without leaving identity in any table', async () => {
  const { desk, sqlite } = fixture();
  transfer(sqlite);
  await desk.requestErasure(a);
  const before = sqlite
    .prepare(
      'SELECT kind,sum(amount_cents),sum(vat_cents),count(*) FROM ledger_lines GROUP BY kind',
    )
    .all();
  expect(typeof desk.finishErasure).toBe('function');
  await desk.finishErasure(a);
  expect(scan(sqlite)).toBe(47);
  const after = await desk.personalData(a);
  if (!after.ok) throw new Error('export unavailable');
  expect(Object.keys(after.tables)).toHaveLength(39);
  for (const [name, rows] of Object.entries(after.tables)) expect(rows, name).toEqual([]);
  expect(
    sqlite
      .prepare(
        'SELECT kind,sum(amount_cents),sum(vat_cents),count(*) FROM ledger_lines GROUP BY kind',
      )
      .all(),
  ).toEqual(before);
  expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  expect(sqlite.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
  expect(sqlite.prepare('SELECT wallet FROM account_wallets').all()).toEqual([{ wallet: b }]);
  for (const name of ['team_agents', 'team_agent_roles', 'team_agent_worlds', 'team_agent_passes'])
    expect(sqlite.prepare(`SELECT agent_id FROM ${name}`).all()).toEqual([{ agent_id: 'test-b' }]);
  expect(() => sqlite.exec('UPDATE ledger_lines SET amount_cents=5')).toThrow('append-only');
  sqlite.exec(`CREATE TABLE forgotten(note TEXT); INSERT INTO forgotten VALUES ('memo ${a}')`);
  expect(() => scan(sqlite)).toThrow('forgotten.note');
});

it('refuses missing requests and a last owner; a late abort rolls everything back', async () => {
  const { desk, sqlite } = fixture();
  expect(await desk.finishErasure('invalid')).toEqual({ ok: false });
  expect(await desk.finishErasure(a)).toEqual({ ok: false });
  await desk.requestErasure(a);
  await expect(desk.finishErasure(a)).rejects.toThrow('owner');
  transfer(sqlite);
  sqlite.exec(
    `CREATE TRIGGER blocked BEFORE DELETE ON personal_erasure_requests BEGIN SELECT RAISE(ABORT,'late failure'); END`,
  );
  const snapshot = () =>
    sqlite
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")
      .all()
      .map((row) => sqlite.prepare(`SELECT * FROM "${String(row['name'])}"`).all());
  const before = snapshot();
  await expect(desk.finishErasure(a)).rejects.toThrow('late failure');
  expect(snapshot()).toEqual(before);
  sqlite.exec('DROP TRIGGER blocked');
  expect(await desk.finishErasure(a)).toEqual({ ok: true });
  expect(await desk.finishErasure(a)).toEqual({ ok: false });
});

it('exports historical personal rows and excludes the other user and checkout identifiers', async () => {
  const { desk } = fixture();
  expect(typeof desk.personalData).toBe('function');
  const result = await desk.personalData(a);
  if (!result.ok) throw new Error('export refused');
  expect(Object.keys(result.tables)).toHaveLength(39);
  // Tables only `complete` fills (personal-inventory.test.ts) are empty in this fixture.
  const unfilled = [
    'personal_erasure_requests',
    'account_blocks',
    'device_sessions',
    'wallet_session_epochs',
  ];
  for (const [table, rows] of Object.entries(result.tables))
    expect(rows, table).toHaveLength(unfilled.includes(table) ? 0 : 1);
  expect(JSON.stringify(result)).not.toMatch(
    /contact-|token_hash|signature|token_prefix|@test.invalid/,
  );
  expect(JSON.stringify(result)).toContain('private-a');
  expect(JSON.stringify(result)).not.toMatch(
    /private-b|test-b|personal-b|line-b|cs_test_|bbbbbbbb/,
  );
  expect((await desk.personalData('invalid')).ok).toBe(false);
});

it('rejects an incomplete export rather than silently dropping tables', async () => {
  const { db } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, {
    TILL_DB: { prepare: db.prepare.bind(db), batch: async () => [] } as unknown as D1Database,
  });
  await expect(desk.personalData(a)).rejects.toThrow('incomplete export');
});

it('rolls back the entire request if a deletion fails', async () => {
  const { desk, sqlite } = fixture();
  sqlite.exec(
    "CREATE TRIGGER broken BEFORE DELETE ON community_follows BEGIN SELECT RAISE(ABORT, 'blocked'); END",
  );
  await expect(desk.requestErasure(a)).rejects.toThrow();
  for (const table of cleared)
    expect(sqlite.prepare(`SELECT wallet FROM ${table}`).all()).toHaveLength(2);
  expect(sqlite.prepare('SELECT wallet FROM personal_erasure_requests').all()).toHaveLength(0);
});

it('records one pending request and clears only the confirmed wallet, never the books', async () => {
  const { desk, sqlite } = fixture();
  expect(typeof desk.requestErasure).toBe('function');
  expect((await desk.requestErasure({ wallet: b })).ok).toBe(false);
  for (const wallet of [a, a])
    expect(await desk.requestErasure(wallet)).toEqual({ ok: true, status: 'pending' });
  for (const table of cleared)
    expect(sqlite.prepare(`SELECT wallet FROM ${table}`).all()).toEqual([{ wallet: b }]);
  expect(sqlite.prepare('SELECT wallet FROM personal_erasure_requests').all()).toEqual([
    { wallet: a },
  ]);
  expect(sqlite.prepare('SELECT id FROM ledger_lines').all()).toHaveLength(2);
  const after = await desk.personalData(a);
  if (!after.ok) throw new Error('receipt unavailable');
  for (const [table, rows] of Object.entries(after.tables)) {
    const unfilled = ['account_blocks', 'device_sessions', 'wallet_session_epochs'];
    expect(rows, table).toHaveLength(cleared.includes(table) || unfilled.includes(table) ? 0 : 1);
  }
  const tables = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all();
  expect(tables).toHaveLength(47);
  sqlite
    .prepare('INSERT INTO erasure_outbox(wallet_hash,at) VALUES (?,?)')
    .run('ab'.repeat(32), at);
  const now = Math.floor(Date.now() / 1000);
  await desk.consumeLoginNonce('ab'.repeat(32), now + 60);
  await desk.openDeviceSession(b, 'Phone', now, now + 60);
  await desk.setAccountBlock(a, true, b, 'Suspended');
  await desk.sessionEpoch(b, true);
  for (const row of tables) {
    const name = String(row['name']);
    expect(sqlite.prepare(`SELECT 1 FROM "${name}" LIMIT 1`).get(), name).toBeDefined();
  }
});

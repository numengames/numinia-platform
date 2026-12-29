import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/restore';
import { a, b, complete, fixture, type Local } from './personal-fixture';
import { IMPERSONAL, PERSONAL, STORES } from './personal-inventory';
import { migratedTill } from './sqlite-d1';

type Rows = Record<string, unknown>[];

function columnsOf(sqlite: Local): Record<string, string[]> {
  const tables = sqlite
    .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all();
  return Object.fromEntries(
    tables.map(({ name }) => [
      String(name),
      sqlite
        .prepare('SELECT name FROM pragma_table_info(?)')
        .all(String(name))
        .map((column) => String(column['name'])),
    ]),
  );
}

/** What the schema has and the inventory does not, and the other way round. */
function unhandled(sqlite: Local): string[] {
  const declared = new Set([
    ...Object.entries(IMPERSONAL).flatMap(([table, names]) => names.map((n) => `${table}.${n}`)),
    ...Object.entries(PERSONAL).flatMap(([table, { exported, withheld }]) =>
      [...Object.keys(exported), ...Object.keys(withheld)].map((n) => `${table}.${n}`),
    ),
  ]);
  const real = new Set(
    Object.entries(columnsOf(sqlite)).flatMap(([table, names]) =>
      names.map((n) => `${table}.${n}`),
    ),
  );
  return [
    ...[...real].filter((name) => !declared.has(name)),
    ...[...declared].filter((name) => !real.has(name)).map((name) => `gone: ${name}`),
  ].sort();
}

const snapshot = (sqlite: Local): Record<string, Rows> =>
  Object.fromEntries(
    Object.keys(columnsOf(sqlite)).map((table) => [
      table,
      sqlite.prepare(`SELECT * FROM "${table}"`).all() as Rows,
    ]),
  );
const mentions = (row: Record<string, unknown>, markers: readonly string[]) => {
  const text = JSON.stringify(row).toLowerCase();
  return markers.some((marker) => text.includes(marker));
};

describe('the inventory of personal data', () => {
  it('names every table and every column, each once', () => {
    const { sqlite } = migratedTill();
    expect(unhandled(sqlite)).toEqual([]);
    for (const [table, { exported, withheld }] of Object.entries(PERSONAL)) {
      expect(IMPERSONAL, table).not.toHaveProperty(table);
      expect(
        Object.keys(exported).filter((name) => name in withheld),
        table,
      ).toEqual([]);
    }
  });

  it('fails on a new table or a new column nobody handles', () => {
    const { sqlite } = migratedTill();
    sqlite.exec(`CREATE TABLE diaries (wallet TEXT, entry TEXT);
      ALTER TABLE wallet_profiles ADD COLUMN phone TEXT`);
    expect(unhandled(sqlite)).toEqual(['diaries.entry', 'diaries.wallet', 'wallet_profiles.phone']);
  });

  it('names every store the Workers are bound to', () => {
    const bound = [
      '../wrangler.jsonc',
      '../../mcp/wrangler.jsonc',
      '../../../wrangler.jsonc',
    ].flatMap((path) => {
      const text = readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');
      const config = JSON.parse(
        text.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'),
      ) as Record<string, unknown>;
      const list = (value: unknown) => (value ?? []) as { binding?: string; name?: string }[];
      const kinds = {
        d1: list(config['d1_databases']),
        kv: list(config['kv_namespaces']),
        r2: list(config['r2_buckets']),
        durable: list((config['durable_objects'] as { bindings?: unknown })?.bindings),
      };
      return Object.entries(kinds).flatMap(([kind, entries]) =>
        entries.map((entry) => `${String(config['name'])} ${kind} ${entry.binding ?? entry.name}`),
      );
    });
    expect(bound.sort()).toEqual(Object.keys(STORES).sort());
  });
});

describe('a person with a row in every table', () => {
  it('gets all of them, every declared column, and nobody else’s', async () => {
    const till = fixture();
    await complete(till);
    await till.desk.requestErasure(b); // the other person's request is not A's either
    till.sqlite
      .exec(`INSERT INTO personal_erasure_requests(wallet,requested_at) VALUES ('${a}','2020-01-02T03:04:05.000Z');
      INSERT INTO erasure_outbox VALUES ('${await sha256Hex(a)}','2020-01-02T03:04:05.000Z'),
        ('${await sha256Hex(b)}','2021-01-02T03:04:05.000Z')`);
    const answer = await till.desk.personalData(a);
    if (!answer.ok) throw new Error('export refused');
    const shown = Object.entries(PERSONAL).filter(
      ([, table]) => Object.keys(table.exported).length > 0,
    );
    expect(
      Object.keys(PERSONAL).filter((name) => !shown.some(([other]) => other === name)),
    ).toEqual(['erasure_outbox']);
    expect(Object.keys(answer.tables).sort()).toEqual(shown.map(([name]) => name).sort());
    for (const [table, { exported }] of shown) {
      const rows = answer.tables[table] as Rows;
      expect(rows.length, table).toBeGreaterThan(0);
      for (const row of rows)
        expect(Object.keys(row), table).toEqual(expect.arrayContaining(Object.values(exported)));
    }
    const text = JSON.stringify(answer);
    for (const own of ['Phone a', 'robot-a', 'own-a@test.invalid', 'mcp:test.invalid', 'private-a'])
      expect(text).toContain(own);
    // Not the other person, not the reason somebody else wrote, not whom the person invited.
    expect(text).not.toMatch(
      /Phone b|robot-b|own-b|contact-|private-b|personal-b|line-b|block-|0xbbbb|0xcccc|2021-01/,
    );
  });

  it('leaves nothing after the erasure but what is declared kept, without the person', async () => {
    const till = fixture();
    await complete(till);
    const { desk, sqlite } = till;
    const hash = await sha256Hex(a);
    const identity = [
      a,
      hash,
      'personal-a',
      'cs_test_a',
      'pay-secret',
      'invoice-secret',
      'event-secret',
    ];
    const own = [...identity, 'private-a', 'block-a', 'robot-a', 'own-a@', 'contact-a@', 'phone a'];
    const before = snapshot(sqlite);
    await desk.requestErasure(a);
    expect(await desk.finishErasure(a)).toEqual({ ok: true });
    const after = snapshot(sqlite);

    const residues = Object.entries(after).flatMap(([table, rows]) =>
      rows.flatMap((row) =>
        Object.entries(row)
          .filter(([, value]) => mentions({ value }, own))
          .map(([column]) => `${table}.${column}`),
      ),
    );
    // The one exception, declared: the digest that keeps a block standing (security, not accounting).
    expect(residues).toEqual(['account_blocks.wallet_hash']);

    for (const [table, { erasure }] of Object.entries(PERSONAL)) {
      const was = before[table] as Rows;
      const is = after[table] as Rows;
      if (table === 'personal_erasure_requests' || table === 'erasure_outbox')
        expect(is, table).toEqual([]);
      else if (erasure === 'deleted') expect(is.length, table).toBeLessThan(was.length);
      // Superseded releases signed by the person go: a signature cannot be rewritten.
      else if (table !== 'fleet_releases') expect(is.length, table).toBe(was.length);
    }
    for (const table of Object.keys(IMPERSONAL)) expect(after[table], table).toEqual(before[table]);

    const again = await desk.personalData(a);
    if (!again.ok) throw new Error('export refused');
    for (const [table, rows] of Object.entries(again.tables))
      expect(rows, table).toHaveLength(table === 'account_blocks' ? 1 : 0);
  });

  it('changes no row of the other person', async () => {
    const till = fixture();
    await complete(till);
    const { desk, sqlite } = till;
    const mine = [a, await sha256Hex(a)];
    // 0035 moves a team's `revision` to refuse writes prepared before the erasure.
    const plain = (row: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(row).filter(([column]) => column !== 'revision'));
    const theirs = () =>
      Object.fromEntries(
        Object.entries(snapshot(sqlite)).map(([table, rows]) => [
          table,
          rows
            .filter(
              (row) => mentions(row, [b, 'personal-b', 'team-b', 'test-b']) && !mentions(row, mine),
            )
            .map(table === 'team_profiles' ? plain : (row) => row),
        ]),
      );
    const before = theirs();
    await desk.requestErasure(a);
    await desk.finishErasure(a);
    const after = theirs();
    for (const [table, rows] of Object.entries(before))
      for (const row of rows) expect(after[table], table).toContainEqual(row);
    // And nobody else can start or finish it: only a verified wallet names itself.
    for (const forged of [undefined, null, '', a.toUpperCase(), [b], { wallet: b }, `${a},${b}`]) {
      expect(await desk.personalData(forged)).toEqual({ ok: false });
      expect(await desk.requestErasure(forged)).toEqual({ ok: false });
      expect(await desk.finishErasure(forged)).toEqual({ ok: false });
    }
    expect(sqlite.prepare('SELECT * FROM personal_erasure_requests').all()).toEqual([]);
  });

  it('keeps a standing block and its reason, by digest alone', async () => {
    const { desk, sqlite } = fixture();
    sqlite.exec(`INSERT INTO team_members(account_id,wallet,role,added_by,added_at,owner)
      VALUES ('team-a','${b}','admin','${b}','2020-01-02T03:04:05.000Z',1)`);
    await desk.requestErasure(a);
    await desk.setAccountBlock(a, true, b, 'spam');
    const block = () => sqlite.prepare('SELECT * FROM account_blocks').all();
    const before = block();
    expect(await desk.finishErasure(a)).toEqual({ ok: true });
    expect(block()).toEqual(before);
    expect(before).toMatchObject([{ blocked: 1, reason: 'spam', wallet_hash: await sha256Hex(a) }]);
  });

  it('keeps a decision of an erased member of the house, without its author', async () => {
    const { desk, sqlite } = fixture();
    await desk.setAccountBlock(b, true, a, 'spam');
    const block = () =>
      sqlite.prepare('SELECT * FROM account_blocks').get() as Record<string, unknown>;
    const before = block();
    sqlite.exec(`INSERT INTO team_members(account_id,wallet,role,added_by,added_at,owner)
      VALUES ('team-a','${b}','admin','${b}','2020-01-02T03:04:05.000Z',1)`);
    await desk.requestErasure(a);
    expect(await desk.finishErasure(a)).toEqual({ ok: true });
    expect(block()).toMatchObject({ blocked: 1, reason: 'spam', wallet_hash: await sha256Hex(b) });
    expect(block()['actor_hash']).not.toBe(before['actor_hash']);
    // The offline recovery refuses two different decisions with one revision.
    expect(block()['revision']).toBe(Number(before['revision']) + 1);
  });
});

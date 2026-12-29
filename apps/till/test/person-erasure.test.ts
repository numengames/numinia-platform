/**
 * Erasing a `per_` person, who signs with a linked wallet, and replaying an
 * erasure of either shape of number over a restored copy.
 */

import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { a, at, b, complete, fixture, type Local } from './personal-fixture';

const per = `per_${'9'.repeat(32)}`;
/** What only the erased person's rows say, besides their number and wallet. */
const own = ['personal-a', 'private-a', 'contact-a@test.invalid', 'cs_test_a', 'pay-secret'];

const tables = (sqlite: Local) =>
  sqlite
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map((row) => String(row['name']));

/** The tables and columns that still say any of the markers. */
function traces(sqlite: Local, markers: readonly string[]): string[] {
  return tables(sqlite).flatMap((name) =>
    sqlite
      .prepare(`SELECT * FROM "${name}"`)
      .all()
      .flatMap((row) =>
        Object.entries(row)
          .filter(([, value]) =>
            markers.some((marker) => String(value).toLowerCase().includes(marker)),
          )
          .map(([column]) => `${name}.${column}`),
      ),
  );
}

/**
 * Gives the person whose number is the address `a` a `per_` number instead,
 * in every table; the address stays their linked wallet and release signer.
 */
async function renumber(sqlite: Local) {
  const triggers = sqlite
    .prepare("SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' ORDER BY rowid")
    .all();
  const [from, to] = await Promise.all([sha256Hex(a), sha256Hex(per)]);
  sqlite.exec('PRAGMA foreign_keys = OFF');
  for (const row of triggers) sqlite.exec(`DROP TRIGGER "${String(row['name'])}"`);
  for (const name of tables(sqlite))
    for (const column of sqlite.prepare(`PRAGMA table_info("${name}")`).all()) {
      if (column['type'] !== 'TEXT') continue;
      const c = `"${String(column['name'])}"`;
      if (`${name}.${String(column['name'])}`.startsWith('fleet_releases.sig')) continue;
      if (`${name}.${String(column['name'])}` === 'person_keys.key_id') continue;
      sqlite.exec(`UPDATE "${name}" SET ${c} =
        replace(replace(replace(${c}, '${a}', '${per}'), '${a.toUpperCase()}', '${per}'), '${from}', '${to}')
        WHERE instr(lower(${c}), '${a}') > 0 OR ${c} = '${from}'`);
    }
  for (const row of triggers) sqlite.exec(String(row['sql']));
  sqlite.exec('PRAGMA foreign_keys = ON');
  expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
}

/** Two people with rows in every table; the first one has the number asked for. */
async function people(number: string) {
  const local = fixture();
  await complete(local);
  if (number === per) await renumber(local.sqlite);
  return local;
}

/** The desk over a copy restored from before the erasure the log remembers. */
async function restored(db: Parameters<typeof deskOver>[0], number: string) {
  const through = new Date(Date.now() + 1000).toISOString();
  const closures = new FakeKv();
  const walletHash = await sha256Hex(number);
  await closures.put(`closure:erasure:${walletHash}:${through}`, '1', {
    metadata: { kind: 'erasure', walletHash, at: through },
  });
  return deskOver(db, closures);
}

const deskOver = (db: ReturnType<typeof fixture>['db'], closures: FakeKv) =>
  new AccountDesk({} as ExecutionContext, { TILL_DB: db, CLOSURES: closures });

const numbers = (sqlite: Local) =>
  sqlite
    .prepare('SELECT number FROM persons ORDER BY number')
    .all()
    .map((row) => row['number']);

describe('erasing a per_ person', () => {
  it('waits while their linked wallet signs the live release, then leaves no trace', async () => {
    const { sqlite, desk } = await people(per);
    expect(traces(sqlite, [per])).not.toEqual([]);
    sqlite.exec(`UPDATE fleet_releases SET seq = 1003 WHERE signer = '${a}'`);
    await desk.requestErasure(per);
    const waiting = await desk.personalData(per);
    expect(waiting.ok && waiting.tables['personal_erasure_requests']).toMatchObject([
      { waits_signed_release: 1 },
    ]);
    expect(waiting.ok && waiting.tables['fleet_releases']).toMatchObject([
      { published: 1, signed: 1 },
    ]);
    await expect(desk.finishErasure(per)).rejects.toThrow('replace signed release first');

    sqlite.exec(`UPDATE fleet_releases SET seq = 1001 WHERE signer = '${a}'`);
    expect(await desk.finishErasure(per)).toEqual({ ok: true });
    expect(traces(sqlite, [per, a, ...own])).toEqual([]);
    expect(numbers(sqlite)).toEqual([b]);
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});

describe.each([
  ['0x', a],
  ['per_', per],
])('replaying the erasure of a %s number over a restored copy', (_shape, number) => {
  it('takes it out again, and nothing on a repeat', async () => {
    const { db, sqlite } = await people(number);
    const desk = await restored(db, number);
    expect(await desk.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 1 });
    expect(traces(sqlite, [number, a, ...own])).toEqual([]);
    expect(numbers(sqlite)).toEqual([b]);
    expect(await desk.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 0 });
  });

  it('keeps a key made after the cutoff, and the person with it', async () => {
    const { db, sqlite } = await people(number);
    sqlite.exec(`INSERT INTO person_keys VALUES ('${'2'.repeat(32)}', '${number}', 'passkey',
      'ES256', 'new', NULL, '2999-01-01T00:00:00.000Z', NULL)`);
    const desk = await restored(db, number);
    expect(await desk.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 1 });
    expect(numbers(sqlite)).toContain(number);
    expect(sqlite.prepare('SELECT key_id FROM person_keys WHERE person = ?').all(number)).toEqual([
      { key_id: 'new' },
    ]);
  });

  it('keeps a person who came back after the cutoff', async () => {
    const { db, sqlite } = await people(number);
    sqlite.exec(`UPDATE persons SET created_at = '2999-01-01T00:00:00.000Z'
      WHERE number = '${number}'`);
    const desk = await restored(db, number);
    expect(await desk.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 1 });
    expect(numbers(sqlite)).toContain(number);
  });
});

it('finds a per_ number that only free text still says', async () => {
  const { db, sqlite } = await people(a);
  sqlite.exec(`INSERT INTO team_log (account_id, at, actor, as_house, act, subject, detail)
    VALUES ('team-b', '${at}', '${b}', 0, 'member-added', NULL, '{"a":"per_","who":"${per}"}')`);
  const desk = await restored(db, per);
  expect(await desk.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 1 });
  expect(traces(sqlite, [per])).toEqual([]);
});

it('refuses a replay when the linked wallet signed after the cutoff', async () => {
  const { db, sqlite } = await people(per);
  sqlite.exec(`INSERT INTO fleet_releases VALUES ('numinia-engine', 1003, '', '', 32503680000,
    '0x${'c'.repeat(130)}', '${a}', '${b}', '${at}')`);
  const desk = await restored(db, per);
  expect(await desk.reapplyClosures(b, true)).toMatchObject({
    ok: false,
  });
  expect(numbers(sqlite)).toContain(per);
});

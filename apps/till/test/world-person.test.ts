/**
 * A world that belongs to a person (migration 0043): the register and the
 * doors are the ones an organization has. Invented wallets only.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { personalAccountId } from '../src/db/accounts';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { MIGRATIONS, migratedTill, migrationFiles } from './sqlite-d1';

const ORACLE = `0x${'ab'.repeat(20)}`;
const OWNER = `0x${'cd'.repeat(20)}`;
const OTHER = `0x${'ef'.repeat(20)}`;
const HOUSE = 'acc_t_2e2dd18c880ba974da1512dc7cde2431';
const AT = '2026-12-01T00:00:00.000Z';

const files = migrationFiles();
const apply = (sqlite: DatabaseSync, name: string): void =>
  sqlite.exec(readFileSync(join(MIGRATIONS, name), 'utf8'));

const TABLES = ['world_placements', 'world_placement_log', 'world_privacy_log'] as const;
const dump = (sqlite: DatabaseSync) =>
  TABLES.map((table) => sqlite.prepare(`SELECT * FROM ${table} ORDER BY world_id`).all());

async function scene() {
  const { db, sqlite } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db, CLOSURES: new FakeKv() });
  await desk.overview(OWNER);
  await desk.overview(OTHER);
  const team = await desk.createTeam(ORACLE, 'Invented Guild');
  if (!team.ok) throw new Error('no team');
  return { desk, sqlite, team: team.account.id, own: await personalAccountId(OWNER) };
}

describe('migration 0043 on a database that already has worlds', () => {
  const before = (): DatabaseSync => {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON');
    for (const name of files.filter((file) => file < '0043')) apply(sqlite, name);
    for (const id of ['acc_one', 'acc_two']) {
      sqlite.exec(`INSERT INTO accounts(id,kind,created_at) VALUES ('${id}','team','${AT}')`);
      sqlite.exec(
        `INSERT INTO team_profiles(account_id,name,created_by,created_at) VALUES ('${id}','${id}','${ORACLE}','${AT}')`,
      );
    }
    sqlite.exec(
      `INSERT INTO world_placements(world_id,account_id,placed_by,placed_at,private) VALUES
        ('alpha','acc_one','${ORACLE}','${AT}',1),('beta','acc_two','${ORACLE}','${AT}',0);
       INSERT INTO world_placement_log(seq,world_id,account_id,from_account_id,placed_by,placed_at) VALUES
        (3,'alpha','acc_one',NULL,'${ORACLE}','${AT}'),(9,'beta','acc_two','acc_one','${ORACLE}','${AT}');
       INSERT INTO world_privacy_log(seq,world_id,private,changed_by,as_house,changed_at) VALUES
        (5,'alpha',1,'${ORACLE}',1,'${AT}')`,
    );
    return sqlite;
  };

  it('keeps every row, the append-only triggers and the foreign keys', () => {
    const sqlite = before();
    const rows = dump(sqlite);
    sqlite.exec('BEGIN');
    apply(sqlite, '0043_world_person_owner.sql');
    sqlite.exec('COMMIT');
    expect(dump(sqlite)).toEqual(rows);
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    for (const table of ['world_placement_log', 'world_privacy_log']) {
      expect(() => sqlite.exec(`DELETE FROM ${table}`)).toThrow();
      expect(() => sqlite.exec(`UPDATE ${table} SET world_id='x'`)).toThrow();
    }
    expect(() =>
      sqlite.exec(`UPDATE world_placements SET account_id='acc_nobody' WHERE world_id='beta'`),
    ).toThrow();
  });

  it('still answers the previous Worker’s reads and writes', () => {
    const sqlite = before();
    apply(sqlite, '0043_world_person_owner.sql');
    // The previous Worker's upsert and join, word for word.
    sqlite.exec(
      `INSERT INTO world_placements (world_id, account_id, placed_by, placed_at)
       VALUES ('beta','acc_one','${ORACLE}','${AT}')
       ON CONFLICT (world_id) DO UPDATE SET account_id = excluded.account_id`,
    );
    expect(
      sqlite
        .prepare(
          `SELECT p.world_id FROM world_placements AS p
             JOIN team_profiles AS t ON t.account_id = p.account_id ORDER BY 1`,
        )
        .all(),
    ).toEqual([{ world_id: 'alpha' }, { world_id: 'beta' }]);
  });
});

describe('a person who owns a world', () => {
  it('is given it private, sees and switches it, and nobody else does', async () => {
    const { desk, team, own } = await scene();
    await desk.placeWorld(ORACLE, true, ['gamma'], team, false);
    expect(await desk.placeWorld(ORACLE, true, ['gamma'], OWNER)).toEqual({ ok: true, placed: 1 });
    expect(await desk.homeOf('gamma', OWNER, false)).toMatchObject({
      home: { accountId: own, accountName: '', private: true, person: true },
      manage: true,
    });
    for (const who of [OTHER, ORACLE, null]) {
      expect(await desk.homeOf('gamma', who, false)).toMatchObject({ manage: false });
    }
    expect(await desk.worldsOf(OWNER, false, own)).toMatchObject({
      worlds: [{ worldId: 'gamma' }],
    });
    expect((await desk.worldsOf(OTHER, false, own)).ok).toBe(false);
    expect((await desk.setWorldPrivacy(OTHER, false, 'gamma', false)).ok).toBe(false);
    expect((await desk.setWorldPrivacy(OWNER, false, 'gamma', false)).ok).toBe(true);
    expect((await desk.setWorldPrivacy(OWNER, false, 'gamma', true)).ok).toBe(true);
    // Back to the organization: still private.
    await desk.placeWorld(ORACLE, true, ['gamma'], team, false);
    expect(await desk.homeOf('gamma', OWNER, false)).toMatchObject({
      home: { accountId: team, private: true },
      manage: false,
    });
  });

  it('is shown by their public name, and pays nothing', async () => {
    const { desk, sqlite, own } = await scene();
    sqlite
      .prepare('INSERT INTO wallet_profiles(wallet,name,avatar,updated_at) VALUES (?,?,NULL,?)')
      .run(OWNER, 'Invented Name', AT);
    await desk.placeWorld(ORACLE, true, ['gamma'], OWNER);
    expect(await desk.homeOf('gamma', null, false)).toMatchObject({
      home: { accountName: 'Invented Name' },
    });
    const statement = await desk.statement(OWNER, own, '30d', false);
    expect(statement).toMatchObject({ ok: true, hasCosts: false });
  });

  it('takes only a person the site has seen, and only from the house', async () => {
    const { desk } = await scene();
    expect((await desk.placeWorld(ORACLE, true, ['gamma'], `0x${'12'.repeat(20)}`)).ok).toBe(false);
    expect((await desk.placeWorld(OWNER, false, ['gamma'], OWNER)).ok).toBe(false);
  });

  it('leaves it to Numen Games, private, when their account is erased', async () => {
    const { desk, sqlite, own } = await scene();
    await desk.placeWorld(ORACLE, true, ['gamma'], OWNER);
    await desk.setWorldPrivacy(OWNER, false, 'gamma', false);
    await desk.requestErasure(OWNER);
    expect((await desk.finishErasure(OWNER)).ok).toBe(true);
    expect(await desk.homeOf('gamma', OWNER, false)).toMatchObject({
      home: { accountId: HOUSE, accountName: 'Numen Games', private: true },
      manage: false,
    });
    const left = JSON.stringify(dump(sqlite));
    expect(left).not.toContain(OWNER);
    expect(left).not.toContain(own);
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('is handed over too when the erasure is replayed after a restore', async () => {
    const { desk, sqlite, own } = await scene();
    await desk.placeWorld(ORACLE, true, ['gamma'], OWNER);
    sqlite
      .prepare('INSERT INTO personal_erasure_requests(wallet,requested_at) VALUES (?,?)')
      .run(OWNER, AT);
    sqlite
      .prepare(
        `UPDATE personal_erasure_requests SET alias=?, book_id=?, replay_through=? WHERE wallet=?`,
      )
      .run(`0x${'99'.repeat(20)}`, 'closed_book', '2030-01-01T00:00:00.000Z', OWNER);
    expect(await desk.homeOf('gamma', null, false)).toMatchObject({
      home: { accountId: HOUSE, private: true },
    });
    expect(JSON.stringify(dump(sqlite))).not.toContain(own);
  });
});

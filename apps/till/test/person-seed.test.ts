/**
 * Migration 0044 on a database that already has people: who is seeded, and that
 * the erasure replayed over a restored copy takes the person and their keys.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { MIGRATIONS, migrationFiles, seedTeam, sqliteD1 } from './sqlite-d1';

const wallet = (digit: string) => `0x${digit.repeat(40)}`;
const early = '2020-01-02T03:04:05.000Z';
const late = '2020-02-02T03:04:05.000Z';
const seconds = Date.parse(early) / 1000;

function at0043() {
  const shim = sqliteD1();
  const apply = (name: string) => shim.sqlite.exec(readFileSync(join(MIGRATIONS, name), 'utf8'));
  for (const name of migrationFiles().filter((file) => file < '0044')) apply(name);
  return {
    ...shim,
    migrate: () => apply('0044_persons.sql'),
    /** Every migration from 0044 on: the schema the code runs on. */
    migrateAll: () =>
      migrationFiles()
        .filter((file) => file >= '0044')
        .forEach(apply),
  };
}

/** One row per source of the design, each held by its own address. */
const SOURCES: Readonly<Record<string, (who: string) => string>> = {
  account: (who) => `INSERT INTO accounts VALUES ('p-${who}', 'personal', '${early}');
    INSERT INTO account_wallets VALUES ('${who}', 'p-${who}')`,
  signIn: (who) => `INSERT INTO wallet_sign_ins VALUES ('${who}', '${early}', '${late}')`,
  membership: (who) => `INSERT INTO team_members (account_id, wallet, role, added_by, added_at)
    VALUES ('team', '${who}', 'member', '${wallet('0')}', '${early}')`,
  profile: (who) => `INSERT INTO wallet_profiles VALUES ('${who}', 'name', NULL, '${early}')`,
  settings: (who) => `INSERT INTO wallet_strip_layouts VALUES ('${who}', '[]', '${early}')`,
  follow: (who) => `INSERT INTO community_follows VALUES ('harbour', '${who}', '${early}')`,
  attendance: (who) => `INSERT INTO ritual_rsvps VALUES ('tide', '${who}', '${early}')`,
  request: (who) => `INSERT INTO community_requests (id, community_id, wallet, kind, created_at)
    VALUES ('req_${'1'.repeat(32)}', 'harbour', '${who}', 'join', '${early}')`,
  agent: (who) => `INSERT INTO team_agents (account_id, agent_id, name, auth_kind,
      responsible_wallet, created_by, created_at, updated_at)
    VALUES ('team', 'ia', 'bot', 'token', '${who}', '${wallet('0')}', '${early}', '${early}')`,
  device: (who) => `INSERT INTO device_sessions VALUES ('${'1'.repeat(32)}', '${'2'.repeat(64)}',
    '${who}', 'Phone', ${seconds}, ${seconds + 60}, 0)`,
  epoch: (who) => `INSERT INTO wallet_session_epochs (wallet, epoch, issued_at)
    VALUES ('${who}', '${'3'.repeat(40)}', '${early}')`,
};

describe('migration 0044 on a database that already has people', () => {
  it('seeds each source once, with its wallet as key, and no mere author', () => {
    const { sqlite, migrate } = at0043();
    seedTeam(sqlite, 'team', 'Team', wallet('f'));
    const people = Object.values(SOURCES).map((insert, index) => {
      const who = wallet((index + 1).toString(16));
      sqlite.exec(insert(who));
      return who;
    });
    // A second, later source of one person; an undated session; not an address.
    sqlite.exec(`INSERT INTO wallet_profiles VALUES ('${wallet('1')}', 'again', NULL, '${late}');
      INSERT INTO wallet_session_epochs (wallet, epoch) VALUES ('${wallet('e')}', '${'4'.repeat(40)}'),
        ('not-an-address', '${'5'.repeat(40)}')`);
    migrate();

    const persons = sqlite.prepare('SELECT * FROM persons ORDER BY number').all();
    // `wallet('0')` only added a member and created an agent: an author, not seeded.
    expect(persons.map((row) => row['number'])).toEqual(
      [...people, wallet('e'), wallet('f')].sort(),
    );
    const dated = Object.fromEntries(persons.map((row) => [row['number'], row['created_at']]));
    expect(dated[wallet('1')]).toBe(early);
    expect(dated[wallet('e')]).toBe('1970-01-01T00:00:00.000Z');
    expect(
      sqlite
        .prepare('SELECT person, method, alg, key_id, created_at FROM person_keys ORDER BY person')
        .all(),
    ).toEqual(
      persons.map((row) => ({
        person: row['number'],
        method: 'wallet',
        alg: 'secp256k1',
        key_id: row['number'],
        created_at: row['created_at'],
      })),
    );
    expect(sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'keep_seen'").all()).toEqual(
      [],
    );
  });

  it('gives a live key to one person only', () => {
    const { sqlite, migrate } = at0043();
    migrate();
    const [first, second] = [`per_${'a'.repeat(32)}`, `per_${'b'.repeat(32)}`];
    const key = (id: string, person: string) =>
      sqlite.exec(`INSERT INTO person_keys
        VALUES ('${id.repeat(32)}', '${person}', 'passkey', 'ES256', 'one', NULL, '${early}', NULL)`);
    sqlite.exec(`INSERT INTO persons VALUES ('${first}', '${early}'), ('${second}', '${early}')`);
    key('1', first);
    expect(() => key('2', second)).toThrow('UNIQUE');
    sqlite.exec(`UPDATE person_keys SET revoked_at = '${late}'`);
    key('2', second);
  });
});

describe('the erasure replayed over a restored copy', () => {
  const who = wallet('a');
  const person = `INSERT INTO persons VALUES ('${who}', '${early}');
    INSERT INTO person_keys VALUES ('${'1'.repeat(32)}', '${who}', 'wallet', 'secp256k1', '${who}', NULL, '${early}', NULL);`;

  async function replay(rows: string) {
    const { db, sqlite, migrateAll } = at0043();
    migrateAll();
    sqlite.exec(rows);
    const closures = new FakeKv();
    const walletHash = await sha256Hex(who);
    await closures.put(`closure:erasure:${walletHash}:${late}`, '1', {
      metadata: { kind: 'erasure', walletHash, at: late },
    });
    const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db, CLOSURES: closures });
    const answer = await desk.reapplyClosures(wallet('b'), true);
    expect(answer).toMatchObject({ ok: true });
    return {
      persons: sqlite.prepare('SELECT number FROM persons').all(),
      keys: sqlite.prepare('SELECT key_id FROM person_keys').all(),
    };
  }

  it.each([
    ['with no book', `INSERT INTO wallet_profiles VALUES ('${who}', 'name', NULL, '${early}')`],
    [
      'with a book',
      `INSERT INTO accounts VALUES ('own', 'personal', '${early}');
       INSERT INTO account_wallets VALUES ('${who}', 'own')`,
    ],
    ['that is only a person', ''],
  ])('takes the person and their keys, of one %s', async (_what, rows) => {
    expect(await replay(person + rows)).toEqual({ persons: [], keys: [] });
  });

  it('keeps a key made after the cutoff, and the person with it', async () => {
    const after = '2020-03-02T03:04:05.000Z';
    const rows = `${person} INSERT INTO person_keys
      VALUES ('${'2'.repeat(32)}', '${who}', 'passkey', 'ES256', 'new', NULL, '${after}', NULL)`;
    expect(await replay(rows)).toEqual({ persons: [{ number: who }], keys: [{ key_id: 'new' }] });
  });
});

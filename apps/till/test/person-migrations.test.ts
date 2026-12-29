/**
 * Proof that the migrations after 0043 lose nothing: a database full of
 * invented rows, one migration at a time as an installation applies them, and
 * after each one every row, index and trigger that was there is still there.
 * A later migration joins the proof by existing.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS, migrationFiles, sqliteD1 } from './sqlite-d1';

/**
 * The only objects a migration may rewrite, by file and name. Adding one here
 * is a decision: say in the migration what changes and why.
 */
const REWRITTEN: Readonly<Record<string, readonly string[]>> = {
  // The release a person signed is found through their wallet keys too.
  '0048_person_erasure.sql': ['trigger finish_erasure'],
};

const at = '2020-01-02T03:04:05.000Z';
const next = '2020-01-03T03:04:05.000Z';
const day = '2020-01-02';

/** One person's rows, at the schema of 0043. */
function person(k: 'a' | 'b', n: number): string {
  const w = `0x${k.repeat(40)}`;
  const id = k.repeat(32);
  const hash = k.repeat(64);
  const role = `role_${k.repeat(16)}`;
  const everyone = `role_${(k === 'a' ? 'c' : 'd').repeat(16)}`;
  return `
    INSERT INTO wallet_profiles VALUES ('${w}', 'n${k}', NULL, '${at}');
    INSERT INTO wallet_sign_ins VALUES ('${w}', '${at}', '${next}');
    INSERT INTO wallet_strip_layouts VALUES ('${w}', '[]', '${at}');
    INSERT INTO community_follows VALUES ('c${k}', '${w}', '${at}');
    INSERT INTO ritual_rsvps VALUES ('r${k}', '${w}', '${at}');
    INSERT INTO accounts VALUES ('p${k}', 'personal', '${at}'), ('t${k}', 'team', '${at}');
    INSERT INTO account_wallets VALUES ('${w}', 'p${k}');
    INSERT INTO checkouts VALUES ('cs_${k}', 'p${k}', '${w}', '10', '${at}', 'paid');
    INSERT INTO ledger_lines (id, account_id, kind, amount_cents, vat_cents, at)
      VALUES ('l${k}', 'p${k}', 'topup', 1000, 0, '${at}');
    INSERT INTO community_requests (id, community_id, wallet, kind, note, created_at)
      VALUES ('req_${id}', 'c${k}', '${w}', 'join', 'x', '${at}');
    INSERT INTO team_profiles (account_id, name, created_by, created_at)
      VALUES ('t${k}', 'T${k}', '${w}', '${at}');
    INSERT INTO team_roles VALUES ('t${k}', '${role}', 'R', NULL, 1, 0, '[]'),
      ('t${k}', '${everyone}', '@everyone', NULL, 0, 0, '[]');
    INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner)
      VALUES ('t${k}', '${w}', 'admin', '${w}', '${at}', 1);
    INSERT INTO team_member_roles VALUES ('t${k}', '${w}', '${role}');
    INSERT INTO team_log (account_id, at, actor, as_house, act)
      VALUES ('t${k}', '${at}', '${w}', 0, 'organization-created');
    INSERT INTO team_agents (account_id, agent_id, name, auth_kind, responsible_wallet,
        created_by, created_at, updated_at)
      VALUES ('t${k}', 'ia${k}', 'bot', 'token', '${w}', '${w}', '${at}', '${at}');
    INSERT INTO team_agent_roles VALUES ('t${k}', 'ia${k}', '${role}');
    INSERT INTO team_agent_passes VALUES ('t${k}', 'ia${k}', 'w${k}', 1);
    INSERT INTO community_invitations (id, community_id, community_name, token_hash, email,
        created_by, created_at, expires_at)
      VALUES ('inv_${id}', 'c${k}', 'c', '${hash}', '${k}@test.invalid', '${w}', '${at}', '${next}');
    INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
        places, links, published, edited_by, edited_at)
      VALUES ('c${k}', 'c', 'c', 'c', 'c', 'c', '[{}]', '[]', 1, '${w}', '${at}');
    INSERT INTO community_logos VALUES ('c${k}', '${id}', 'image/png', 3, 'AAAA', '${w}', '${at}');
    INSERT INTO community_terms VALUES ('t${k}', 1, 'v1', '["x"]', '${w}', '${at}');
    INSERT INTO community_closures (id, community_id, requested_by, requested_at, restore_until)
      VALUES ('clo_${id}', 'c${k}', '${w}', '${at}', '${next}');
    INSERT INTO closure_refunds VALUES ('clo_${id}', 'l${k}', NULL, 100, 'manual', '${at}');
    INSERT INTO rituals (id, community_id, title, starts, ends, all_day, mode, where_text,
        created_by, created_at)
      VALUES ('rit_${k.repeat(16)}', 'c${k}', 't', '${day}', '${day}', 1, 'online', 'x', '${w}', '${at}');
    INSERT INTO worlds VALUES ('w${k}', 'p${k}', '${day}');
    INSERT INTO keep_marks VALUES ('w${k}', 'p${k}', '2020-02-02', '${day}');
    INSERT INTO close_reports VALUES ('w${k}', '${day}', 'unmeasured', 'p${k}', '${day}');
    INSERT INTO at_zero_periods VALUES ('p${k}', '${day}', '${at}', NULL, NULL);
    INSERT INTO world_names VALUES ('w${k}', 'n', '${w}', '${at}');
    INSERT INTO world_placements (world_id, account_id, placed_by, placed_at)
      VALUES ('w${k}', 't${k}', '${w}', '${at}');
    INSERT INTO team_agent_worlds VALUES ('t${k}', 'ia${k}', 'w${k}');
    INSERT INTO world_placement_log (world_id, account_id, placed_by, placed_at)
      VALUES ('w${k}', 't${k}', '${w}', '${at}');
    INSERT INTO world_privacy_log (world_id, private, changed_by, as_house, changed_at)
      VALUES ('w${k}', 1, '${w}', 0, '${at}');
    INSERT INTO organization_settings (account_id, updated_at) VALUES ('t${k}', '${at}');
    INSERT INTO organization_repositories VALUES ('t${k}', 'repo-${k}', 'ready', NULL, '${at}');
    INSERT INTO organization_ai_brain (account_id, model, trial_cap_cents, created_at)
      VALUES ('t${k}', 'm', 1, '${at}');
    INSERT INTO fleet_releases VALUES ('numinia-engine', ${n}, '', '', 0, '0x${k.repeat(130)}',
      '${w}', '${w}', '${at}');
    INSERT INTO personal_erasure_requests (wallet, requested_at) VALUES ('${w}', '${at}');
    INSERT INTO erasure_outbox VALUES ('${hash}', '${at}');
    INSERT INTO account_blocks (wallet_hash, blocked, actor_hash, reason, changed_at)
      VALUES ('${hash}', 1, '${'0'.repeat(64)}', 'r', 1);
    INSERT INTO login_nonces VALUES ('${hash}', 1);
    INSERT INTO device_sessions VALUES ('${id}', '${hash}', '${w}', 'Phone', 1, 2, 0);
    INSERT INTO wallet_session_epochs VALUES ('${w}', '${k.repeat(40)}', '${at}');
  `;
}

/** The tables that hold one row for the whole installation. */
const SINGLE = `
  INSERT OR REPLACE INTO access_recovery VALUES (1, 0, 0, NULL);
  INSERT OR REPLACE INTO stripe_cursor VALUES (1, 7);
`;

/** Rows for the tables a migration after 0043 makes, so that the ones after it must keep them. */
const BORN: Readonly<Record<string, string>> = {
  '0049_community_fields.sql': `
    INSERT INTO community_fields VALUES ('ca', 'n', NULL, '0x${'a'.repeat(40)}', '${at}'),
      ('cb', NULL, 's', 'per_${'b'.repeat(32)}', '${at}');`,
};

type Rows = Record<string, unknown>;
const all = (sqlite: DatabaseSync, sql: string): Rows[] => sqlite.prepare(sql).all() as Rows[];

const tablesOf = (sqlite: DatabaseSync): string[] =>
  all(sqlite, "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").map((row) =>
    String(row['name']),
  );

/** Comments and layout are not a change. */
const plain = (sql: unknown): string =>
  String(sql)
    .replace(/--[^\n]*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function snapshot(sqlite: DatabaseSync) {
  const tables = tablesOf(sqlite).map((name) => ({
    name,
    columns: all(sqlite, `PRAGMA table_info("${name}")`).map((row) => `"${String(row['name'])}"`),
  }));
  const objects = new Map(
    all(
      sqlite,
      `SELECT type, name, tbl_name, sql FROM sqlite_schema
        WHERE type IN ('index', 'trigger', 'view')`,
    ).map((row) => [
      `${String(row['type'])} ${String(row['name'])}`,
      // An automatic index has no SQL: its table and name are what it is.
      `${String(row['tbl_name'])}: ${plain(row['sql'])}`,
    ]),
  );
  return { tables, objects };
}

/** Every row of `tables`, on the columns they had, in an order of its own. */
function rowsOf(sqlite: DatabaseSync, tables: ReturnType<typeof snapshot>['tables']) {
  const present = new Set(tablesOf(sqlite));
  return Object.fromEntries(
    tables.map(({ name, columns }) => [
      name,
      present.has(name)
        ? all(sqlite, `SELECT ${columns.join()} FROM "${name}"`)
            .map((row) => JSON.stringify(row))
            .sort()
        : 'the table is gone',
    ]),
  );
}

function run(sqlite: DatabaseSync, file: string): void {
  sqlite.exec('BEGIN IMMEDIATE');
  sqlite.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  sqlite.exec('COMMIT');
}

/** A database at 0043, with rows in every table. */
function filled(): DatabaseSync {
  const { sqlite } = sqliteD1();
  for (const file of migrationFiles().filter((name) => name < '0044')) run(sqlite, file);
  sqlite.exec(`BEGIN; ${person('a', 1001)} ${person('b', 1002)} ${SINGLE} COMMIT`);
  return sqlite;
}

describe('the migrations after 0043', () => {
  it('start from a database with a row in every table', () => {
    const sqlite = filled();
    const tables = tablesOf(sqlite);
    expect(tables).toHaveLength(47);
    expect(tables.filter((name) => !all(sqlite, `SELECT 1 FROM "${name}" LIMIT 1`).length)).toEqual(
      [],
    );
  });

  it('lose no row, index or trigger, one after another', () => {
    const sqlite = filled();
    const later = migrationFiles().filter((name) => name >= '0044');
    expect(later[0]).toBe('0044_persons.sql');
    for (const file of later) {
      const before = snapshot(sqlite);
      const rows = rowsOf(sqlite, before.tables);
      run(sqlite, file);
      expect(rowsOf(sqlite, before.tables), file).toEqual(rows);
      const after = snapshot(sqlite).objects;
      for (const [object, sql] of before.objects) {
        const found = after.get(object);
        if (found !== undefined && REWRITTEN[file]?.includes(object)) continue;
        expect(found, `${file}: ${object}`).toBe(sql);
      }
      expect(all(sqlite, 'PRAGMA foreign_key_check'), file).toEqual([]);
      sqlite.exec(BORN[file] ?? '');
    }
  });
});

/**
 * The columns that hold a person number take both shapes, a `0x…` address and
 * `per_` with 32 hex digits, and nothing else. Only the CHECKs are under test:
 * triggers and foreign keys are off.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { a, at, complete, fixture, type Local } from './personal-fixture';

const columns: readonly (readonly [table: string, column: string])[] = [
  ['account_wallets', 'wallet'],
  ['checkouts', 'wallet'],
  ['team_log', 'actor'],
  ['team_agents', 'responsible_wallet'],
  ['team_agents', 'created_by'],
  ['team_members', 'wallet'],
  ['team_members', 'added_by'],
  ['team_profiles', 'created_by'],
  ['wallet_profiles', 'wallet'],
  ['wallet_sign_ins', 'wallet'],
  ['wallet_strip_layouts', 'wallet'],
  ['community_follows', 'wallet'],
  ['community_requests', 'wallet'],
  ['community_requests', 'decided_by'],
  ['community_invitations', 'created_by'],
  ['community_invitations', 'accepted_by'],
  ['community_cards', 'edited_by'],
  ['community_fields', 'edited_by'],
  ['community_logos', 'uploaded_by'],
  ['community_terms', 'published_by'],
  ['community_closures', 'requested_by'],
  ['community_closures', 'restored_by'],
  ['rituals', 'created_by'],
  ['ritual_rsvps', 'wallet'],
  ['world_names', 'renamed_by'],
  ['world_placements', 'placed_by'],
  ['world_placement_log', 'placed_by'],
  ['world_privacy_log', 'changed_by'],
  ['fleet_releases', 'published_by'],
  ['personal_erasure_requests', 'wallet'],
];

/** Columns a CHECK ties to another one. */
const together: Readonly<Record<string, string>> = {
  'community_closures.restored_by': `, restored_at = '${at}'`,
};

const per = `per_${'0123456789abcdef'.repeat(2)}`;
const malformed = [
  `per_${'a'.repeat(31)}`,
  `per_${'a'.repeat(33)}`,
  `per_${'A'.repeat(32)}`,
  `per_${'g'.repeat(32)}`,
  `PER_${'a'.repeat(32)}`,
  `per-${'a'.repeat(32)}`,
  'a'.repeat(32),
  `0x${'a'.repeat(39)}`,
];

/** These two never checked the digits of an address, only its prefix and length. */
const loose = new Set(['team_profiles.created_by', 'team_members.added_by']);

describe('the columns that hold a person number', () => {
  let sqlite: Local;

  beforeAll(async () => {
    const local = fixture();
    await complete(local);
    sqlite = local.sqlite;
    for (const row of sqlite.prepare("SELECT name FROM sqlite_schema WHERE type='trigger'").all())
      sqlite.exec(`DROP TRIGGER "${String(row['name'])}"`);
    sqlite.exec(`PRAGMA foreign_keys = OFF;
      INSERT INTO personal_erasure_requests (wallet, requested_at) VALUES ('${a}', '${at}')`);
  });

  /** Writes `value` in one row that already holds one. */
  const write = (table: string, column: string, value: string) =>
    sqlite
      .prepare(
        `UPDATE ${table} SET ${column} = ?${together[`${table}.${column}`] ?? ''}
          WHERE rowid = (SELECT rowid FROM ${table}
            ORDER BY ${column} IS NULL, rowid LIMIT 1)`,
      )
      .run(value).changes;

  it.each(columns)('%s.%s takes a per_ number and no malformed one', (table, column) => {
    expect(write(table, column, per)).toBe(1);
    expect(write(table, column, a.replace('aa', '12'))).toBe(1);
    for (const value of malformed)
      expect(() => write(table, column, value), value).toThrow('CHECK constraint failed');
    const uppercase = () => write(table, column, `0x${'A'.repeat(40)}`);
    if (loose.has(`${table}.${column}`)) expect(uppercase()).toBe(1);
    else expect(uppercase).toThrow('CHECK constraint failed');
  });

  it("leaves a release's signer as a wallet", () => {
    expect(() => write('fleet_releases', 'signer', per)).toThrow('CHECK constraint failed');
  });

  it('are all of them: 30, besides the number itself', () => {
    const taking = sqlite
      .prepare("SELECT name, sql FROM sqlite_schema WHERE type = 'table'")
      .all()
      .flatMap((row) =>
        [...String(row['sql']).matchAll(/substr\((\w+), 1, 4\) = 'per_'/g)].map(
          (match) => `${String(row['name'])}.${match[1]}`,
        ),
      );
    expect(taking.sort()).toEqual(
      [...columns.map((pair) => pair.join('.')), 'persons.number'].sort(),
    );
    expect(columns).toHaveLength(30);
  });
});

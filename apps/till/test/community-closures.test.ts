/**
 * Closing a community (D-131), the till's side: the real migration 0031 on
 * the D1 shim, the db functions with a clock the test holds, and the desk as
 * numinia.com's binding calls it. Time never comes from the machine: every
 * act is given its instant, the desk's wiring is checked on what does not
 * depend on it.
 */

import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/db/accounts';
import {
  closeCommunity,
  listClosures,
  purgeDue,
  restoreCommunity,
  type CloseAnswer,
  type ClosureView,
} from '../src/db/closures';
import { CLOSURE_PROBLEMS } from '../src/lib/closures';
import { COMMUNITY_PROBLEMS } from '../src/lib/community-teams';
import { ORG_PROBLEMS } from '../src/lib/organizations';
import { AccountDesk, dispatchScheduled } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const PABLO = wallet('ab'); // an owner of the community
const MARIA = wallet('cd'); // a plain member
const STRANGER = wallet('ee');
const HOUSE = wallet('99');
const ctx = {} as ExecutionContext;
const RETURN = 'https://numinia.com/es/saldo/vuelta/';

const T0 = new Date('2026-12-09T12:00:00.000Z');
const days = (from: Date, n: number): Date => new Date(from.getTime() + n * 86_400_000);
const RESTORE_UNTIL = '2027-01-08T12:00:00.000Z';
const COMMUNITY = 'madrid-game';

type Shim = ReturnType<typeof migratedTill>;

async function scene(): Promise<Shim & { readonly desk: AccountDesk; readonly account: string }> {
  const shim = migratedTill();
  const desk = new AccountDesk(ctx, { TILL_DB: shim.db });
  const opened = await desk.ensureCommunityTeam(HOUSE, true, COMMUNITY, 'Madrid Game');
  if (!opened.ok) throw new Error(opened.problems.join());
  shim.sqlite.exec(`
    INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner)
      VALUES ('${opened.account.id}', '${PABLO}', 'admin', '${HOUSE}', '2026-11-01T00:00:00.000Z', 1),
             ('${opened.account.id}', '${MARIA}', 'member', '${PABLO}', '2026-11-01T00:00:00.000Z', 0);
  `);
  return { ...shim, desk, account: opened.account.id };
}

const count = (
  sqlite: Shim['sqlite'],
  table: string,
  where = '1 = 1',
  ...values: string[]
): number =>
  Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get(...values)?.['n']);

/** Everything a community holds: people, content, books — one row of each at least. */
function furnish(s: Shim, account: string): void {
  const hex32 = 'ab'.repeat(16);
  s.sqlite.exec(`
    INSERT INTO organization_settings (account_id, updated_at) VALUES ('${account}', '2026-11-02T00:00:00.000Z');
    INSERT INTO community_terms (account_id, seq, version, points, published_by, published_at)
      VALUES ('${account}', 1, 'v1', '["a point"]', '${PABLO}', '2026-11-02T00:00:00.000Z');
    INSERT INTO world_placements (world_id, account_id, placed_by, placed_at)
      VALUES ('madrid-world', '${account}', '${PABLO}', '2026-11-02T00:00:00.000Z');
    INSERT INTO team_agents (account_id, agent_id, name, auth_kind, responsible_wallet, created_by, created_at, updated_at)
      VALUES ('${account}', 'bot', 'Bot', 'token', '${PABLO}', '${PABLO}', '2026-11-02T00:00:00.000Z', '2026-11-02T00:00:00.000Z');
    INSERT INTO team_agent_worlds (account_id, agent_id, world_id) VALUES ('${account}', 'bot', 'madrid-world');
    INSERT INTO team_agent_passes (account_id, agent_id, aud, t) VALUES ('${account}', 'bot', 'engine', 1);
    INSERT INTO community_follows (community_id, wallet, created_at) VALUES ('${COMMUNITY}', '${MARIA}', '2026-11-03T00:00:00.000Z');
    INSERT INTO community_follows (community_id, wallet, created_at) VALUES ('another', '${MARIA}', '2026-11-03T00:00:00.000Z');
    INSERT INTO community_requests (id, community_id, wallet, kind, created_at)
      VALUES ('req_${hex32}', '${COMMUNITY}', '${STRANGER}', 'join', '2026-11-03T00:00:00.000Z');
    INSERT INTO community_invitations (id, community_id, community_name, account_id, token_hash, email, created_by, created_at, expires_at)
      VALUES ('inv_${hex32}', '${COMMUNITY}', 'Madrid Game', '${account}', '${'cd'.repeat(32)}', 'ana@example.org', '${HOUSE}', '2026-11-03T00:00:00.000Z', '2026-11-10T00:00:00.000Z');
    INSERT INTO community_invitations (id, community_id, community_name, token_hash, created_by, created_at, expires_at)
      VALUES ('inv_${'12'.repeat(16)}', 'another', 'Another', '${'ef'.repeat(32)}', '${HOUSE}', '2026-11-03T00:00:00.000Z', '2026-11-10T00:00:00.000Z');
    INSERT INTO rituals (id, community_id, title, starts, ends, all_day, mode, where_text, created_by, created_at)
      VALUES ('rit_${'0a'.repeat(8)}', '${COMMUNITY}', 'Meet', '2027-02-01', '2027-02-01', 1, 'online', 'here', '${PABLO}', '2026-11-03T00:00:00.000Z');
    INSERT INTO ritual_rsvps (ritual_id, wallet, created_at)
      VALUES ('rit_${'0a'.repeat(8)}', '${MARIA}', '2026-11-03T00:00:00.000Z');
    INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en, places, links, published, edited_by, edited_at, logo)
      VALUES ('${COMMUNITY}', 'Madrid Game', 'k', 'k', 's', 's', '["madrid"]', '[]', 1, '${PABLO}', '2026-11-03T00:00:00.000Z', '${hex32}');
    INSERT INTO community_logos (community_id, key, content_type, size_bytes, data, uploaded_by, uploaded_at)
      VALUES ('${COMMUNITY}', '${hex32}', 'image/png', 4, 'AAAA', '${PABLO}', '2026-11-03T00:00:00.000Z');
    INSERT INTO community_fields VALUES ('${COMMUNITY}', 'Madrid', NULL, '${HOUSE}', '2026-11-03T00:00:00.000Z');
    INSERT INTO wallet_strip_layouts (wallet, layout, updated_at) VALUES
      ('${PABLO}', '["${account}",{"folder":"f-1","name":"Mine","items":["acc_other"]},"acc_last"]', '2026-11-04T00:00:00.000Z'),
      ('${MARIA}', '["acc_other",{"folder":"f-2","name":"","items":["${account}","acc_x"]}]', '2026-11-04T00:00:00.000Z'),
      ('${STRANGER}', '["acc_other"]', '2026-11-04T00:00:00.000Z');
  `);
}

/**
 * The books: a 10 € top-up spent in full, a 50 € top-up, a 20 € gift of the
 * house, a 13 € day of world, and a 3 € top-up with no payment intent.
 * Oldest first the 13 € comes out of the first top-up (10 €) and 3 € of the
 * second (leaving 47 €); the gift is never refunded.
 */
function keepBooks(s: Shim, account: string): void {
  s.sqlite.exec(`
    INSERT INTO worlds (id, account_id, first_seen_on) VALUES ('madrid-world', '${account}', '2026-11-01');
    INSERT INTO ledger_lines (id, account_id, kind, amount_cents, at, vat_cents, stripe_payment_id)
      VALUES ('L1', '${account}', 'topup', 1000, '2026-11-01T00:00:00.000Z', 174, 'pi_one'),
             ('L2', '${account}', 'topup', 5000, '2026-11-03T00:00:00.000Z', 868, 'pi_two');
    INSERT INTO ledger_lines (id, account_id, kind, amount_cents, at, "by", reason)
      VALUES ('L3', '${account}', 'adjustment', 2000, '2026-11-04T00:00:00.000Z', '${HOUSE}', 'a gift');
    INSERT INTO ledger_lines (id, account_id, kind, amount_cents, at, world_id, machine, day,
                              minutes_running, minutes_stopped, size, tariff_version_id)
      VALUES ('L4', '${account}', 'world_day', -1300, '2026-11-05T00:30:00.000Z', 'madrid-world', 'vps', '2026-11-04', 1440, 0, '2g', 1);
    INSERT INTO ledger_lines (id, account_id, kind, amount_cents, at, vat_cents)
      VALUES ('L5', '${account}', 'topup', 300, '2026-11-06T00:00:00.000Z', 52);
  `);
}

const closed = (answer: CloseAnswer): ClosureView => {
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer.closure;
};

describe('closing: to the trash, for 30 days', () => {
  it('lets an owner close the community and answers its closure', async () => {
    const s = await scene();
    const closure = closed(await closeCommunity(s.db, PABLO, COMMUNITY, false, T0));
    expect(closure).toEqual({
      communityId: COMMUNITY,
      accountId: s.account,
      state: 'trash',
      requestedAt: T0.toISOString(),
      restoreUntil: RESTORE_UNTIL,
      booksLockedUntil: null,
      refunds: [],
    });
    expect(
      s.sqlite.prepare('SELECT requested_by, restored_at, purged_at FROM community_closures').all(),
    ).toEqual([{ requested_by: PABLO, restored_at: null, purged_at: null }]);
  });

  it('lets the house close it too, for an organization it has no seat in', async () => {
    const s = await scene();
    expect(closed(await closeCommunity(s.db, STRANGER, COMMUNITY, true, T0)).state).toBe('trash');
  });

  it('answers the closure it has, unchanged, when closed again while in the trash', async () => {
    const s = await scene();
    const first = closed(await closeCommunity(s.db, PABLO, COMMUNITY, false, T0));
    const again = closed(await closeCommunity(s.db, PABLO, COMMUNITY, false, days(T0, 3)));
    expect(again).toEqual(first);
    expect(count(s.sqlite, 'community_closures')).toBe(1);
  });

  it('erases nothing while in the trash', async () => {
    const s = await scene();
    furnish(s, s.account);
    keepBooks(s, s.account);
    const before = ['team_members', 'team_agents', 'community_cards', 'community_follows'].map(
      (t) => count(s.sqlite, t),
    );
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    expect(
      ['team_members', 'team_agents', 'community_cards', 'community_follows'].map((t) =>
        count(s.sqlite, t),
      ),
    ).toEqual(before);
    expect(await purgeDue(s.db, days(T0, 29))).toEqual({ purged: 0, orders: 0 });
    expect(count(s.sqlite, 'closure_refunds')).toBe(0);
  });

  it('refuses whoever is no owner: a member, a stranger', async () => {
    const s = await scene();
    for (const who of [MARIA, STRANGER]) {
      expect(await closeCommunity(s.db, who, COMMUNITY, false, T0)).toEqual({
        ok: false,
        problems: [CLOSURE_PROBLEMS.notOwner],
      });
    }
    expect(count(s.sqlite, 'community_closures')).toBe(0);
  });

  it('refuses the founding community, even to the house', async () => {
    const s = await scene();
    for (const house of [false, true]) {
      expect(await closeCommunity(s.db, HOUSE, 'numen-games', house, T0)).toEqual({
        ok: false,
        problems: [CLOSURE_PROBLEMS.founder],
      });
    }
  });

  it('refuses a community with no organization to anyone but the house; the house may close it, with no account', async () => {
    const s = await scene();
    expect(await closeCommunity(s.db, PABLO, 'ghost-town', false, T0)).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.noOrganization],
    });
    const closure = closed(await closeCommunity(s.db, HOUSE, 'ghost-town', true, T0));
    expect(closure.accountId).toBeNull();
    expect(closure.state).toBe('trash');
    // …and its purge has nothing to erase and nothing to refund, yet it is final.
    expect(await purgeDue(s.db, new Date(RESTORE_UNTIL))).toEqual({ purged: 1, orders: 0 });
  });

  it('names every bad argument at once', async () => {
    const s = await scene();
    expect(await closeCommunity(s.db, 'nope', '-bad', 'yes', T0)).toEqual({
      ok: false,
      problems: [PROBLEMS.wallet, COMMUNITY_PROBLEMS.community, ORG_PROBLEMS.house],
    });
    expect(await restoreCommunity(s.db, PABLO, 7, 'yes', T0)).toEqual({
      ok: false,
      problems: [COMMUNITY_PROBLEMS.community, ORG_PROBLEMS.house],
    });
    expect(await listClosures(s.db, 'yes', T0)).toEqual({
      ok: false,
      problems: [ORG_PROBLEMS.house],
    });
  });
});

describe('restoring: out of the trash while it lasts', () => {
  it('restores, and the community can be closed again — a new closure', async () => {
    const s = await scene();
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    const restored = await restoreCommunity(s.db, PABLO, COMMUNITY, false, days(T0, 1));
    expect(restored).toEqual({
      ok: true,
      communityId: COMMUNITY,
      restoredAt: days(T0, 1).toISOString(),
    });
    expect(await listClosures(s.db, false, days(T0, 1))).toEqual({ ok: true, closures: [] });
    const again = closed(await closeCommunity(s.db, PABLO, COMMUNITY, false, days(T0, 2)));
    expect(again.requestedAt).toBe(days(T0, 2).toISOString());
    expect(again.restoreUntil).toBe('2027-01-10T12:00:00.000Z');
    expect(count(s.sqlite, 'community_closures')).toBe(2);
    expect(count(s.sqlite, 'community_closures', 'restored_at IS NULL')).toBe(1);
  });

  it('lets the house restore it, and refuses a member and a stranger', async () => {
    const s = await scene();
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    for (const who of [MARIA, STRANGER]) {
      expect(await restoreCommunity(s.db, who, COMMUNITY, false, days(T0, 1))).toEqual({
        ok: false,
        problems: [CLOSURE_PROBLEMS.notOwner],
      });
    }
    expect((await restoreCommunity(s.db, STRANGER, COMMUNITY, true, days(T0, 1))).ok).toBe(true);
  });

  it('refuses a community that is not closed', async () => {
    const s = await scene();
    expect(await restoreCommunity(s.db, PABLO, COMMUNITY, false, T0)).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.notClosed],
    });
  });

  it('refuses once the 30 days ran out — also before the night’s purge — and from that instant on', async () => {
    const s = await scene();
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    expect(
      (await restoreCommunity(s.db, PABLO, COMMUNITY, false, new Date('2027-01-08T11:59:59.999Z')))
        .ok,
    ).toBe(true);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    for (const at of [new Date(RESTORE_UNTIL), days(T0, 40)]) {
      expect(await restoreCommunity(s.db, PABLO, COMMUNITY, false, at)).toEqual({
        ok: false,
        problems: [CLOSURE_PROBLEMS.expired],
      });
    }
    expect(count(s.sqlite, 'community_closures', 'restored_at IS NULL')).toBe(1);
  });

  it('refuses when somebody restored it between the read and the write', async () => {
    const s = await scene();
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    let reads = 0;
    const racing = {
      prepare: (sql: string) => {
        const statement = s.db.prepare(sql);
        if (!sql.includes('SET restored_at')) return statement;
        reads += 1;
        // Somebody else restores first: this write finds nothing to change.
        s.sqlite.exec(
          `UPDATE community_closures SET restored_at = '2026-12-09T13:00:00.000Z', restored_by = '${HOUSE}'`,
        );
        return statement;
      },
      batch: s.db.batch.bind(s.db),
    };
    expect(await restoreCommunity(racing, PABLO, COMMUNITY, false, days(T0, 1))).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.notClosed],
    });
    expect(reads).toBe(1);
  });
});

describe('closed, a community takes no top-ups', () => {
  it('refuses startTopup while in the trash, and takes them again once restored', async () => {
    const s = await scene();
    expect(await s.desk.startTopup(PABLO, s.account, '10', RETURN)).toEqual({
      ok: false,
      problems: [PROBLEMS.notConfigured],
    });
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    expect(await s.desk.startTopup(PABLO, s.account, '10', RETURN)).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.closed],
    });
    expect(await s.desk.startTopup(HOUSE, s.account, '10', RETURN, true)).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.closed],
    });
    await restoreCommunity(s.db, PABLO, COMMUNITY, false, days(T0, 1));
    expect(await s.desk.startTopup(PABLO, s.account, '10', RETURN)).toEqual({
      ok: false,
      problems: [PROBLEMS.notConfigured],
    });
  });

  it('keeps charging the world days the nightly close measures: closing writes no line', async () => {
    const s = await scene();
    keepBooks(s, s.account);
    const before = count(s.sqlite, 'ledger_lines');
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    expect(count(s.sqlite, 'ledger_lines')).toBe(before);
  });
});

describe('the purge: the page, the people and the content go; the books stay', () => {
  it('orders one refund per top-up remainder — never the gift, only what is left of a part-spent lot', async () => {
    const s = await scene();
    furnish(s, s.account);
    keepBooks(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    const run = await purgeDue(s.db, new Date(RESTORE_UNTIL));
    expect(run).toEqual({ purged: 1, orders: 2 });
    expect(
      s.sqlite
        .prepare(
          'SELECT lot_line_id, stripe_payment_id, amount_cents, state, created_at FROM closure_refunds ORDER BY lot_line_id',
        )
        .all(),
    ).toEqual([
      // L1 (10 €) was spent first, so it has nothing; L3 is a gift.
      {
        lot_line_id: 'L2',
        stripe_payment_id: 'pi_two',
        amount_cents: 4700,
        state: 'due',
        created_at: RESTORE_UNTIL,
      },
      {
        lot_line_id: 'L5',
        stripe_payment_id: null,
        amount_cents: 300,
        state: 'manual',
        created_at: RESTORE_UNTIL,
      },
    ]);
  });

  it('erases the people and the content, and nothing else', async () => {
    const s = await scene();
    furnish(s, s.account);
    keepBooks(s, s.account);
    const kept = {
      accounts: count(s.sqlite, 'accounts'),
      ledger: count(s.sqlite, 'ledger_lines'),
      worlds: count(s.sqlite, 'worlds'),
      profiles: count(s.sqlite, 'team_profiles'),
      log: count(s.sqlite, 'team_log'),
      placementLog: count(s.sqlite, 'world_placement_log'),
      balance: Number(
        s.sqlite.prepare('SELECT SUM(amount_cents) AS b FROM ledger_lines').get()?.['b'],
      ),
    };
    expect(count(s.sqlite, 'team_members', 'account_id = ?', s.account)).toBe(3);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await purgeDue(s.db, new Date(RESTORE_UNTIL));

    const byAccount = [
      'team_members',
      'team_member_roles',
      'team_roles',
      'team_agents',
      'team_agent_roles',
      'team_agent_worlds',
      'team_agent_passes',
      'organization_settings',
      'organization_ai_brain',
      'community_terms',
      'world_placements',
    ];
    for (const table of byAccount) {
      expect(count(s.sqlite, table, 'account_id = ?', s.account), table).toBe(0);
    }
    for (const table of [
      'community_follows',
      'community_invitations',
      'community_requests',
      'rituals',
      'community_cards',
      'community_logos',
      'community_fields',
    ]) {
      expect(count(s.sqlite, table, 'community_id = ?', COMMUNITY), table).toBe(0);
    }
    // another community's invitation is not touched
    expect(count(s.sqlite, 'community_invitations')).toBe(1);
    expect(count(s.sqlite, 'ritual_rsvps')).toBe(0);
    // another community's follow is not touched
    expect(count(s.sqlite, 'community_follows')).toBe(1);

    // the books stay
    expect({
      accounts: count(s.sqlite, 'accounts'),
      ledger: count(s.sqlite, 'ledger_lines'),
      worlds: count(s.sqlite, 'worlds'),
      profiles: count(s.sqlite, 'team_profiles'),
      log: count(s.sqlite, 'team_log'),
      placementLog: count(s.sqlite, 'world_placement_log'),
      balance: Number(
        s.sqlite.prepare('SELECT SUM(amount_cents) AS b FROM ledger_lines').get()?.['b'],
      ),
    }).toEqual(kept);
  });

  it('takes the square out of every strip that held it, and leaves the others’ squares', async () => {
    const s = await scene();
    furnish(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await purgeDue(s.db, new Date(RESTORE_UNTIL));
    const layouts = Object.fromEntries(
      s.sqlite
        .prepare('SELECT wallet, layout, updated_at FROM wallet_strip_layouts')
        .all()
        .map((row) => [row['wallet'], row]),
    );
    expect(JSON.parse(String(layouts[PABLO]?.['layout']))).toEqual([
      { folder: 'f-1', name: 'Mine', items: ['acc_other'] },
      'acc_last',
    ]);
    expect(layouts[PABLO]?.['updated_at']).toBe(RESTORE_UNTIL);
    expect(JSON.parse(String(layouts[MARIA]?.['layout']))).toEqual([
      'acc_other',
      { folder: 'f-2', name: '', items: ['acc_x'] },
    ]);
    expect(layouts[STRANGER]?.['updated_at']).toBe('2026-11-04T00:00:00.000Z');
  });

  it('leaves a strip that no longer reads exactly as it is', async () => {
    const s = await scene();
    s.sqlite.exec(
      `INSERT INTO wallet_strip_layouts (wallet, layout, updated_at)
         VALUES ('${PABLO}', '[1, "${s.account}"]', '2026-11-04T00:00:00.000Z')`,
    );
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await purgeDue(s.db, new Date(RESTORE_UNTIL));
    expect(s.sqlite.prepare('SELECT layout FROM wallet_strip_layouts').get()?.['layout']).toBe(
      `[1, "${s.account}"]`,
    );
  });

  it('writes purged_at and books_locked_until six years on; the closure is then final', async () => {
    const s = await scene();
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    const purgedAt = new Date('2027-01-09T00:30:00.000Z');
    await purgeDue(s.db, purgedAt);
    expect(
      s.sqlite.prepare('SELECT purged_at, books_locked_until FROM community_closures').get(),
    ).toEqual({
      purged_at: purgedAt.toISOString(),
      books_locked_until: '2033-01-09T00:30:00.000Z',
    });
    // a second night writes nothing
    expect(await purgeDue(s.db, days(purgedAt, 1))).toEqual({ purged: 0, orders: 0 });
    expect(count(s.sqlite, 'closure_refunds')).toBe(0);
    // it can be neither closed nor restored again
    expect(await closeCommunity(s.db, HOUSE, COMMUNITY, true, days(purgedAt, 2))).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.purged],
    });
    expect(await restoreCommunity(s.db, HOUSE, COMMUNITY, true, days(purgedAt, 2))).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.purged],
    });
    expect(count(s.sqlite, 'community_closures')).toBe(1);
  });

  it('purges every closure whose trash has run out, oldest first, and no other', async () => {
    const s = await scene();
    await closeCommunity(s.db, HOUSE, 'ghost-a', true, T0);
    await closeCommunity(s.db, HOUSE, 'ghost-b', true, days(T0, 5));
    expect(await purgeDue(s.db, days(T0, 31))).toEqual({ purged: 1, orders: 0 });
    expect(await purgeDue(s.db, days(T0, 36))).toEqual({ purged: 1, orders: 0 });
  });

  it('all or nothing: a purge that fails half way leaves the community in the trash, untouched', async () => {
    const s = await scene();
    furnish(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    // A published version of the terms is kept; make the purge trip on a later table.
    s.sqlite.exec(`
      CREATE TRIGGER test_trip BEFORE DELETE ON community_logos BEGIN SELECT RAISE(ABORT, 'tripped'); END;
    `);
    await expect(purgeDue(s.db, new Date(RESTORE_UNTIL))).rejects.toThrow('tripped');
    expect(count(s.sqlite, 'team_members')).toBeGreaterThan(0);
    expect(count(s.sqlite, 'community_terms')).toBe(1);
    expect(count(s.sqlite, 'community_closures', 'purged_at IS NULL')).toBe(1);
    expect(count(s.sqlite, 'closure_refunds')).toBe(0);
  });

  it('leaves the last owner and the published terms guarded when the community is not purged', async () => {
    const s = await scene();
    furnish(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    expect(() =>
      s.sqlite.exec(`DELETE FROM community_terms WHERE account_id = '${s.account}'`),
    ).toThrow('a published version of the terms is kept');
    expect(() =>
      s.sqlite.exec(
        `DELETE FROM team_member_roles WHERE account_id = '${s.account}';
         DELETE FROM team_members WHERE account_id = '${s.account}'`,
      ),
    ).toThrow('an organization keeps at least one owner');
  });

  it('keeps a closure and a refund order for good, and lets an order change only its state', async () => {
    const s = await scene();
    keepBooks(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await purgeDue(s.db, new Date(RESTORE_UNTIL));
    expect(() => s.sqlite.exec('DELETE FROM community_closures')).toThrow('a closure is kept');
    expect(() => s.sqlite.exec('DELETE FROM closure_refunds')).toThrow('a refund order is kept');
    expect(() => s.sqlite.exec('UPDATE closure_refunds SET amount_cents = 1')).toThrow(
      'a refund order changes only its state',
    );
    expect(() => s.sqlite.exec("UPDATE community_closures SET community_id = 'x'")).toThrow(
      'a closure only moves forward',
    );
    expect(() =>
      s.sqlite.exec(
        'UPDATE community_closures SET restored_at = purged_at, restored_by = requested_by',
      ),
    ).toThrow();
    s.sqlite.exec("UPDATE closure_refunds SET state = 'sent' WHERE lot_line_id = 'L2'");
    expect(count(s.sqlite, 'closure_refunds', "state = 'sent'")).toBe(1);
  });
});

describe('the list of closures', () => {
  it('shows the state at the moment: trash, due, purged — with no amounts to anyone but the house', async () => {
    const s = await scene();
    keepBooks(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await closeCommunity(s.db, HOUSE, 'ghost-a', true, days(T0, 10));
    const states = async (at: Date, house: boolean): Promise<Record<string, string>> => {
      const answer = await listClosures(s.db, house, at);
      if (!answer.ok) throw new Error(answer.problems.join());
      return Object.fromEntries(answer.closures.map((c) => [c.communityId, c.state]));
    };
    expect(await states(days(T0, 1), false)).toEqual({ [COMMUNITY]: 'trash', 'ghost-a': 'trash' });
    expect(await states(days(T0, 31), false)).toEqual({ [COMMUNITY]: 'due', 'ghost-a': 'trash' });
    await purgeDue(s.db, days(T0, 31));
    const forAnyone = await listClosures(s.db, false, days(T0, 31));
    const forHouse = await listClosures(s.db, true, days(T0, 31));
    if (!forAnyone.ok || !forHouse.ok) throw new Error('no list');
    const pick = (closures: readonly ClosureView[], id: string) =>
      closures.find((closure) => closure.communityId === id);
    expect(pick(forAnyone.closures, COMMUNITY)).toMatchObject({
      state: 'purged',
      accountId: s.account,
      booksLockedUntil: '2033-01-09T12:00:00.000Z',
      refunds: [],
    });
    expect(pick(forHouse.closures, COMMUNITY)?.refunds).toEqual([
      { amountCents: 4700, state: 'due' },
      { amountCents: 300, state: 'manual' },
    ]);
    expect(pick(forHouse.closures, 'ghost-a')).toMatchObject({
      state: 'trash',
      accountId: null,
      refunds: [],
    });
  });

  it('shows an order the sender has sent or that failed, as it stands', async () => {
    const s = await scene();
    keepBooks(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await purgeDue(s.db, new Date(RESTORE_UNTIL));
    s.sqlite.exec("UPDATE closure_refunds SET state = 'sent' WHERE lot_line_id = 'L2'");
    const answer = await listClosures(s.db, true, days(T0, 31));
    if (!answer.ok) throw new Error(answer.problems.join());
    expect(answer.closures[0]?.refunds).toEqual([
      { amountCents: 4700, state: 'sent' },
      { amountCents: 300, state: 'manual' },
    ]);
    s.sqlite.exec("UPDATE closure_refunds SET state = 'failed' WHERE lot_line_id = 'L2'");
    const failed = await listClosures(s.db, true, days(T0, 31));
    expect(failed.ok && failed.closures[0]?.refunds[0]?.state).toBe('failed');
  });

  it('says a closed community of the list is gone from it once restored', async () => {
    const s = await scene();
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    await restoreCommunity(s.db, PABLO, COMMUNITY, false, days(T0, 1));
    expect(await listClosures(s.db, true, days(T0, 2))).toEqual({ ok: true, closures: [] });
  });
});

describe('the desk and the nightly run', () => {
  it('answers the three acts as numinia.com calls them', async () => {
    const s = await scene();
    const closedNow = await s.desk.closeCommunity(PABLO, COMMUNITY);
    expect(closedNow).toMatchObject({
      ok: true,
      closure: { state: 'trash', communityId: COMMUNITY },
    });
    const list = await s.desk.closures();
    expect(list.ok && list.closures.map((c) => c.communityId)).toEqual([COMMUNITY]);
    expect(await s.desk.closeCommunity(MARIA, COMMUNITY)).toEqual({
      ok: false,
      problems: [CLOSURE_PROBLEMS.notOwner],
    });
    expect(await s.desk.closeCommunity(1, 'x')).toMatchObject({ ok: false });
    const restored = await s.desk.restoreCommunity(HOUSE, COMMUNITY, true);
    expect(restored).toMatchObject({ ok: true, communityId: COMMUNITY });
    expect(await s.desk.closures(true)).toEqual({ ok: true, closures: [] });
  });

  it('purges after the nightly close', async () => {
    const s = await scene();
    furnish(s, s.account);
    keepBooks(s, s.account);
    await closeCommunity(s.db, PABLO, COMMUNITY, false, T0);
    const night = new Date('2027-01-09T00:30:00.000Z');
    await dispatchScheduled({ scheduledTime: night.getTime(), cron: '30 0 * * *' }, {
      TILL_DB: s.db,
    } as never);
    expect(count(s.sqlite, 'team_members', 'account_id = ?', s.account)).toBe(0);
    expect(count(s.sqlite, 'closure_refunds')).toBe(2);
  });
});

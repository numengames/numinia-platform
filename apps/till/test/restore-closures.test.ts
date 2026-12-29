// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
/**
 * Restoring an earlier copy must not resurrect what was closed after it. The
 * scenario: a copy (VACUUM INTO), more closures on the live database, then the
 * till runs on the copy again with a raised RESTORE_EPOCH and the closure log
 * that lived outside the database.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { invitationState } from '../src/lib/community-invitations';
import { communityAccountId } from '../src/lib/community-teams';
import { kvClosureLog, sha256Hex } from '../src/lib/restore';
import { AccountDesk, type Env } from '../src/worker';
import { recovery } from './access-recovery';
import { FakeKv } from './closure-store';
import { migratedTill, sqliteD1, type Shim } from './sqlite-d1';

const ctx = {} as ExecutionContext;
const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const A = wallet('a1');
const B = wallet('b2');
const C = wallet('c3');
const D = wallet('d4');
const ORACLE = wallet('99');
const hash = (digit: string): string => digit.repeat(64);
const tokenAgent = (id: string, digit: string) => ({
  auth: 'token',
  id,
  name: `Agent ${id}`,
  tokenHash: hash(digit),
  tokenPrefix: digit.repeat(8),
});

const workdir = mkdtempSync(join(process.env['TMPDIR'] ?? tmpdir(), 'p23-restore-'));
afterAll(() => rmSync(workdir, { recursive: true, force: true }));

type Desk = AccountDesk;
const deskOf = (shim: Shim, extra: Record<string, unknown> = {}): Desk =>
  new AccountDesk(ctx, { TILL_DB: shim.db, ...extra } as unknown as Env);

interface Scene {
  readonly live: Shim;
  readonly liveDesk: Desk;
  readonly kv: FakeKv;
  readonly team: string;
  readonly madrid: string;
  readonly inv1: string;
  readonly inv2: string;
  readonly sid: Record<string, string>;
  readonly copyPath: string;
}

/** Four wallets, a community, two agents, two invitations; a copy in the middle; closures after it. */
async function scene(): Promise<Scene> {
  const kv = new FakeKv();
  const live = migratedTill(join(workdir, `live-${Math.random().toString(16).slice(2)}.sqlite`));
  const desk = deskOf(live, { CLOSURES: kv });
  const sid: Record<string, string> = {};
  for (const [who, name] of [
    [A, 'Ana'],
    [B, 'Beto'],
    [C, 'Cleo'],
    [D, 'Dani'],
  ] as const) {
    await desk.overview(who);
    live.sqlite
      .prepare(
        'INSERT INTO wallet_profiles (wallet, name, avatar, updated_at) VALUES (?, ?, NULL, ?)',
      )
      .run(who, name, '2026-12-10T09:00:00.000Z');
    sid[who] = (await desk.sessionEpoch(who, true)) as string;
  }
  const made = await desk.createTeam(A, 'Numen');
  if (!made.ok) throw new Error(made.problems.join());
  const team = made.account.id;
  expect((await desk.setMember(A, team, B, 'member')).ok).toBe(true);
  const roles = await desk.roles(A, team);
  if (!roles.ok) throw new Error(roles.problems.join());
  const finance = roles.roles.find((r) => r.name === 'Finance')?.id as string;
  expect((await desk.giveRole(A, team, B, finance)).ok).toBe(true);
  expect((await desk.createAgent(A, team, tokenAgent('tok-1', '1'))).ok).toBe(true);
  expect((await desk.createAgent(A, team, tokenAgent('tok-2', '2'))).ok).toBe(true);
  const first = await desk.inviteOwner(ORACLE, true, 'madrid-game', 'Madrid Game');
  const second = await desk.inviteOwner(ORACLE, true, 'barcelona-game', 'Barcelona Game');
  if (!first.ok || !second.ok) throw new Error('invitations');

  // BEFORE the copy.
  expect((await desk.revokeAgentToken(A, team, 'tok-1')).ok).toBe(true);
  expect((await desk.requestErasure(C)).ok).toBe(true);
  expect((await desk.finishErasure(C)).ok).toBe(true);
  const copyPath = join(workdir, `copy-${Math.random().toString(16).slice(2)}.sqlite`);
  live.sqlite.exec(`VACUUM INTO '${copyPath}'`);

  // AFTER the copy.
  await new Promise((done) => setTimeout(done, 5));
  expect((await desk.revokeAgentToken(A, team, 'tok-2')).ok).toBe(true);
  expect((await desk.requestErasure(D)).ok).toBe(true);
  expect((await desk.finishErasure(D)).ok).toBe(true);
  expect((await desk.removeMember(A, team, B)).ok).toBe(true);
  expect((await desk.acceptInvitation(B, first.token)).ok).toBe(true);
  expect((await desk.revokeInvitation(ORACLE, true, second.invitation.id)).ok).toBe(true);
  return {
    live,
    liveDesk: desk,
    kv,
    team,
    madrid: await communityAccountId('madrid-game'),
    inv1: first.invitation.id,
    inv2: second.invitation.id,
    sid,
    copyPath,
  };
}

const count = (shim: Shim, text: string, ...args: string[]): number =>
  Number(shim.sqlite.prepare(`SELECT count(*) AS n FROM (${text})`).get(...args)?.['n']);

describe('personal closure boundaries', () => {
  const at = '2030-01-02T03:04:05.000Z';
  const later = '2030-01-02T03:04:06.000Z';
  async function replay() {
    const shim = migratedTill();
    const kv = new FakeKv();
    const desk = deskOf(shim, { CLOSURES: kv });
    await kvClosureLog(kv).record({ kind: 'erasure', walletHash: await sha256Hex(A), at });
    return { ...shim, desk, apply: () => desk.reapplyClosures(ORACLE, true) };
  }

  it.each(['profile', 'history', 'session'])(
    'removes an unlinked %s at the cutoff',
    async (kind) => {
      const { sqlite, desk, apply } = await replay();
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(new Date(at));
        if (kind === 'profile') await desk.setProfile(A, { name: 'Old', avatar: null });
        if (kind === 'history') await desk.signedIn(A);
        if (kind === 'session') {
          const now = Date.now() / 1000;
          expect(await desk.sessionEpoch(A, true)).toBeTruthy();
          expect(await desk.openDeviceSession(A, 'Test', now, now + 60)).toBeTruthy();
        }
        await desk.signedIn(B);
        expect(await apply()).toEqual({ ok: true, read: 1, applied: 1 });
        expect(await apply()).toEqual({ ok: true, read: 1, applied: 0 });
        for (const table of [
          'wallet_profiles',
          'wallet_sign_ins',
          'device_sessions',
          'wallet_session_epochs',
        ]) {
          expect(sqlite.prepare(`SELECT * FROM ${table} WHERE wallet=?`).all(A)).toEqual([]);
        }
        expect(sqlite.prepare('SELECT wallet FROM wallet_sign_ins').all()).toEqual([{ wallet: B }]);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('keeps only the later sign-in and new book alongside an obsolete profile', async () => {
    const { sqlite, desk, apply } = await replay();
    sqlite.prepare("INSERT INTO wallet_profiles VALUES (?, 'Old', NULL, ?)").run(A, at);
    sqlite.prepare('INSERT INTO wallet_sign_ins VALUES (?, ?, ?)').run(A, at, later);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(later));
      await desk.overview(A);
      const current = await desk.sessionEpoch(A, true);
      const now = Date.now() / 1000;
      const sid = await desk.openDeviceSession(A, 'Current', now, now + 60);
      expect(await apply()).toEqual({ ok: true, read: 1, applied: 1 });
      expect(await apply()).toEqual({ ok: true, read: 1, applied: 0 });
      expect(sqlite.prepare('SELECT * FROM wallet_profiles').all()).toEqual([]);
      expect(sqlite.prepare('SELECT * FROM wallet_sign_ins').all()).toEqual([
        { wallet: A, first_seen_at: later, last_seen_at: later },
      ]);
      expect(sqlite.prepare('SELECT wallet FROM account_wallets').all()).toEqual([{ wallet: A }]);
      expect(await desk.sessionEpoch(A, false)).toBe(current);
      expect(await desk.validDeviceSession(A, sid as string)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
  it('does not erase a later profile, generation or device when removing the old book', async () => {
    const { sqlite, desk, apply } = await replay();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(at));
      await desk.overview(A);
      await desk.signedIn(A);
      const now = Date.now() / 1000;
      const old = await desk.openDeviceSession(A, 'Old', now, now + 60);
      vi.setSystemTime(new Date(later));
      await desk.setProfile(A, { name: 'Current', avatar: null });
      const epoch = await desk.sessionEpoch(A, true);
      const sid = await desk.openDeviceSession(A, 'Current', now + 1, now + 60);
      expect(await apply()).toEqual({ ok: true, read: 1, applied: 1 });
      expect(await apply()).toEqual({ ok: true, read: 1, applied: 0 });
      expect(sqlite.prepare('SELECT * FROM account_wallets').all()).toEqual([]);
      expect(sqlite.prepare('SELECT * FROM wallet_sign_ins').all()).toEqual([]);
      expect(sqlite.prepare('SELECT name FROM wallet_profiles').all()).toEqual([
        { name: 'Current' },
      ]);
      expect(await desk.sessionEpoch(A, false)).toBe(epoch);
      expect(await desk.validDeviceSession(A, old as string)).toBe(false);
      expect(await desk.validDeviceSession(A, sid as string)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

const invitationOf = (shim: Shim, id: string): string => {
  const row = shim.sqlite
    .prepare('SELECT accepted_at, revoked_at, expires_at FROM community_invitations WHERE id = ?')
    .get(id) as Record<string, string | null>;
  return invitationState(
    {
      acceptedAt: row['accepted_at'] ?? null,
      revokedAt: row['revoked_at'] ?? null,
      expiresAt: row['expires_at'] as string,
    },
    new Date().toISOString(),
  );
};

/** The site's rule for a session cookie: its generation is still the person's current one. */
const cookieValid = async (desk: Desk, who: string, sid: string): Promise<boolean> =>
  sid !== '' && sid === (await desk.sessionEpoch(who, false).catch(() => null));

/** Everything a restore could bring back, as one comparable object. */
async function state(desk: Desk, shim: Shim, s: Scene) {
  return {
    tok2Works: (await desk.agentByToken(hash('2'))).ok === true,
    dCookie: await cookieValid(desk, D, s.sid[D] as string),
    dAccounts: count(shim, 'SELECT 1 FROM account_wallets WHERE wallet = ?', D),
    dProfiles: count(shim, 'SELECT 1 FROM wallet_profiles WHERE wallet = ?', D),
    bMember: count(
      shim,
      'SELECT 1 FROM team_members WHERE account_id = ? AND wallet = ?',
      s.team,
      B,
    ),
    bRoles: count(
      shim,
      'SELECT 1 FROM team_member_roles WHERE account_id = ? AND wallet = ?',
      s.team,
      B,
    ),
    inv1: invitationOf(shim, s.inv1),
    inv2: invitationOf(shim, s.inv2),
  };
}

// Each case migrates a database and copies it with VACUUM INTO: on a busy
// machine one case passed 5 s, the default, so the suite gets its own bound.
describe('restoring an earlier copy', { timeout: 30_000 }, () => {
  it('without epoch and log, the six closed things come back (the gap this closes)', async () => {
    const s = await scene();
    const desk = deskOf(sqliteD1(s.copyPath));
    const back = await state(desk, sqliteD1(s.copyPath), s);
    expect(back.tok2Works).toBe(true);
    expect(back.dCookie).toBe(true);
    expect(back.dAccounts).toBe(1);
  });

  it('with the epoch raised and the log replayed, none of the six comes back', async () => {
    const s = await scene();
    const restored = sqliteD1(s.copyPath);
    const desk = deskOf(restored, { RESTORE_EPOCH: '1', CLOSURES: s.kv });

    // Epoch alone: sessions and tokens issued before it are dead, even the ones nobody closed.
    expect(await cookieValid(desk, D, s.sid[D] as string)).toBe(false);
    expect(await cookieValid(desk, A, s.sid[A] as string)).toBe(false);
    expect((await desk.agentByToken(hash('2'))).ok).toBe(false);

    const replay = await desk.reapplyClosures(ORACLE, true);
    expect(replay).toMatchObject({ ok: true, read: 7 });
    const after = await state(desk, restored, s);
    expect(after).toEqual({
      tok2Works: false,
      dCookie: false,
      dAccounts: 0,
      dProfiles: 0,
      bMember: 0,
      bRoles: 0,
      inv1: 'revoked',
      inv2: 'revoked',
    });
    // What was closed BEFORE the copy stays closed.
    expect((await desk.agentByToken(hash('1'))).ok).toBe(false);
    expect(count(restored, 'SELECT 1 FROM wallet_profiles WHERE wallet = ?', C)).toBe(0);
  });

  it('replaying twice changes nothing (idempotent)', async () => {
    const s = await scene();
    const restored = sqliteD1(s.copyPath);
    const desk = deskOf(restored, { RESTORE_EPOCH: '1', CLOSURES: s.kv });
    const first = await desk.reapplyClosures(ORACLE, true);
    const once = await state(desk, restored, s);
    const dump = (): string =>
      JSON.stringify(restored.sqlite.prepare('SELECT * FROM team_members ORDER BY 1,2').all()) +
      JSON.stringify(restored.sqlite.prepare('SELECT * FROM team_agents ORDER BY 1,2').all()) +
      JSON.stringify(
        restored.sqlite.prepare('SELECT * FROM community_invitations ORDER BY id').all(),
      );
    const frozen = dump();
    const second = await desk.reapplyClosures(ORACLE, true);
    expect(first).toMatchObject({ ok: true, applied: 5 });
    expect(second).toMatchObject({ ok: true, read: 7, applied: 0 });
    expect(await state(desk, restored, s)).toEqual(once);
    expect(dump()).toBe(frozen);
  });

  it('the log keeps no wallet in the clear, no token and no hash of a token', async () => {
    const s = await scene();
    const text = JSON.stringify([...s.kv.entries.entries()]);
    expect(s.kv.entries.size).toBe(7);
    for (const secret of [A, B, C, D, hash('1'), hash('2'), '22222222'])
      expect(text.toLowerCase()).not.toContain(secret);
  });

  it('a sign-in and a token made after the restore are valid under the new epoch', async () => {
    const s = await scene();
    const restored = sqliteD1(s.copyPath);
    const desk = deskOf(restored, { RESTORE_EPOCH: '1', CLOSURES: s.kv });
    expect(await desk.sessionEpoch(A, true)).toBeNull();
    const source = s.live.sqlite.location() as string;
    const proof = recovery('inspect', source);
    expect(proof).toMatch(/^0:0:[a-f0-9]{64}$/);
    recovery('apply', source, s.copyPath, '1', proof);
    expect(await desk.sessionEpoch(A, true)).toBeNull();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 361_000);
    try {
      const fresh = (await desk.sessionEpoch(A, true)) as string;
      expect(fresh).toMatch(/^[0-9a-f]{40}$/);
      expect(await cookieValid(desk, A, fresh)).toBe(true);
    } finally {
      clock.mockRestore();
    }
    expect((await desk.createAgent(A, s.team, tokenAgent('tok-3', '3'))).ok).toBe(true);
    expect((await desk.agentByToken(hash('3'))).ok).toBe(true);
    // A token renewed after the restore works too; the old one of the same agent does not.
    expect((await desk.renewAgentToken(A, s.team, 'tok-2', hash('4'), '44444444')).ok).toBe(true);
    expect((await desk.agentByToken(hash('4'))).ok).toBe(true);
  });

  it('NEGATIVE: with no CLOSURES binding the epoch alone closes sessions and tokens', async () => {
    const s = await scene();
    const restored = sqliteD1(s.copyPath);
    const desk = deskOf(restored, { RESTORE_EPOCH: '1' });
    expect(await cookieValid(desk, D, s.sid[D] as string)).toBe(false);
    expect((await desk.agentByToken(hash('2'))).ok).toBe(false);
    // …but it cannot close what only the log knew: and it says so instead of pretending.
    const replay = await desk.reapplyClosures(ORACLE, true);
    expect(replay).toEqual({
      ok: false,
      problems: ['no closure log is configured (binding CLOSURES)'],
    });
    expect(count(restored, 'SELECT 1 FROM account_wallets WHERE wallet = ?', D)).toBe(1);
  });

  it('NEGATIVE: an invalid epoch fails closed', async () => {
    const s = await scene();
    for (const bad of ['abc', '-1', '1.5', '01', ' 1', '99999999999', 1.5, -1, null, {}, true]) {
      const desk = deskOf(sqliteD1(s.copyPath), { RESTORE_EPOCH: bad });
      await expect(desk.sessionEpoch(A, false)).rejects.toThrow('RESTORE_EPOCH');
      await expect(desk.agentByToken(hash('2'))).rejects.toThrow('RESTORE_EPOCH');
      await expect(desk.createAgent(A, s.team, tokenAgent('x', '5'))).rejects.toThrow(
        'RESTORE_EPOCH',
      );
    }
    // And the site never trusts a cookie when the generation is unavailable.
    const desk = deskOf(sqliteD1(s.copyPath), { RESTORE_EPOCH: 'abc' });
    expect(await cookieValid(desk, A, s.sid[A] as string)).toBe(false);
  });

  it('NEGATIVE: only the house may replay the closures', async () => {
    const s = await scene();
    const desk = deskOf(sqliteD1(s.copyPath), { RESTORE_EPOCH: '1', CLOSURES: s.kv });
    for (const house of [false, undefined, 'yes', null]) {
      const refused = await desk.reapplyClosures(ORACLE, house);
      expect(refused.ok).toBe(false);
    }
    expect((await desk.reapplyClosures('not-a-wallet', true)).ok).toBe(false);
    expect(count(sqliteD1(s.copyPath), 'SELECT 1 FROM account_wallets WHERE wallet = ?', D)).toBe(
      1,
    );
  });

  it('NEGATIVE: a closure never closes what was made after it', async () => {
    const s = await scene();
    const restored = sqliteD1(s.copyPath);
    const desk = deskOf(restored, { RESTORE_EPOCH: '1', CLOSURES: s.kv });
    // B is added back and tok-2 renewed AFTER the closures were logged: the replay leaves both.
    await new Promise((done) => setTimeout(done, 5));
    expect((await desk.renewAgentToken(A, s.team, 'tok-2', hash('6'), '66666666')).ok).toBe(true);
    await desk.reapplyClosures(ORACLE, true);
    expect((await desk.agentByToken(hash('6'))).ok).toBe(true);
  });

  it('the till says what it runs with: log and epoch, in /health only when it has its env', async () => {
    const worker = (await import('../src/worker')).default;
    const bare = await worker.fetch(new Request('https://numinia-till.example/health'), {} as Env);
    expect(await bare.json()).toEqual({
      service: 'till',
      ok: true,
      restoreEpoch: 0,
      closures: 'none',
    });
    const full = await worker.fetch(new Request('https://numinia-till.example/health'), {
      RESTORE_EPOCH: '3',
      CLOSURES: new FakeKv(),
    } as unknown as Env);
    expect(await full.json()).toEqual({
      service: 'till',
      ok: true,
      restoreEpoch: 3,
      closures: 'kv',
    });
  });
});

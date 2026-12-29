// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { AccountDesk } from '../src/worker';
import { recovery } from './access-recovery';
import { FakeKv } from './closure-store';
import { migratedTill, sqliteD1, type Shim } from './sqlite-d1';

const a = `0x${'aa'.repeat(20)}`;
const b = `0x${'bb'.repeat(20)}`;
const digest = 'ab'.repeat(32);
const desk = (shim: Shim, epoch: string) =>
  new AccountDesk({} as ExecutionContext, {
    TILL_DB: shim.db,
    RESTORE_EPOCH: epoch,
    CLOSURES: new FakeKv(),
  });
const rows = (shim: Shim) =>
  shim.sqlite.prepare('SELECT * FROM account_blocks ORDER BY wallet_hash').all();

afterEach(() => vi.useRealTimers());

it.each([
  'same',
  'missing',
  'older',
  'divergent',
  'malformed',
  'partial',
  'wrong epoch',
  'rollback',
])(
  'does not reopen on a bad source or failed transaction: %s',
  { timeout: 30_000 },
  async (kind) => {
    const root = mkdtempSync(join(tmpdir(), 'restore-refusal-'));
    const copy = join(root, 'old.sqlite');
    const path = join(root, 'latest.sqlite');
    const live = migratedTill();
    const before = desk(live, '0');
    const now = Math.floor(Date.now() / 1000);
    try {
      await before.setAccountBlock(a, false, b, 'First');
      await before.setAccountBlock(a, true, b, 'Second');
      const old = await before.openDeviceSession(b, 'Phone', now, now + 600);
      live.sqlite.prepare('VACUUM INTO ?').run(copy);
      const restored = sqliteD1(copy);
      try {
        const initial = rows(restored);
        if (kind === 'missing') live.sqlite.exec('DELETE FROM account_blocks');
        if (kind === 'older') live.sqlite.exec('UPDATE account_blocks SET revision=1, blocked=0');
        if (kind === 'divergent') live.sqlite.exec('UPDATE account_blocks SET blocked=0');
        if (kind === 'malformed')
          live.sqlite.prepare('UPDATE account_blocks SET wallet_hash=?').run('z'.repeat(64));
        if (kind === 'rollback' || kind === 'partial')
          await before.setAccountBlock(a, false, b, 'Third');
        live.sqlite.prepare('VACUUM INTO ?').run(path);
        const source = kind === 'same' ? copy : path;
        if (kind === 'malformed') {
          expect(() => recovery('inspect', source)).toThrow('invalid decision');
        } else {
          const proof = recovery('inspect', source);
          if (kind === 'partial') {
            const incomplete = sqliteD1(path);
            incomplete.sqlite.exec('DELETE FROM account_blocks');
            incomplete.sqlite.close();
          }
          if (kind === 'rollback') {
            restored.sqlite.exec(
              `CREATE TRIGGER broken BEFORE UPDATE ON access_recovery BEGIN SELECT RAISE(ABORT,'gate failure'); END`,
            );
          }
          expect(() =>
            recovery('apply', source, copy, kind === 'wrong epoch' ? '2' : '1', proof),
          ).toThrow(kind === 'rollback' ? 'gate failure' : /source|epoch/);
        }
        expect(rows(restored)).toEqual(initial);
        expect(await desk(restored, '0').validDeviceSession(b, old as string)).toBe(true);
        expect(await desk(restored, '1').sessionEpoch(b, true)).toBeNull();
      } finally {
        restored.sqlite.close();
      }
    } finally {
      live.sqlite.close();
      rmSync(root, { force: true, recursive: true });
    }
  },
);

it.each([true, false])(
  'recovers the latest decision (blocked=%s) and fences old challenges',
  { timeout: 30_000 },
  async (blocked) => {
    const root = mkdtempSync(join(tmpdir(), 'restore-access-'));
    const source = join(root, 'current.sqlite');
    const copy = join(root, 'old.sqlite');
    const live = migratedTill();
    const before = desk(live, '0');
    const now = Math.floor(Date.now() / 1000);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now * 1000);
    try {
      const old = await before.openDeviceSession(a, 'Phone', now, now + 3600);
      expect(old).toBeTruthy();
      expect(await before.sessionEpoch(b, true)).toBeTruthy();
      if (!blocked) expect(await before.setAccountBlock(a, true, b, 'Suspended')).toBe(true);
      live.sqlite.prepare('VACUUM INTO ?').run(copy);
      expect(await before.consumeLoginNonce(digest, now + 300)).toBe(true);
      expect(await before.setAccountBlock(a, blocked, b, 'Last decision')).toBe(true);
      if (blocked) {
        await before.requestErasure(a);
        expect((await before.finishErasure(a)).ok).toBe(true);
      }
      const frozen = join(root, 'frozen.sqlite');
      live.sqlite.prepare('VACUUM INTO ?').run(frozen);
      const proof = recovery('inspect', frozen);
      expect(proof).toMatch(/^0:1:[a-f0-9]{64}$/);
      live.sqlite.prepare('VACUUM INTO ?').run(source);
      const restored = sqliteD1(copy);
      const after = desk(restored, '1');
      try {
        expect(rows(restored)).not.toEqual(rows(live));
        expect(await after.consumeLoginNonce(digest, now + 300)).toBe(false);
        const replay = () => recovery('apply', source, copy, '1', proof);
        const started = Math.floor(vi.getRealSystemTime() / 1000);
        expect(replay()).toContain('applied=1');
        expect(rows(restored)).toEqual(rows(live));
        const state = () => restored.sqlite.prepare('SELECT * FROM access_recovery').get();
        const once = state();
        const opens = Number(once?.['opens_at']);
        expect(opens).toBeGreaterThanOrEqual(started + 360);
        expect(replay()).toContain('applied=0');
        expect(state()).toEqual(once);
        expect(rows(restored)).toEqual(rows(live));
        expect(await after.sessionEpoch(b, true)).toBeNull();
        expect(await after.consumeLoginNonce(digest, now + 300)).toBe(false);
        vi.setSystemTime((opens - 1) * 1000);
        expect(await after.openDeviceSession(b, 'Phone', opens - 1, opens + 600)).toBeNull();
        expect(await after.consumeLoginNonce(digest, opens + 299)).toBe(false);
        vi.setSystemTime(opens * 1000);
        expect(await after.consumeLoginNonce(digest, now + 300)).toBe(false);
        expect(await after.consumeLoginNonce(digest, opens + 299)).toBe(false);
        // The store retains a challenge through its last valid millisecond.
        const retention = (issuedMs: number) => Math.floor((issuedMs + 300_000) / 1000) + 1;
        const openingMs = opens * 1000;
        expect(await after.consumeLoginNonce(digest, retention(openingMs - 1))).toBe(false);
        expect(await after.consumeLoginNonce('cd'.repeat(32), retention(openingMs))).toBe(true);
        expect(await after.validDeviceSession(a, old as string)).toBe(false);
        expect(await after.sessionEpoch(b, false)).toBeNull();
        expect(await after.openDeviceSession(b, 'Phone', opens - 1, opens + 600)).toBeNull();
        const signIn = () => after.openDeviceSession(a, 'Phone', opens, opens + 600);
        if (blocked) {
          expect(await signIn()).toBeNull();
          expect(await after.sessionEpoch(a, true)).toBeNull();
          expect(await after.setAccountBlock(a, false, b, 'Lifted')).toBe(true);
        }
        const fresh = await signIn();
        expect(fresh).toBeTruthy();
        vi.setSystemTime(openingMs + 1000);
        expect(await after.consumeLoginNonce('ef'.repeat(32), retention(Date.now()))).toBe(true);
        // A retry never clears a new session or overwrites a subsequent decision.
        if (blocked) expect(replay).toThrow('different decisions');
        else expect(replay()).toContain('applied=0');
        expect(await after.setAccountBlock(a, false, b, 'Repeat')).toBe(true);
        expect(await after.validDeviceSession(a, fresh as string)).toBe(true);
        expect(await after.validDeviceSession(a, old as string)).toBe(false);
        expect(await desk(restored, '2').sessionEpoch(b, true)).toBeNull();
      } finally {
        restored.sqlite.close();
      }
    } finally {
      live.sqlite.close();
      rmSync(root, { force: true, recursive: true });
    }
  },
);

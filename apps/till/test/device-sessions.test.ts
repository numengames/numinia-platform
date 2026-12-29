import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { migratedTill } from './sqlite-d1';

const now = 1_800_000_000;
const digest = 'ab'.repeat(32);
const a = `0x${'aa'.repeat(20)}`;
const b = `0x${'bb'.repeat(20)}`;
const end = now + 12 * 60 * 60;

function scene() {
  const { db, sqlite } = migratedTill();
  const deskAt = (epoch = '0') =>
    new AccountDesk({} as ExecutionContext, {
      TILL_DB: db,
      RESTORE_EPOCH: epoch,
      CLOSURES: new FakeKv(),
    });
  return { desk: deskAt(), deskAt, sqlite };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now * 1000);
});
afterEach(() => {
  vi.useRealTimers();
});

async function open(desk: AccountDesk, wallet = a, device = 'Phone') {
  const sid = await desk.openDeviceSession(wallet, device, now, end);
  expect(sid).toMatch(/^[a-f0-9]{40}$/);
  if (!sid) throw new Error('device session not issued');
  return sid;
}

it('keeps only a digest of the secret and expires at twelve hours without renewal', async () => {
  const { desk, sqlite } = scene();
  const sid = await open(desk);
  const rows = sqlite.prepare('SELECT * FROM device_sessions').all();
  expect(rows).toHaveLength(1);
  expect(JSON.stringify(rows)).not.toContain(sid);
  expect(await desk.validDeviceSession(a, sid)).toBe(true);
  expect(await desk.validDeviceSession(b, sid)).toBe(false);
  expect(await desk.validDeviceSession(a, 'f'.repeat(40))).toBe(false);
  expect(await desk.validDeviceSession(a, '')).toBe(false);
  vi.setSystemTime((end - 1) * 1000);
  expect(await desk.validDeviceSession(a, sid)).toBe(true);
  vi.setSystemTime(end * 1000);
  expect(await desk.validDeviceSession(a, sid)).toBe(false);
  expect(await desk.openDeviceSession(b, 'Laptop', end, end + 1)).toBeTruthy();
  expect(sqlite.prepare('SELECT wallet FROM device_sessions').all()).toEqual([{ wallet: b }]);
});

it('allows general browser and system names, not an address embedded in a label', async () => {
  const { desk } = scene();
  expect((await desk.openDeviceSession(a, `Device ${b}`, now, end)) === null).toBe(true);
  const sid = await open(desk, a, 'Browser • Mobile');
  expect((await desk.listDeviceSessions(a, sid))[0]?.device).toBe('Browser • Mobile');
});

it('refuses invalid lifetimes, identities and non-generic device labels', async () => {
  const { desk, sqlite } = scene();
  for (const [issuedAt, expiresAt] of [
    [now, end + 1],
    [now - 1, end],
    [now + 1, end],
    [now, now],
    [now - 1, now],
    [now - 0.5, now + 1],
    [now, NaN],
  ] as const) {
    expect(await desk.openDeviceSession(a, 'Phone', issuedAt, expiresAt)).toBeNull();
  }
  for (const label of [
    '',
    ' ',
    'x'.repeat(65),
    'Bad\nlabel',
    '192.0.2.1',
    '2001:db8::1',
    'Mozilla/5.0 (Test) AppleWebKit/123',
    '<script>',
  ]) {
    expect(await desk.openDeviceSession(a, label, now, end)).toBeNull();
  }
  expect(await desk.openDeviceSession(a.toUpperCase(), 'Phone', now, end)).toBeNull();
  expect(sqlite.prepare('SELECT * FROM device_sessions').all()).toEqual([]);
});

it('keeps access closed after an epoch bump without independent reconciliation', async () => {
  const { desk, deskAt } = scene();
  const old = await open(desk);
  const legacy = await desk.sessionEpoch(a, true);
  const raised = deskAt('1');
  expect(await raised.validDeviceSession(a, old)).toBe(false);
  expect(await raised.openDeviceSession(a, 'Phone', now, end)).toBeNull();
  expect(await raised.consumeLoginNonce(digest, now + 300)).toBe(false);
  expect(await raised.sessionEpoch(a, true)).toBeNull();
  expect(await raised.sessionEpoch(a, false)).toBeNull();
  expect(await raised.setAccountBlock(a, true, b, 'Denied')).toBe(false);
  expect(await desk.sessionEpoch(a, false)).toBe(legacy);
  expect(await desk.validDeviceSession(a, old)).toBe(true);
  expect(await desk.consumeLoginNonce(digest, now + 300)).toBe(true);
});

it('invalidates devices on completed erasure, even after re-entry', async () => {
  const { desk: restored, deskAt, sqlite } = scene();
  const fresh = await open(restored);
  const other = await open(restored, b);
  await expect(deskAt('bad').validDeviceSession(a, fresh)).rejects.toThrow('RESTORE_EPOCH');
  await expect(deskAt('bad').openDeviceSession(a, 'Phone', now, end)).rejects.toThrow(
    'RESTORE_EPOCH',
  );
  await restored.requestErasure(a);
  expect(await restored.finishErasure(a)).toEqual({ ok: true });
  expect(sqlite.prepare('SELECT wallet FROM device_sessions').all()).toEqual([{ wallet: b }]);
  expect(await open(restored)).not.toBe(fresh);
  expect(await restored.validDeviceSession(a, fresh)).toBe(false);
  expect(await restored.validDeviceSession(b, other)).toBe(true);
});

it('shows only live devices of this wallet, with public handles and one current marker', async () => {
  const { desk, deskAt } = scene();
  const sid = await open(desk);
  const laptop = await open(desk, a, 'Laptop');
  const foreign = await open(desk, b);
  const sessions = await desk.listDeviceSessions(a, sid);
  expect(sessions).toEqual([
    {
      id: expect.stringMatching(/^[a-f0-9]{32}$/),
      device: 'Phone',
      issuedAt: now,
      expiresAt: end,
      current: true,
    },
    {
      id: expect.stringMatching(/^[a-f0-9]{32}$/),
      device: 'Laptop',
      issuedAt: now,
      expiresAt: end,
      current: false,
    },
  ]);
  expect(sessions[0]?.id).not.toBe(sessions[1]?.id);
  expect((await desk.listDeviceSessions(a, laptop))[0]?.id).toBe(sessions[1]?.id);
  expect(await desk.listDeviceSessions(a, foreign)).toEqual([]);
  expect(await desk.listDeviceSessions(a, '')).toEqual([]);
  expect(await deskAt('1').listDeviceSessions(a, sid)).toEqual([]);
  vi.setSystemTime(end * 1000);
  expect(await desk.listDeviceSessions(a, sid)).toEqual([]);
});

it('revokes a single public id once, then others and current, never a foreign wallet', async () => {
  const { desk, deskAt } = scene();
  const sid = await open(desk);
  const laptop = await open(desk, a, 'Laptop');
  const tablet = await open(desk, a, 'Tablet');
  const foreign = await open(desk, b);
  const id = (await desk.listDeviceSessions(a, laptop))[0]?.id;
  if (!id) throw new Error('public id missing');
  expect(await desk.revokeDeviceSession(b, foreign, id)).toBe(false);
  expect(await desk.revokeDeviceSession(a, foreign, 'others')).toBe(false);
  expect(await desk.revokeDeviceSession(a, sid, laptop)).toBe(false);
  expect(await desk.revokeDeviceSession(a, '', 'current')).toBe(false);
  expect(await deskAt('1').revokeDeviceSession(a, sid, id)).toBe(false);
  const results = await Promise.all([desk, deskAt()].map((d) => d.revokeDeviceSession(a, sid, id)));
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await desk.validDeviceSession(a, laptop)).toBe(false);
  expect(await desk.revokeDeviceSession(a, laptop, 'others')).toBe(false);
  expect(await desk.listDeviceSessions(a, laptop)).toEqual([]);
  expect(await desk.validDeviceSession(a, tablet)).toBe(true);
  expect(await desk.revokeDeviceSession(a, sid, 'others')).toBe(true);
  expect(await desk.validDeviceSession(a, tablet)).toBe(false);
  expect(await desk.validDeviceSession(a, sid)).toBe(true);
  expect(await desk.revokeDeviceSession(a, sid, 'current')).toBe(true);
  expect(await desk.validDeviceSession(a, sid)).toBe(false);
  expect(await desk.validDeviceSession(b, foreign)).toBe(true);
});

it('does not let an expired device remove an active one', async () => {
  const { desk } = scene();
  const sid = await open(desk);
  const short = await desk.openDeviceSession(a, 'Tablet', now, now + 1);
  if (!short) throw new Error('device session not issued');
  vi.setSystemTime((now + 1) * 1000);
  expect(await desk.revokeDeviceSession(a, short, 'others')).toBe(false);
  expect(await desk.listDeviceSessions(a, sid)).toHaveLength(1);
});

it('blocks all devices and legacy sessions, never bringing one back on unblock', async () => {
  const { desk, deskAt, sqlite } = scene();
  const legacy = await desk.sessionEpoch(a, true);
  const phone = await open(desk);
  const laptop = await open(desk);
  const foreign = await open(desk, b);
  const [concurrent, blocked] = await Promise.all([
    desk.openDeviceSession(a, 'Tablet', now, end),
    deskAt().setAccountBlock(a, true, b, ' Suspended '),
  ]);
  expect(blocked).toBe(true);
  expect(sqlite.prepare('SELECT wallet FROM device_sessions').all()).toEqual([{ wallet: b }]);
  expect(sqlite.prepare('SELECT blocked,reason,changed_at FROM account_blocks').get()).toEqual({
    blocked: 1,
    reason: 'Suspended',
    changed_at: now,
  });
  expect(await desk.setAccountBlock(a, true, b, 'Suspended')).toBe(true);
  expect(await desk.validDeviceSession(a, phone)).toBe(false);
  expect(await desk.listDeviceSessions(a, laptop)).toEqual([]);
  expect(await desk.sessionEpoch(a, true)).toBeNull();
  expect(await desk.sessionEpoch(a, false)).toBeNull();
  expect(await desk.openDeviceSession(a, 'Phone', now, end)).toBeNull();
  expect(await deskAt('1').openDeviceSession(a, 'Phone', now, end)).toBeNull();
  expect(await desk.setAccountBlock(a, false, b, 'Reinstated')).toBe(true);
  for (const sid of [phone, laptop, concurrent]) {
    if (sid) expect(await desk.validDeviceSession(a, sid)).toBe(false);
  }
  expect(await desk.sessionEpoch(a, true)).not.toBe(legacy);
  const fresh = await open(desk);
  expect(await desk.setAccountBlock(a, false, b, 'Reinstated')).toBe(true);
  // Seconds can tie: recovery must be able to distinguish all four decisions.
  expect(sqlite.prepare('SELECT * FROM account_blocks').get()).toMatchObject({ revision: 4 });
  expect(await desk.validDeviceSession(a, fresh)).toBe(true);
  expect(await desk.validDeviceSession(b, foreign)).toBe(true);
});

it('rejects invalid block requests without changing access', async () => {
  const { desk } = scene();
  const sid = await open(desk);
  for (const reason of ['', '   ', 'x'.repeat(301), 'bad\0reason']) {
    expect(await desk.setAccountBlock(a, true, b, reason)).toBe(false);
  }
  expect(await desk.setAccountBlock(a, true, a, 'Self')).toBe(false);
  expect(await desk.setAccountBlock(a, true, 'invalid', 'Bad actor')).toBe(false);
  expect(await desk.setAccountBlock('invalid', true, b, 'Bad target')).toBe(false);
  expect(await desk.setAccountBlock(a, 'false' as unknown as boolean, b, 'Bad flag')).toBe(false);
  expect(await desk.validDeviceSession(a, sid)).toBe(true);
  expect(await desk.setAccountBlock(a, true, b, 'x'.repeat(300))).toBe(true);
  expect(await desk.setAccountBlock(a, false, b, ' ')).toBe(false);
  expect(await desk.openDeviceSession(a, 'Tablet', now, end)).toBeNull();
});

it('rolls back a block if any session cannot be revoked', async () => {
  const { desk, sqlite } = scene();
  const sid = await open(desk);
  const legacy = await desk.sessionEpoch(a, true);
  sqlite.exec(
    `CREATE TRIGGER broken BEFORE DELETE ON device_sessions BEGIN SELECT RAISE(ABORT,'cannot revoke'); END`,
  );
  await expect(desk.setAccountBlock(a, true, b, 'Suspended')).rejects.toThrow('cannot revoke');
  expect(await desk.validDeviceSession(a, sid)).toBe(true);
  expect(await desk.sessionEpoch(a, false)).toBe(legacy);
  expect(await open(desk)).not.toBe(sid);
});

it('preserves the restriction through erasure without keeping literal wallets', async () => {
  const { desk, sqlite } = scene();
  await desk.requestErasure(a);
  expect(await desk.setAccountBlock(a, true, b, `Suspended ${a}`)).toBe(true);
  expect((await desk.finishErasure(a)).ok).toBe(true);
  const record = JSON.stringify(sqlite.prepare('SELECT * FROM account_blocks').all());
  expect(record).not.toContain(a);
  expect(record).not.toContain(b);
  expect(await desk.openDeviceSession(a, 'Tablet', now, end)).toBeNull();
  expect(await desk.setAccountBlock(a, false, b, 'Reinstated')).toBe(true);
  await open(desk);
});

it('consumes a login digest once across desks and never shortens its lifetime on replay', async () => {
  const { desk, deskAt, sqlite } = scene();
  const results = await Promise.all(
    Array.from({ length: 8 }, () => deskAt().consumeLoginNonce(digest, now + 60)),
  );
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await desk.consumeLoginNonce(digest, now + 1)).toBe(false);
  vi.setSystemTime((now + 59) * 1000);
  expect(await desk.consumeLoginNonce(digest, now + 60)).toBe(false);
  expect(sqlite.prepare('SELECT * FROM login_nonces').all()).toEqual([
    { digest, expires_at: now + 60 },
  ]);
  vi.setSystemTime((now + 60) * 1000);
  expect(await desk.consumeLoginNonce(digest, now + 60)).toBe(false);
  expect(await desk.consumeLoginNonce('cd'.repeat(32), now + 120)).toBe(true);
  expect(sqlite.prepare('SELECT digest FROM login_nonces').all()).toEqual([
    { digest: 'cd'.repeat(32) },
  ]);
});

it('refuses malformed or expired nonce claims without writing', async () => {
  const { desk, sqlite } = scene();
  for (const bad of ['', digest.slice(1), digest.toUpperCase(), 'z'.repeat(64)]) {
    expect(await desk.consumeLoginNonce(bad, now + 60)).toBe(false);
  }
  for (const expiresAt of [now, now - 1, now + 0.5, Infinity, NaN]) {
    expect(await desk.consumeLoginNonce(digest, expiresAt)).toBe(false);
  }
  expect(sqlite.prepare('SELECT * FROM login_nonces').all()).toEqual([]);
});

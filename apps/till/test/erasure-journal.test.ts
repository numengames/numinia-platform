import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { kvClosureLog, sha256Hex, type ClosureStore } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { migratedTill, sqliteD1, type Shim } from './sqlite-d1';

const a = `0x${'aa'.repeat(20)}`;
const b = `0x${'bb'.repeat(20)}`;
const start = Date.parse('2030-01-02T03:04:05.000Z');
const desk = (shim: Shim, kv?: ClosureStore) =>
  new AccountDesk({} as ExecutionContext, { TILL_DB: shim.db, ...(kv ? { CLOSURES: kv } : {}) });
const rows = (shim: Shim, table: string) => shim.sqlite.prepare(`SELECT * FROM ${table}`).all();
const restart = (shim: Shim) => {
  const next = sqliteD1();
  next.sqlite.deserialize(shim.sqlite.serialize());
  return next;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(start);
});
afterEach(() => vi.useRealTimers());

it('leaves the request pending if the journal is not bound', async () => {
  const shim = migratedTill();
  const api = desk(shim);
  await desk(shim, new FakeKv()).requestErasure(a);
  expect(await api.finishErasure(a)).toEqual({ ok: false });
  expect(rows(shim, 'personal_erasure_requests')).toHaveLength(1);
  expect(await desk(shim, new FakeKv()).finishErasure(a)).toEqual({ ok: true });
});

it.each(['before', 'after', 'discarded'])(
  'recovers a write failure (%s) without closing a later registration',
  async (failure) => {
    const kv = new FakeKv();
    const old = migratedTill();
    const api = desk(old, kv);
    await api.overview(a);
    await api.requestErasure(a);
    vi.setSystemTime(start + 1000);
    const cutoff = new Date().toISOString();
    const fault = vi.spyOn(kv, 'put').mockImplementationOnce(async (key, _value, options) => {
      if (failure === 'discarded') return;
      if (failure === 'after') kv.entries.set(key, options.metadata);
      throw new Error('injected outage');
    });
    await expect(api.finishErasure(a)).rejects.toThrow(
      failure === 'discarded' ? 'unconfirmed' : 'injected outage',
    );
    expect(fault).toHaveBeenCalledOnce();
    expect(kv.entries.size).toBe(failure === 'after' ? 1 : 0);
    expect(rows(old, 'account_wallets')).toEqual([]);
    vi.setSystemTime(start + 2000);
    await api.signedIn(a);
    await api.overview(a);
    await api.setProfile(a, { name: 'Returned', avatar: null });
    const generation = await api.sessionEpoch(a, true);
    const now = Date.now() / 1000;
    const sid = await api.openDeviceSession(a, 'New', now, now + 60);
    const before = await api.personalData(a);
    const copy = restart(old);
    const next = desk(copy, kv);
    vi.setSystemTime(start + 3000);
    if (failure !== 'after')
      await expect(next.reapplyClosures(b, true)).rejects.toThrow('unconfirmed');
    expect(await next.finishErasure(a)).toEqual({ ok: true });
    expect(await next.finishErasure(a)).toEqual({ ok: false });
    expect(fault).toHaveBeenCalledTimes(failure === 'after' ? 1 : 2);
    expect(await kvClosureLog(kv).list()).toEqual([
      { kind: 'erasure', walletHash: await sha256Hex(a), at: cutoff },
    ]);
    expect(await next.reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 0 });
    expect(await next.personalData(a)).toEqual(before);
    expect(await next.sessionEpoch(a, false)).toBe(generation);
    expect(await next.validDeviceSession(a, sid as string)).toBe(true);
    expect(rows(copy, 'erasure_outbox')).toEqual([]);
  },
);

it('publishes nothing on last-owner refusal or a late SQL abort', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  const puts = vi.spyOn(kv, 'put');
  expect((await api.createTeam(a, 'Test')).ok).toBe(true);
  await api.requestErasure(a);
  await expect(api.finishErasure(a)).rejects.toThrow('owner');
  await api.requestErasure(b);
  shim.sqlite.exec(
    "CREATE TRIGGER stop BEFORE DELETE ON personal_erasure_requests BEGIN SELECT RAISE(ABORT,'late'); END",
  );
  await expect(api.finishErasure(b)).rejects.toThrow('late');
  expect(puts).not.toHaveBeenCalled();
  expect(rows(shim, 'personal_erasure_requests')).toHaveLength(2);
  expect(rows(shim, 'team_members')).toMatchObject([{ wallet: a, owner: 1 }]);
});

it('retries an interrupted acknowledgement without writing again or consuming a second request', async () => {
  const kv = new FakeKv();
  const puts = vi.spyOn(kv, 'put');
  const shim = migratedTill();
  const api = desk(shim, kv);
  await api.requestErasure(a);
  shim.sqlite.exec(
    "CREATE TRIGGER stop BEFORE DELETE ON erasure_outbox BEGIN SELECT RAISE(ABORT,'ack failed'); END",
  );
  await expect(api.finishErasure(a)).rejects.toThrow('ack failed');
  expect(rows(shim, 'erasure_outbox')).toEqual([
    { wallet_hash: await sha256Hex(a), at: new Date().toISOString() },
  ]);
  shim.sqlite.exec('DROP TRIGGER stop');
  vi.setSystemTime(start + 5000);
  await api.overview(a);
  await api.requestErasure(a);
  const next = restart(shim);
  const consumer = desk(next, kv);
  expect(await consumer.finishErasure(a)).toEqual({ ok: false });
  expect(rows(next, 'personal_erasure_requests')).toHaveLength(1);
  expect(rows(next, 'account_wallets')).toHaveLength(1);
  expect(puts).toHaveBeenCalledOnce();
  expect(await consumer.finishErasure(a)).toEqual({ ok: true });
  expect(rows(next, 'account_wallets')).toEqual([]);
  expect(rows(next, 'personal_erasure_requests')).toEqual([]);
  expect(await kvClosureLog(kv).list()).toHaveLength(2);
});

it('does not destroy a later invitation while replaying an older book', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  await api.overview(a);
  const log = kvClosureLog(kv);
  await log.record({
    kind: 'erasure',
    walletHash: await sha256Hex(a),
    at: new Date().toISOString(),
  });
  vi.setSystemTime(start + 5000);
  expect((await api.inviteOwner(a, true, 'club-new', 'Current')).ok).toBe(true);
  const before = rows(shim, 'community_invitations');
  await expect(api.reapplyClosures(b, true)).rejects.toThrow('mixed erasure history');
  expect(rows(shim, 'community_invitations')).toEqual(before);
  expect(rows(shim, 'personal_erasure_requests')).toEqual([]);
  expect(rows(shim, 'account_wallets')).toHaveLength(1);
  // The newer closure covers the invitation too, regardless of storage order.
  await log.record({
    kind: 'erasure',
    walletHash: await sha256Hex(a),
    at: new Date().toISOString(),
  });
  expect(await api.reapplyClosures(b, true)).toEqual({ ok: true, read: 2, applied: 1 });
  expect(rows(shim, 'community_invitations')).toEqual([]);
  expect(rows(shim, 'account_wallets')).toEqual([]);
});

it('refuses a closure when a later journal page is unreadable', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  const log = kvClosureLog(kv);
  await api.signedIn(a);
  for (const who of [a, b])
    await log.record({
      kind: 'erasure',
      walletHash: await sha256Hex(who),
      at: new Date().toISOString(),
    });
  kv.entries.set('closure:zzz', null);
  await expect(api.reapplyClosures(b, true)).rejects.toThrow('unreadable');
  expect(rows(shim, 'wallet_sign_ins')).toHaveLength(1);
  await api.requestErasure(a);
  await expect(api.finishErasure(a)).rejects.toThrow('unreadable');
  expect(rows(shim, 'erasure_outbox')).toHaveLength(1);
  kv.entries.delete('closure:zzz');
  expect(await api.finishErasure(a)).toEqual({ ok: true });
});

it('does not silently succeed when a profile survives replay', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  await api.setProfile(a, { name: 'Old', avatar: null });
  const copy = restart(shim);
  await api.requestErasure(a);
  expect(await api.finishErasure(a)).toEqual({ ok: true });
  copy.sqlite.exec(
    'CREATE TRIGGER stop BEFORE DELETE ON wallet_profiles BEGIN SELECT RAISE(IGNORE); END',
  );
  const restored = desk(copy, kv);
  await expect(restored.reapplyClosures(b, true)).rejects.toThrow('incomplete erasure replay');
  copy.sqlite.exec('DROP TRIGGER stop');
  const result = await Promise.all([
    restored.reapplyClosures(b, true),
    desk(copy, kv).reapplyClosures(b, true),
  ]);
  expect(result).toEqual(
    expect.arrayContaining([
      { ok: true, read: 1, applied: 0 },
      { ok: true, read: 1, applied: 1 },
    ]),
  );
  expect(rows(copy, 'wallet_profiles')).toEqual([]);
});

it('replays a confirmed erasure for a member with no personal book without touching the owner', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  const team = await api.createTeam(b, 'Test');
  if (!team.ok) throw new Error('test team');
  expect((await api.setMember(b, team.account.id, a, 'member')).ok).toBe(true);
  await api.signedIn(a);
  const copy = restart(shim);
  const owner = rows(copy, 'team_members').find((row) => row['wallet'] === b);
  expect(owner).toMatchObject({ owner: 1 });
  expect(rows(copy, 'account_wallets').filter((row) => row['wallet'] === a)).toEqual([]);
  await api.requestErasure(a);
  expect(await api.finishErasure(a)).toEqual({ ok: true });
  expect(await desk(copy, kv).reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 1 });
  expect(rows(copy, 'team_members')).toEqual([owner]);
  expect(rows(copy, 'team_member_roles').filter((row) => row['wallet'] === a)).toEqual([]);
  expect(await desk(copy, kv).reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 0 });
});

it('stops replay before removing the only owner in a stale copy', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  expect((await api.createTeam(a, 'Test')).ok).toBe(true);
  await api.signedIn(a);
  await kvClosureLog(kv).record({
    kind: 'erasure',
    walletHash: await sha256Hex(a),
    at: new Date().toISOString(),
  });
  await expect(api.reapplyClosures(b, true)).rejects.toThrow('owner');
  expect(rows(shim, 'team_members')).toMatchObject([{ wallet: a, owner: 1 }]);
  expect(rows(shim, 'wallet_sign_ins')).toHaveLength(1);
  expect(rows(shim, 'personal_erasure_requests')).toEqual([]);
  expect(rows(shim, 'erasure_outbox')).toEqual([]);
});

it('reconciles an interrupted snapshot only after its exact external closure is available', async () => {
  const kv = new FakeKv();
  const live = migratedTill();
  const api = desk(live, kv);
  await api.requestErasure(a);
  const puts = vi.spyOn(kv, 'put').mockRejectedValueOnce(new Error('offline'));
  await expect(api.finishErasure(a)).rejects.toThrow('offline');
  const copy = restart(live);
  const recovered = desk(copy, kv);
  vi.setSystemTime(start + 3000);
  await recovered.signedIn(a);
  await expect(recovered.reapplyClosures(b, true)).rejects.toThrow('unconfirmed');
  expect(rows(copy, 'erasure_outbox')).toHaveLength(1);
  expect(await api.finishErasure(a)).toEqual({ ok: true });
  expect(await recovered.reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 0 });
  const final = restart(copy);
  expect(rows(final, 'erasure_outbox')).toEqual([]);
  expect(rows(final, 'wallet_sign_ins')).toHaveLength(1);
  expect(await desk(final, kv).reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 0 });
  expect(puts).toHaveBeenCalledTimes(2);
});

it('rolls back a silently skipped local deletion before publication', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  await api.requestErasure(a);
  await api.signedIn(a);
  shim.sqlite.exec(
    'CREATE TRIGGER stop BEFORE DELETE ON wallet_sign_ins BEGIN SELECT RAISE(IGNORE); END',
  );
  await expect(api.finishErasure(a)).rejects.toThrow('incomplete personal erasure');
  expect(kv.entries.size).toBe(0);
  expect(rows(shim, 'personal_erasure_requests')).toHaveLength(1);
  expect(rows(shim, 'erasure_outbox')).toEqual([]);
  shim.sqlite.exec('DROP TRIGGER stop');
  expect(await api.finishErasure(a)).toEqual({ ok: true });
  expect(rows(shim, 'wallet_sign_ins')).toEqual([]);
});

it.each(['request', 'invitation'])(
  'does not restore an unlinked %s alongside a deleted profile',
  async (kind) => {
    const kv = new FakeKv();
    const live = migratedTill();
    const api = desk(live, kv);
    await api.setProfile(a, { name: 'Old', avatar: null });
    if (kind === 'request') {
      expect((await api.requestCommunity(a, 'club-old', 'join', 'Old note')).ok).toBe(true);
    } else {
      expect((await api.inviteOwner(a, true, 'club-old', 'Club')).ok).toBe(true);
    }
    expect((await api.requestCommunity(b, 'club-peer', 'join', 'Peer note')).ok).toBe(true);
    const peer = await api.personalData(b);
    expect(rows(live, 'account_wallets').filter((row) => row['wallet'] === a)).toEqual([]);
    const copy = restart(live);
    await api.requestErasure(a);
    expect(await api.finishErasure(a)).toEqual({ ok: true });
    const restored = desk(copy, kv);
    expect(await restored.reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 1 });
    expect(await restored.personalData(a)).toEqual(await api.personalData(a));
    expect(await restored.personalData(b)).toEqual(peer);
    expect(await restored.reapplyClosures(b, true)).toEqual({ ok: true, read: 1, applied: 0 });
  },
);

function latch() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, resolve: release };
}

it('does not let a delayed delivery overwrite the next erasure of the same identity', async () => {
  const kv = new FakeKv();
  const shim = migratedTill();
  const api = desk(shim, kv);
  await api.requestErasure(a);
  const entered = latch();
  const release = latch();
  vi.spyOn(kv, 'put').mockImplementationOnce(async (key, _value, options) => {
    entered.resolve();
    await release.promise;
    kv.entries.set(key, options.metadata);
  });
  const delayed = api.finishErasure(a);
  await entered.promise;
  const retry = await desk(shim, kv).finishErasure(a);
  vi.setSystemTime(start + 2000);
  await api.signedIn(a);
  const previous = restart(shim);
  await api.requestErasure(a);
  const second = await api.finishErasure(a);
  release.resolve();
  await delayed;
  expect(retry.ok && second.ok).toBe(true);
  const restored = desk(previous, kv);
  expect(await restored.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 1 });
  expect(rows(previous, 'wallet_sign_ins')).toEqual([]);
  expect(await restored.reapplyClosures(b, true)).toMatchObject({ ok: true, applied: 0 });
});

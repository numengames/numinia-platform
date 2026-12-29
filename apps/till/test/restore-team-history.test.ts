import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { closureKey, kvClosureLog, sha256Hex, type ClosureStore } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { migratedTill, sqliteD1, type Shim } from './sqlite-d1';

const former = `0x${'a1'.repeat(20)}`;
const owner = `0x${'b2'.repeat(20)}`;
const peer = `0x${'c3'.repeat(20)}`;
const cutoff = '2032-02-29T23:59:59.999Z';
const time = (ms: number) => new Date(Date.parse(cutoff) + ms);
const desk = (shim: Shim, journal: ClosureStore) =>
  new AccountDesk({} as ExecutionContext, { TILL_DB: shim.db, CLOSURES: journal });
const rows = (shim: Shim) => shim.sqlite.prepare('SELECT * FROM team_log ORDER BY seq').all();
const exported = async (api: AccountDesk, wallet: string) => {
  const data = await api.personalData(wallet);
  if (!data.ok) throw new Error('export failed');
  return data.tables;
};
const ordered = (keys: { name: string; metadata: unknown }[]): ClosureStore => ({
  list: async () => ({ keys, list_complete: true }),
  put: async () => {
    throw new Error('unexpected journal write');
  },
});
const mixed = { ok: false, problems: ['mixed erasure history'] };
const record = async (journal: FakeKv) =>
  kvClosureLog(journal).record({
    kind: 'erasure',
    walletHash: await sha256Hex(former),
    at: cutoff,
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(time(-10));
});
afterEach(() => vi.useRealTimers());

async function scene() {
  const live = migratedTill();
  const journal = new FakeKv();
  const api = desk(live, journal);
  await api.signedIn(owner);
  const team = await api.createTeam(owner, 'Test');
  if (!team.ok) throw new Error('team missing');
  const id = team.account.id;
  const add = (ms: number, actor: string, subject: string, detail: string | null) =>
    live.sqlite
      .prepare(
        `INSERT INTO team_log(account_id,at,actor,as_house,act,subject,detail)
    VALUES(?,?,?,0,'member-added',?,?)`,
      )
      .run(id, time(ms).toISOString(), actor, subject, detail);
  return { live, journal, api, id, add };
}

it.each(['before', 'after'])('restores a copy %s removal in both journal orders', async (when) => {
  const { live, journal, api, id } = await scene();
  vi.setSystemTime(time(-2));
  expect((await api.setMember(owner, id, former, 'member')).ok).toBe(true);
  const before = live.sqlite.serialize();
  vi.setSystemTime(time(-1));
  expect((await api.removeMember(owner, id, former)).ok).toBe(true);
  const snapshot = when === 'before' ? before : live.sqlite.serialize();
  vi.setSystemTime(time(0));
  expect((await api.requestErasure(former)).ok).toBe(true);
  expect((await api.finishErasure(former)).ok).toBe(true);
  const reference = await exported(api, former);
  expect(Object.values(reference).flat()).toEqual([]);
  const keys = [...journal.entries].map(([name, metadata]) => ({ name, metadata }));
  expect(keys).toHaveLength(2);
  for (const order of [keys, [...keys].reverse()]) {
    const copy = sqliteD1();
    copy.sqlite.deserialize(snapshot);
    const restored = desk(copy, ordered(order));
    const savedOwner = await exported(restored, owner);
    const original = rows(copy);
    expect(original.filter((row) => row['subject'] === former)).toHaveLength(
      when === 'before' ? 1 : 2,
    );
    expect((await restored.reapplyClosures(owner, true)).ok).toBe(true);
    expect(rows(copy)).toEqual(
      original.map((row) =>
        row['subject'] === former ? { ...row, subject: null, detail: null } : row,
      ),
    );
    expect(await exported(restored, former)).toEqual(reference);
    expect(await exported(restored, owner)).toEqual(savedOwner);
    const frozen = copy.sqlite.serialize();
    expect(await restored.reapplyClosures(owner, true)).toEqual({ ok: true, read: 2, applied: 0 });
    expect(Buffer.compare(copy.sqlite.serialize(), frozen)).toBe(0);
    expect(await exported(restored, former)).toEqual(reference);
    copy.sqlite.close();
  }
});

it.each([-1, 0, 1])('uses the inclusive cutoff for a log-only identity at %i ms', async (delta) => {
  const { live, journal, api, add } = await scene();
  add(delta, owner, former, null);
  add(delta, former, owner, null);
  add(delta, owner, owner, JSON.stringify({ ref: former.toUpperCase() }));
  const original = rows(live);
  const savedOwner = await exported(api, owner);
  const before = await exported(api, former);
  expect(before['team_log']).toHaveLength(2);
  await record(journal);
  const apply = () => api.reapplyClosures(owner, true);
  expect(await apply()).toEqual({ ok: true, read: 1, applied: Number(delta <= 0) });
  const saved = rows(live);
  if (delta <= 0) {
    expect(saved).toEqual([
      original[0],
      { ...original[1], subject: null },
      { ...original[2], actor: expect.stringMatching(/^0x[0-9a-f]{40}$/) },
      { ...original[3], detail: null },
    ]);
    expect(JSON.stringify(saved).toLowerCase()).not.toContain(former);
    expect((await exported(api, former))['team_log']).toEqual([]);
  } else {
    expect(saved).toEqual(original);
    expect(await exported(api, former)).toEqual(before);
  }
  expect(await exported(api, owner)).toEqual(savedOwner);
  const frozen = live.sqlite.serialize();
  expect(await apply()).toEqual({ ok: true, read: 1, applied: 0 });
  expect(Buffer.compare(live.sqlite.serialize(), frozen)).toBe(0);
});

it.each([
  'actor',
  'subject',
  'detail',
  'book',
  'request',
  'added_by',
  'team creator',
  'agent creator',
])('refuses a mixed %s before replaying even the first journal entry', async (kind) => {
  const { live, api, id, add } = await scene();
  await api.signedIn(peer);
  expect((await api.setMember(owner, id, former, 'member')).ok).toBe(true);
  if (kind !== 'request') expect((await api.requestErasure(former)).ok).toBe(true);
  await api.signedIn(former);
  const walletHash = await sha256Hex(former);
  const closures = [
    { kind: 'member-removed', accountId: id, walletHash, at: cutoff },
    { kind: 'erasure', walletHash: await sha256Hex(peer), at: cutoff },
    { kind: 'erasure', walletHash, at: cutoff },
  ] as const;
  const keys = closures.map((metadata) => ({ name: closureKey(metadata), metadata }));
  vi.setSystemTime(time(1));
  const later = time(1).toISOString();
  if (kind === 'book') await api.overview(former);
  else if (kind === 'request') await api.requestErasure(former);
  else if (kind === 'added_by')
    live.sqlite
      .prepare(
        `INSERT INTO team_members(account_id,wallet,role,added_by,added_at)
        VALUES(?,?,'member',?,?)`,
      )
      .run(id, peer, former, later);
  else if (kind === 'team creator')
    live.sqlite
      .prepare('UPDATE team_profiles SET created_by=?,created_at=? WHERE account_id=?')
      .run(former, later, id);
  else if (kind === 'agent creator')
    live.sqlite
      .prepare(
        `INSERT INTO team_agents(account_id,agent_id,name,auth_kind,responsible_wallet,created_by,created_at,updated_at)
        VALUES(?,'test','Test','token',?,?,?,?)`,
      )
      .run(id, owner, former, later, later);
  else
    add(
      1,
      kind === 'actor' ? former : owner,
      kind === 'subject' ? `member:${former.toUpperCase()}` : owner,
      kind === 'detail' ? JSON.stringify({ ref: former.toUpperCase() }) : null,
    );
  const before = live.sqlite.serialize();
  const exports = await Promise.all([former, peer, owner].map((w) => exported(api, w)));
  for (const order of [keys, [...keys].reverse()]) {
    const restored = desk(live, ordered(order));
    expect(await restored.reapplyClosures(owner, true)).toEqual(mixed);
    expect(Buffer.compare(live.sqlite.serialize(), before)).toBe(0);
    expect(await Promise.all([former, peer, owner].map((w) => exported(restored, w)))).toEqual(
      exports,
    );
  }
});

it('keeps a later action and an old request intact even with no old team rows', async () => {
  const { live, journal, api, id } = await scene();
  await api.requestErasure(former);
  await record(journal);
  vi.setSystemTime(time(1));
  await api.signedIn(former);
  expect((await api.setMember(owner, id, former, 'member')).ok).toBe(true);
  expect((await api.removeMember(owner, id, former)).ok).toBe(true);
  const before = live.sqlite.serialize();
  const saved = await exported(api, former);
  expect(saved['team_log']).toHaveLength(2);
  expect(saved['personal_erasure_requests']).toHaveLength(1);
  for (let i = 0; i < 2; i++) {
    expect(await api.reapplyClosures(owner, true)).toEqual(mixed);
    expect(Buffer.compare(live.sqlite.serialize(), before)).toBe(0);
    expect(await exported(api, former)).toEqual(saved);
  }
});

it.each(['skipped redaction', 'later row after preflight'])(
  'rolls back the batch on %s',
  async (fault) => {
    const { live, api, add, journal } = await scene();
    await api.signedIn(former);
    const detail = JSON.stringify([owner, former.toUpperCase()]);
    add(0, owner, owner, detail);
    await record(journal);
    let before = live.sqlite.serialize();
    if (fault === 'skipped redaction') {
      live.sqlite.exec(
        `CREATE TRIGGER skip BEFORE UPDATE ON team_log BEGIN SELECT RAISE(IGNORE); END`,
      );
      before = live.sqlite.serialize();
    } else {
      const batch = live.db.batch.bind(live.db);
      vi.spyOn(live.db, 'batch').mockImplementationOnce((steps) => {
        add(1, owner, owner, detail);
        before = live.sqlite.serialize();
        return batch(steps);
      });
    }
    await expect(api.reapplyClosures(owner, true)).rejects.toThrow('incomplete erasure replay');
    expect(Buffer.compare(live.sqlite.serialize(), before)).toBe(0);
    expect((await exported(api, former))['wallet_sign_ins']).toHaveLength(1);
  },
);

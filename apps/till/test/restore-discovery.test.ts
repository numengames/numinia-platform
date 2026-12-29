import { afterEach, expect, it, vi } from 'vitest';
import { RELEASE_ENGINE } from '../src/lib/fleet-release';
import { closureKey, sha256Hex } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { migratedTill, seedTeam, sqliteD1, type Shim } from './sqlite-d1';

const a = `0x${'a1'.repeat(20)}`;
const b = `0x${'b2'.repeat(20)}`;
const c = `0x${'c3'.repeat(20)}`;
const cut = '2032-02-29T23:59:59.999Z';
const at = (delta: number) => new Date(Date.parse(cut) + delta).toISOString();
const mixed = { ok: false, problems: ['mixed erasure history'] };
async function record(wallet: string, time: string) {
  const metadata = { kind: 'erasure', walletHash: await sha256Hex(wallet), at: time } as const;
  return { name: closureKey(metadata), metadata };
}
async function desk(s: Shim, reverse = false, journal = [record(a, cut), record(b, at(10))]) {
  const keys = await Promise.all(journal);
  if (reverse) keys.reverse();
  return deskWithKeys(s, keys);
}
function deskWithKeys(s: Shim, keys: Awaited<ReturnType<typeof record>>[]) {
  return new AccountDesk({} as ExecutionContext, {
    TILL_DB: s.db,
    CLOSURES: {
      list: async () => ({ keys, list_complete: true }),
      put: async () => {
        throw new Error('unexpected journal write');
      },
    },
  });
}
const world = (s: Shim, id: string, wallet: string, ms: number) =>
  s.sqlite.prepare('INSERT INTO world_names VALUES (?,?,?,?)').run(id, id, wallet, at(ms));
const exportsOf = (api: AccountDesk) => Promise.all([a, b, c].map((w) => api.personalData(w)));
afterEach(() => vi.restoreAllMocks());

it.each([-1, 0, 1])(
  'discovers a lone author at %i ms using only its own journal cutoff',
  async (ms) => {
    for (const reverse of [false, true]) {
      const s = migratedTill();
      world(s, 'first', a, ms);
      world(s, 'second', b, 10);
      world(s, 'witness', c, -2);
      const api = await desk(s, reverse);
      const before = await exportsOf(api);
      for (const applied of [ms > 0 ? 1 : 2, 0]) {
        const bytes = s.sqlite.serialize();
        const result = await api.reapplyClosures(c, true);
        const rows = s.sqlite.prepare('SELECT * FROM world_names ORDER BY world_id').all();
        expect(rows).toEqual([
          {
            world_id: 'first',
            name: 'first',
            renamed_by: ms > 0 ? a : expect.not.stringMatching(a),
            renamed_at: at(ms),
          },
          {
            world_id: 'second',
            name: 'second',
            renamed_by: expect.not.stringMatching(b),
            renamed_at: at(10),
          },
          { world_id: 'witness', name: 'witness', renamed_by: c, renamed_at: at(-2) },
        ]);
        expect(result).toEqual({ ok: true, read: 2, applied });
        const after = await exportsOf(api);
        expect(after[0]).toMatchObject({
          ok: true,
          tables: { world_names: ms > 0 ? [{ world_id: 'first', renamed_at: at(ms) }] : [] },
        });
        expect(after[1]).toMatchObject({ ok: true, tables: { world_names: [] } });
        expect(after[2]).toEqual(before[2]);
        if (!applied) expect(Buffer.compare(s.sqlite.serialize(), bytes)).toBe(0);
      }
      s.sqlite.close();
    }
  },
);

it.each(['by', 'reason'])(
  'finds an embedded adjustment reference in %s without a personal book',
  async (field) => {
    const s = migratedTill();
    seedTeam(s.sqlite, 'group', 'Group', c);
    const mention = `peer ${c} then ${a.toUpperCase()}`;
    const insert = s.sqlite.prepare(
      `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,"by",reason) VALUES (?,'group','adjustment',31,?,?,?)`,
    );
    insert.run('one', cut, field === 'by' ? mention : c, field === 'reason' ? mention : 'note');
    insert.run('two', at(1), c, 'other');
    const api = await desk(s);
    const other = await api.personalData(c);
    for (const applied of [1, 0]) {
      expect(await api.reapplyClosures(c, true)).toEqual({ ok: true, read: 2, applied });
      expect(
        s.sqlite.prepare('SELECT id,"by",reason,amount_cents FROM ledger_lines ORDER BY id').all(),
      ).toEqual([
        { id: 'one', by: 'redacted', reason: 'redacted', amount_cents: 31 },
        { id: 'two', by: c, reason: 'other', amount_cents: 31 },
      ]);
      expect(await api.personalData(c)).toEqual(other);
    }
    s.sqlite.close();
  },
);

const hex = (text: string) => Buffer.from(text).toString('hex').toUpperCase();

it.each(['by', 'reason'])(
  'scans the complete %s of an adjustment without joining across NUL',
  async (field) => {
    const s = migratedTill();
    seedTeam(s.sqlite, 'group', 'Group', c);
    const insert = s.sqlite.prepare(
      `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,"by",reason) VALUES (?,'group','adjustment',31,?,?,?)`,
    );
    const mention = `雪0x? ${c}\u0000🪷\u0000${a.toUpperCase()}\u0000end`;
    const split = `${b.slice(0, 20)}\u0000${b.slice(20)}`;
    insert.run('old', cut, field === 'by' ? mention : c, field === 'reason' ? mention : 'note');
    insert.run('split', cut, c, split);
    insert.run('later', at(11), c, `new\u0000${b}`);
    const lines = s.sqlite.prepare(
      `SELECT id,hex("by") AS author,hex(reason) AS note,amount_cents FROM ledger_lines ORDER BY id`,
    );
    const before = lines.all();
    expect(before[1]?.[field === 'by' ? 'author' : 'note']).toBe(hex(mention));
    const api = await desk(s);
    const witness = await api.personalData(c);
    for (const applied of [1, 0]) {
      const image = s.sqlite.serialize();
      const result = await api.reapplyClosures(c, true);
      expect(lines.all()).toEqual([
        before[0],
        { id: 'old', author: hex('redacted'), note: hex('redacted'), amount_cents: 31 },
        before[2],
      ]);
      expect(result).toEqual({ ok: true, read: 2, applied });
      expect(await api.personalData(c)).toEqual(witness);
      if (!applied) expect(Buffer.compare(s.sqlite.serialize(), image)).toBe(0);
    }
    s.sqlite.close();
  },
);

it('refuses mixed adjustment history beyond NUL before consuming either identity', async () => {
  const s = migratedTill();
  seedTeam(s.sqlite, 'group', 'Group', c);
  world(s, 'first', a, -1);
  const insert = s.sqlite.prepare(
    `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,"by",reason) VALUES (?,'group','adjustment',31,?,?,?)`,
  );
  insert.run('old', at(10), `old\u0000${b}`, 'note');
  insert.run('later', at(11), c, `new\u0000${b}`);
  const before = s.sqlite.serialize();
  for (const reverse of [false, true]) {
    const api = await desk(s, reverse);
    expect(await api.reapplyClosures(c, true)).toEqual(mixed);
    expect(Buffer.compare(s.sqlite.serialize(), before)).toBe(0);
  }
  s.sqlite.close();
});

function linkedMembership(added: string, adder: string) {
  const s = migratedTill();
  seedTeam(s.sqlite, 'group', 'Group', c);
  s.sqlite
    .prepare(
      `INSERT INTO team_members(account_id,wallet,role,added_by,added_at) VALUES ('group',?,'member',?,?)`,
    )
    .run(added, adder, at(-10));
  return s;
}

it('preserves the input journal and replays linked events by effective time only once', async () => {
  async function replay(offset: number, reverse: boolean) {
    const s = linkedMembership(a, b);
    try {
      const keys = await Promise.all([record(a, at(-5)), record(b, at(offset)), record(a, cut)]);
      if (reverse) keys.reverse();
      const original = structuredClone(keys);
      const api = deskWithKeys(s, keys);
      expect(await api.reapplyClosures(c, true)).toEqual({ ok: true, read: 3, applied: 2 });
      expect(keys).toEqual(original);
      const image = s.sqlite.serialize();
      expect(await api.reapplyClosures(c, true)).toEqual({ ok: true, read: 3, applied: 0 });
      expect(keys).toEqual(original);
      expect(Buffer.compare(s.sqlite.serialize(), image)).toBe(0);
      return s.sqlite.prepare('SELECT revision FROM team_profiles').all();
    } finally {
      s.sqlite.close();
    }
  }
  const earlier = await replay(-1, false);
  const later = await replay(1, false);
  expect(await replay(-1, true)).toEqual(earlier);
  expect(await replay(1, true)).toEqual(later);
  expect(await replay(0, true)).toEqual(later);
  expect(earlier).not.toEqual(later);
});

function groupRevision(s: Shim) {
  const rows = s.sqlite.prepare('SELECT revision FROM team_profiles').all();
  expect(rows).toHaveLength(1);
  const value = rows[0]?.['revision'];
  if (typeof value !== 'number') throw new Error('Missing group revision');
  return value;
}

async function ordinaryRevision(snapshot: Uint8Array, offset: number) {
  const live = sqliteD1();
  try {
    live.sqlite.deserialize(snapshot);
    const api = new AccountDesk({} as ExecutionContext, {
      TILL_DB: live.db,
      CLOSURES: new FakeKv(),
    });
    const initial = groupRevision(live);
    // Only the two final cutoffs count. A precedes B on a tie.
    for (const wallet of offset < 0 ? [b, a] : [a, b]) {
      vi.setSystemTime(new Date(wallet === a ? cut : at(offset)));
      const before = groupRevision(live);
      const linked = live.sqlite
        .prepare('SELECT 1 FROM team_members WHERE wallet=? OR added_by=?')
        .get(wallet, wallet);
      expect(await api.requestErasure(wallet)).toEqual({ ok: true, status: 'pending' });
      expect(groupRevision(live)).toBe(before);
      expect(await api.finishErasure(wallet)).toEqual({ ok: true });
      expect(groupRevision(live)).toBe(linked ? before + 1 : before);
    }
    const revision = groupRevision(live);
    return { initial, revision, delta: revision - initial };
  } finally {
    live.sqlite.close();
  }
}

it.each([
  { added: a, adder: b, offset: -1, revision: 3 },
  { added: b, adder: a, offset: -1, revision: 2 },
  { added: a, adder: b, offset: 1, revision: 2 },
  { added: b, adder: a, offset: 1, revision: 3 },
  { added: a, adder: b, offset: 0, revision: 2 },
  { added: b, adder: a, offset: 0, revision: 3 },
])(
  'replays linked memberships by final cutoff (B: $offset ms, revision: $revision)',
  async ({ added, adder, offset, revision }) => {
    const direct = linkedMembership(added, adder);
    const normal = migratedTill();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      seedTeam(normal.sqlite, 'group', 'Group', c);
      expect(groupRevision(normal)).toBe(0);
      vi.setSystemTime(new Date(at(-10)));
      const api = new AccountDesk({} as ExecutionContext, { TILL_DB: normal.db });
      expect((await api.setMember(adder, 'group', added, 'member', true)).ok).toBe(true);
      // The table includes a committed addition. A bare INSERT does not.
      expect(groupRevision(normal)).toBe(1);
      expect(groupRevision(direct)).toBe(0);
      const raw = await compareMemberships(direct, offset);
      const committed = await compareMemberships(normal, offset);
      expect(committed.revision).toBe(revision);
      // Removing the member first also removes the only trace of the adder.
      const first = offset < 0 ? b : a;
      expect(raw.delta).toBe(first === added ? 1 : 2);
      expect(committed.delta).toBe(raw.delta);
    } finally {
      vi.useRealTimers();
      normal.sqlite.close();
      direct.sqlite.close();
    }
  },
);

async function compareMemberships(seed: Shim, offset: number) {
  const snapshot = seed.sqlite.serialize();
  const { initial, revision, delta } = await ordinaryRevision(snapshot, offset);
  for (const reverse of [false, true]) {
    const s = sqliteD1();
    try {
      s.sqlite.deserialize(snapshot);
      const start = groupRevision(s);
      expect(start).toBe(initial);
      const api = await desk(s, reverse, [
        record(b, at(offset)),
        record(a, at(-5)),
        record(b, at(offset)),
        record(a, cut),
      ]);
      const witness = await api.personalData(c);
      for (const applied of [2, 0]) {
        const image = s.sqlite.serialize();
        expect(await api.reapplyClosures(c, true)).toEqual({ ok: true, read: 4, applied });
        const actual = groupRevision(s);
        expect(actual).toBe(revision);
        expect(actual - start).toBe(delta);
        expect(s.sqlite.prepare('SELECT wallet,added_by FROM team_members').all()).toEqual([
          { wallet: c, added_by: c },
        ]);
        expect(await api.personalData(c)).toEqual(witness);
        if (!applied) expect(Buffer.compare(s.sqlite.serialize(), image)).toBe(0);
      }
    } finally {
      s.sqlite.close();
    }
  }
  return { revision, delta };
}

it.each(['old', 'new publication', 'later message'])(
  'checks the signer independently of the publisher: %s',
  async (kind) => {
    const s = migratedTill();
    const insert = s.sqlite.prepare(
      `INSERT INTO fleet_releases VALUES (?,?,'','',unixepoch(?),?,?,?,?)`,
    );
    const signature = `0x${'0'.repeat(130)}`;
    insert.run(
      RELEASE_ENGINE,
      1,
      kind === 'later message' ? at(1) : at(-1000),
      signature,
      a,
      c,
      kind === 'new publication' ? at(1) : cut,
    );
    insert.run(RELEASE_ENGINE, 2, at(10), signature, c, c, at(10));
    const bytes = s.sqlite.serialize();
    const api = await desk(s);
    for (const applied of [Number(kind === 'old'), 0]) {
      expect(await api.reapplyClosures(c, true)).toEqual(
        kind === 'later message' ? mixed : { ok: true, read: 2, applied },
      );
      expect(s.sqlite.prepare('SELECT seq,signer FROM fleet_releases ORDER BY seq').all()).toEqual([
        ...(kind === 'old' ? [] : [{ seq: 1, signer: a }]),
        { seq: 2, signer: c },
      ]);
      if (kind !== 'old') expect(Buffer.compare(s.sqlite.serialize(), bytes)).toBe(0);
    }
    s.sqlite.close();
  },
);

it.each(['mixed', 'late write', 'skipped update'])(
  'protects both isolated authors on %s',
  async (fault) => {
    for (const reverse of [false, true]) {
      const s = migratedTill();
      world(s, 'first', a, -1);
      world(s, 'second', b, 10);
      const api = await desk(s, reverse);
      if (fault === 'mixed') world(s, 'new', b, 11);
      if (fault === 'skipped update') {
        s.sqlite.exec(
          `CREATE TRIGGER skip BEFORE UPDATE ON world_names WHEN OLD.world_id='second' BEGIN SELECT RAISE(IGNORE); END`,
        );
      }
      let frozen = s.sqlite.serialize();
      if (fault === 'late write') {
        const batch = s.db.batch.bind(s.db);
        vi.spyOn(s.db, 'batch').mockImplementationOnce((steps) => {
          world(s, 'new', b, 11);
          frozen = s.sqlite.serialize();
          return batch(steps);
        });
      }
      if (fault !== 'mixed') {
        await expect(api.reapplyClosures(c, true)).rejects.toThrow('incomplete erasure replay');
        expect(Buffer.compare(s.sqlite.serialize(), frozen)).toBe(0);
      }
      if (fault !== 'skipped update') {
        const saved = await exportsOf(api);
        expect(await api.reapplyClosures(c, true)).toEqual(mixed);
        expect(await exportsOf(api)).toEqual(saved);
        expect(Buffer.compare(s.sqlite.serialize(), frozen)).toBe(0);
      }
      s.sqlite.close();
    }
  },
);

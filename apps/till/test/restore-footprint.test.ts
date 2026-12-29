import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { RELEASE_ENGINE } from '../src/lib/fleet-release';
import { closureKey, sha256Hex } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { migratedTill, seedTeam, sqliteD1, type Shim } from './sqlite-d1';

const a = `0x${'aa'.repeat(20)}`;
const b = `0x${'bb'.repeat(20)}`;
const c = `0x${'cc'.repeat(20)}`;
const cut = '2032-02-29T23:59:59.999Z';
const at = (delta: number) => new Date(Date.parse(cut) + delta).toISOString();
const old = at(-1000);
const later = at(1);
const mixed = { ok: false, problems: ['mixed erasure history'] };
const closure = async (wallet: string, time: string) => {
  const metadata = { kind: 'erasure', walletHash: await sha256Hex(wallet), at: time } as const;
  return { name: closureKey(metadata), metadata };
};
async function desk(s: Shim, reverse = false, cutB = at(100)) {
  // B's later cutoff must not be used to authorize a write targeting A.
  const keys = await Promise.all([closure(a, cut), closure(b, cutB)]);
  if (reverse) keys.reverse();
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
function scene() {
  const shim = migratedTill();
  seedTeam(shim.sqlite, 'group', 'Group', c);
  shim.sqlite.exec(`
    INSERT INTO team_log(account_id,at,actor,as_house,act,subject)
      VALUES ('group','${old}','${c}',0,'member-left','${a}');
    INSERT INTO personal_erasure_requests(wallet,requested_at) VALUES ('${b}','${old}');
    INSERT INTO world_names VALUES ('other','Other','${c}','${later}');
  `);
  return shim;
}
const exportsOf = (api: AccountDesk) => Promise.all([a, b, c].map((w) => api.personalData(w)));
function close(s: Shim) {
  expect(s.sqlite.prepare('PRAGMA integrity_check').all()).toEqual([{ integrity_check: 'ok' }]);
  expect(s.sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  s.sqlite.close();
}
afterEach(() => vi.restoreAllMocks());

it.each([-1, 0, 1])('checks world authorship at %i ms on disk in both orders', async (ms) => {
  const dir = mkdtempSync(join(tmpdir(), 'restore-author-'));
  try {
    for (const reverse of [false, true]) {
      const file = join(dir, `${reverse}.sqlite`);
      const shim = scene();
      shim.sqlite.prepare("INSERT INTO world_names VALUES ('gate','Gate',?,?)").run(a, at(ms));
      const before = await exportsOf(await desk(shim));
      writeFileSync(file, shim.sqlite.serialize());
      close(shim);
      let frozen = readFileSync(file);
      for (const applied of [2, 0]) {
        const live = sqliteD1(file);
        const answer = await (await desk(live, reverse)).reapplyClosures(c, true);
        close(live);
        expect(answer).toEqual(ms > 0 ? mixed : { ok: true, read: 2, applied });
        if (ms > 0 || !applied) expect(readFileSync(file).equals(frozen)).toBe(true);
        frozen = readFileSync(file);
        const back = sqliteD1(file);
        const rows = back.sqlite.prepare("SELECT * FROM world_names WHERE world_id='gate'").all();
        expect(rows).toEqual([
          {
            world_id: 'gate',
            name: 'Gate',
            renamed_by: ms > 0 ? a : expect.not.stringMatching(a),
            renamed_at: at(ms),
          },
        ]);
        const after = await exportsOf(await desk(back));
        expect(after[2]).toEqual(before[2]);
        if (ms > 0) expect(after).toEqual(before);
        else {
          expect(after[0]).toMatchObject({ ok: true, tables: { world_names: [], team_log: [] } });
          expect(after[1]).toMatchObject({ ok: true, tables: { personal_erasure_requests: [] } });
        }
        close(back);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function refuses(sql: string) {
  const s = scene();
  s.sqlite.exec(
    `INSERT INTO personal_erasure_requests(wallet,requested_at) VALUES ('${a}','${old}'); ${sql}`,
  );
  const bytes = s.sqlite.serialize();
  const saved = await exportsOf(await desk(s));
  for (const order of [false, true]) {
    const api = await desk(s, order);
    for (let i = 0; i < 2; i++) {
      expect(await api.reapplyClosures(c, true)).toEqual(mixed);
      expect(Buffer.compare(s.sqlite.serialize(), bytes)).toBe(0);
      expect(await exportsOf(api)).toEqual(saved);
    }
  }
  close(s);
}
const closureRow = `INSERT INTO community_closures(id,community_id,requested_by,requested_at,restore_until,restored_by,restored_at)`;
const closureId = `clo_${'a'.repeat(32)}`;
const end = at(5000);
const release = (seq: number, signer: string, publisher: string, time: string, issued = old) =>
  `INSERT INTO fleet_releases VALUES ('${RELEASE_ENGINE}',${seq},'','',unixepoch('${issued}'),'0x${'a'.repeat(130)}','${signer}','${publisher}','${time}');`;
const decision = (
  wallet: string,
  actor: string,
  time = later,
) => `INSERT INTO community_requests(id,community_id,wallet,kind,created_at,state,decided_by,decided_at)
 VALUES ('req_${'a'.repeat(32)}','group','${wallet}','join','${old}','declined','${actor}','${time}');`;
it.each([
  [
    'placement',
    `INSERT INTO world_placements(world_id,account_id,placed_by,placed_at) VALUES ('gate','group','${a}','${later}');`,
  ],
  [
    'placement history',
    `INSERT INTO world_placement_log(world_id,account_id,placed_by,placed_at) VALUES ('gate','group','${a}','${later}');`,
  ],
  [
    'privacy history',
    `INSERT INTO world_placements(world_id,account_id,placed_by,placed_at) VALUES ('gate','group','${c}','${old}');
    INSERT INTO world_privacy_log(world_id,private,changed_by,as_house,changed_at) VALUES ('gate',1,'${a}',0,'${later}');`,
  ],
  [
    'ritual',
    `INSERT INTO rituals(id,community_id,title,starts,ends,all_day,mode,where_text,created_by,created_at) VALUES ('rit_${'a'.repeat(16)}','group','Visit','2033-01-02','2033-01-02',1,'online','hall','${a}','${later}');`,
  ],
  [
    'card',
    `INSERT INTO community_cards(community_id,name,kind_es,kind_en,summary_es,summary_en,places,links,published,edited_by,edited_at) VALUES ('group','Name','test','test','test','test','[{}]','[]',1,'${a}','${later}');`,
  ],
  [
    'logo',
    `INSERT INTO community_logos VALUES ('group','${'a'.repeat(32)}','image/png',3,'AAAA','${a}','${later}');`,
  ],
  ['terms', `INSERT INTO community_terms VALUES ('group',1,'v1','["test"]','${a}','${later}');`],
  ['fields', `INSERT INTO community_fields VALUES ('group','Name',NULL,'${a}','${later}');`],
  [
    'closure',
    `${closureRow} VALUES ('${closureId}','group','${a}','${later}','${end}',NULL,NULL);`,
  ],
  [
    'restoration',
    `${closureRow} VALUES ('${closureId}','group','${c}','${old}','${end}','${a}','${later}');`,
  ],
  [
    'tariff',
    `INSERT INTO tariff_versions(id,starts_on,created_at,created_by,sizes,rules) VALUES (10,'2033-01-01','${later}','${a}','{}','{}');`,
  ],
  ['publication', release(1, c, a, later)],
  ['superseded signature', release(1, a, c, later) + release(2, c, c, end)],
  ['signature time', release(1, a, c, old, later) + release(2, c, c, end)],
  ['decision on another request', decision(c, a)],
  ['another decision on an old request', decision(a, c)],
  [
    'accepted invitation',
    `INSERT INTO community_invitations(id,community_id,community_name,token_hash,created_by,created_at,expires_at,accepted_by,accepted_at)
    VALUES ('inv_${'a'.repeat(32)}','group','Group','${'a'.repeat(64)}','${a}','${old}','${end}','${c}','${later}');`,
  ],
  [
    'withdrawal of an invitation',
    `INSERT INTO community_invitations(id,community_id,community_name,token_hash,created_by,created_at,expires_at,revoked_at)
 VALUES ('inv_${'a'.repeat(32)}','group','Group','${'a'.repeat(64)}','${a}','${old}','${end}','${later}');`,
  ],
])('refuses later %s without consuming either request', async (_, sql) => refuses(sql));

const agent = `INSERT INTO team_agents(account_id,agent_id,name,auth_kind,responsible_wallet,created_by,created_at,updated_at)
 VALUES ('group','helper','Helper','token','${a}','${c}','${old}','${old}');`;
const placement = `INSERT INTO world_placements(world_id,account_id,placed_by,placed_at) VALUES ('gate','group','${c}','${later}');`;
const role = `role_${'2'.repeat(16)}`;
it.each([
  ['agent edit', `UPDATE team_agents SET updated_at='${later}' WHERE agent_id='helper';`],
  [
    'renewed token',
    `UPDATE team_agents SET token_created_at='${later}',token_hash='${'0'.repeat(64)}',token_prefix='00000000' WHERE agent_id='helper';`,
  ],
  ['pass', `INSERT INTO team_agent_passes VALUES ('group','helper','gate',unixepoch('${later}'));`],
  [
    'world assignment',
    placement + `INSERT INTO team_agent_worlds VALUES ('group','helper','gate');`,
  ],
  [
    'role grant by someone else',
    `INSERT INTO team_agent_roles VALUES ('group','helper','${role}');
    INSERT INTO team_log(account_id,at,actor,as_house,act,subject,detail)
    VALUES ('group','${later}','${c}',0,'agent-role-given','helper','{"role":"${role}"}');`,
  ],
  [
    'profile revision on a newer team',
    `UPDATE team_profiles SET created_at='${later}' WHERE account_id='group';`,
  ],
])('guards the indirect deletion or change of a later %s', async (_, sql) => refuses(agent + sql));

const book = `INSERT INTO accounts VALUES ('own','personal','${old}');
 INSERT INTO account_wallets VALUES ('${a}','own');`;
const world = `INSERT INTO worlds VALUES ('gate','own','2032-02-28');`;
const lot = (time: string) =>
  `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,vat_cents) VALUES ('lot','own','topup',100,'${time}',0);`;
const adjustment = (by: string, reason: string) =>
  `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,"by",reason) VALUES ('correction','group','adjustment',10,'${later}','${by}','${reason}');`;
it.each([
  ['new line on old book', book + lot(later)],
  ['adjustment on another book by author', adjustment(a, 'test')],
  ['adjustment on another book mentioning author', adjustment(c, `peer ${a.toUpperCase()}`)],
  [
    'new checkout on another book',
    `INSERT INTO checkouts VALUES ('cs_test','group','${a}','10','${later}','paid');`,
  ],
  [
    'third-party checkout on old book',
    book + `INSERT INTO checkouts VALUES ('cs_test','own','${c}','10','${later}','expired');`,
  ],
  [
    'refund of old lot',
    book +
      lot(old) +
      `${closureRow} VALUES ('${closureId}','group','${c}','${old}','${end}',NULL,NULL);
    INSERT INTO closure_refunds VALUES ('${closureId}','lot','test',10,'sent','${later}');`,
  ],
  ['world move', book + `INSERT INTO worlds VALUES ('gate','own',date('${later}'));`],
  [
    'keep mark',
    book + world + `INSERT INTO keep_marks VALUES ('gate','own','2032-04-01',date('${later}'));`,
  ],
  [
    'close report',
    book +
      world +
      `INSERT INTO close_reports VALUES ('gate','2032-02-28','unmeasured','own',date('${later}'));`,
  ],
  [
    'at-zero period',
    book +
      `INSERT INTO at_zero_periods(account_id,starts_on,started_at) VALUES ('own',date('${later}'),'${later}');`,
  ],
])('refuses a mixed %s without moving the book', async (_, sql) => refuses(sql));

it.each([-1, 0])(
  'keeps separable later activity while closing old references at %i ms',
  async (ms) => {
    const then = at(ms);
    for (const reverse of [false, true]) {
      const s = scene();
      s.sqlite.exec(
        book +
          world +
          lot(then) +
          placement +
          adjustment(c, 'unrelated') +
          `
      INSERT INTO keep_marks VALUES ('gate','own','2032-04-01',date('${then}'));
      INSERT INTO team_agents(account_id,agent_id,name,auth_kind,responsible_wallet,created_by,created_at,updated_at)
        VALUES ('group','helper','Helper','token','${c}','${a}','${then}','${later}');
      INSERT INTO team_agent_passes VALUES ('group','helper','gate',unixepoch('${later}'));
      INSERT INTO team_agent_worlds VALUES ('group','helper','gate');
      INSERT INTO team_agent_roles VALUES ('group','helper','${role}');
      ${closureRow} VALUES ('${closureId}','group','${a}','${then}','${end}','${c}','${later}');
      INSERT INTO checkouts VALUES ('cs_test','group','${c}','10','${later}','paid');
      INSERT INTO tariff_versions(id,starts_on,created_at,created_by,sizes,rules) VALUES (10,'2033-01-01','${then}','${a}','{}','{}');
    `,
      );
      const api = await desk(s, reverse);
      const peer = await api.personalData(c);
      const unchanged = () =>
        [
          'team_agent_passes',
          'team_agent_roles',
          'team_agent_worlds',
          'checkouts',
          'world_placements',
        ].map((table) => s.sqlite.prepare(`SELECT * FROM ${table}`).all());
      const saved = unchanged();
      for (const applied of [2, 0]) {
        expect(await api.reapplyClosures(c, true)).toEqual({ ok: true, read: 2, applied });
        const data = await api.personalData(a);
        if (!data.ok) throw new Error('missing export');
        expect(Object.values(data.tables).flat()).toEqual([]);
        expect(await api.personalData(c)).toEqual(peer);
        expect(unchanged()).toEqual(saved);
        expect(
          s.sqlite.prepare('SELECT restored_by,restored_at FROM community_closures').get(),
        ).toEqual({ restored_by: c, restored_at: later });
        expect(
          s.sqlite.prepare('SELECT responsible_wallet,updated_at FROM team_agents').get(),
        ).toEqual({ responsible_wallet: c, updated_at: later });
        expect(
          s.sqlite.prepare(`SELECT "by",reason FROM ledger_lines WHERE id='correction'`).get(),
        ).toEqual({ by: c, reason: 'unrelated' });
        expect(
          s.sqlite.prepare(`SELECT account_id,amount_cents FROM ledger_lines WHERE id='lot'`).get(),
        ).toEqual({
          account_id: expect.stringMatching(/^closed_[a-f0-9]{40}$/),
          amount_cents: 100,
        });
      }
      close(s);
    }
  },
);

it.each(['world', 'shared decision'])(
  'rechecks a late %s before the first erasure can hide it',
  async (kind) => {
    for (const reverse of [false, true]) {
      const s = scene();
      const api = await desk(s, reverse, at(-2));
      const batch = s.db.batch.bind(s.db);
      let frozen = s.sqlite.serialize();
      vi.spyOn(s.db, 'batch').mockImplementationOnce((steps) => {
        // A's trigger would delete the whole request, including the decision
        // that is newer than B's cutoff, before B gets to check its own rows.
        s.sqlite.exec(
          kind === 'world'
            ? `INSERT INTO world_names VALUES ('gate','Gate','${b}','${later}');`
            : decision(a, b, at(-1)),
        );
        frozen = s.sqlite.serialize();
        return batch(steps);
      });
      await expect(api.reapplyClosures(c, true)).rejects.toThrow('incomplete erasure replay');
      expect(Buffer.compare(s.sqlite.serialize(), frozen)).toBe(0);
      expect(await api.reapplyClosures(c, true)).toEqual(mixed);
      expect(Buffer.compare(s.sqlite.serialize(), frozen)).toBe(0);
      close(s);
    }
  },
);

import { describe, expect, it, vi } from 'vitest';
import { finishDueErasures } from '../src/db/personal-data';
import { kvClosureLog } from '../src/lib/restore';
import { AccountDesk, handleScheduled, type Env } from '../src/worker';
import { FakeKv } from './closure-store';
import { a, b } from './personal-fixture';
import { migratedTill } from './sqlite-d1';

const at = '2020-01-02T03:04:05.000Z';
const night = { scheduledTime: Date.parse('2026-12-23T00:30:00.000Z') };

function till(bound = true) {
  const { db, sqlite } = migratedTill();
  const kv = new FakeKv();
  const env: Env = { TILL_DB: db, ...(bound ? { CLOSURES: kv } : {}) };
  const desk = new AccountDesk({} as ExecutionContext, env);
  const waiting = () =>
    sqlite
      .prepare('SELECT wallet FROM personal_erasure_requests ORDER BY wallet')
      .all()
      .map((row) => row['wallet']);
  /** What the person reads about their own request in the export. */
  const seen = async (wallet: string) => {
    const answer = await desk.personalData(wallet);
    if (!answer.ok) throw new Error('export refused');
    return answer.tables['personal_erasure_requests']?.[0];
  };
  return { sqlite, kv, env, desk, waiting, seen };
}
const free = {
  waits_last_owner: 0,
  waits_balance: 0,
  waits_open_checkout: 0,
  waits_refund: 0,
  waits_signed_release: 0,
};

describe('the nightly run finishes what people asked for', () => {
  it('erases the accounts that asked, and only those', async () => {
    const { sqlite, env, desk, waiting, kv } = till();
    await desk.overview(a);
    await desk.overview(b);
    await desk.requestErasure(a);
    await handleScheduled(night, env);
    expect(waiting()).toEqual([]);
    expect(sqlite.prepare('SELECT wallet FROM account_wallets').all()).toEqual([{ wallet: b }]);
    expect(await kvClosureLog(kv).list()).toHaveLength(1);
    await handleScheduled(night, env);
    expect(await kvClosureLog(kv).list()).toHaveLength(1);
  });

  it('keeps the door closed without the closure log: nothing recorded, nothing deleted', async () => {
    const { desk, waiting, sqlite } = till(false);
    await desk.overview(a);
    await desk.signedIn(a);
    await desk.setProfile(a, { name: 'Kept', avatar: null });
    expect(await desk.erasureOpen()).toBe(false);
    expect(await desk.requestErasure(a)).toEqual({ ok: false });
    expect(waiting()).toEqual([]);
    for (const table of ['wallet_profiles', 'wallet_sign_ins', 'account_wallets'])
      expect(sqlite.prepare(`SELECT wallet FROM ${table}`).all(), table).toEqual([{ wallet: a }]);
    expect(await till().desk.erasureOpen()).toBe(true);
  });

  it('a request left from before waits through quiet nights until the log is bound', async () => {
    const { env, desk, waiting, sqlite, kv } = till(false);
    await desk.overview(a);
    sqlite
      .prepare('INSERT INTO personal_erasure_requests(wallet,requested_at) VALUES (?,?)')
      .run(a, at);
    await expect(handleScheduled(night, env)).resolves.toBeDefined();
    expect(waiting()).toEqual([a]);
    expect(sqlite.prepare('SELECT wallet FROM account_wallets').all()).toEqual([{ wallet: a }]);
    await handleScheduled(night, { ...env, CLOSURES: kv });
    expect(waiting()).toEqual([]);
  });

  it('never wipes an account with money, and tells the person what it waits for', async () => {
    const { env, desk, waiting, sqlite, seen } = till();
    await desk.overview(a);
    await desk.overview(b);
    const id = String(
      sqlite.prepare('SELECT account_id FROM account_wallets WHERE wallet=?').get(a)?.[
        'account_id'
      ],
    );
    sqlite
      .prepare(
        "INSERT INTO ledger_lines(id,account_id,kind,amount_cents,vat_cents,at) VALUES ('top',?,'topup',1000,0,?)",
      )
      .run(id, at);
    await desk.requestErasure(a);
    await desk.requestErasure(b);
    await handleScheduled(night, env); // somebody who waits is no failure of the night
    expect(waiting()).toEqual([a]); // B's went through although A's waits
    expect(await seen(a)).toMatchObject({ ...free, waits_balance: 1 });
    sqlite
      .prepare(
        `INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,"by",reason) VALUES ('back',?,'adjustment',-1000,?,'house','returned')`,
      )
      .run(id, at);
    expect(await seen(a)).toMatchObject(free);
    await handleScheduled(night, env);
    expect(waiting()).toEqual([]);
  });

  it('waits for a last owner, an open checkout, a refund, or a live release', async () => {
    const { env, desk, waiting, sqlite, seen } = till();
    await desk.overview(a);
    const made = await desk.createTeam(a, 'Test');
    if (!made.ok) throw new Error('no team');
    await desk.requestErasure(a);
    expect(await seen(a)).toMatchObject({ ...free, waits_last_owner: 1 });
    sqlite.exec(`INSERT INTO team_members(account_id,wallet,role,added_by,added_at,owner)
      VALUES ('${made.account.id}','${b}','admin','${a}','${at}',1)`);
    expect(await seen(a)).toMatchObject(free);

    const id = String(
      sqlite.prepare('SELECT account_id FROM account_wallets WHERE wallet=?').get(a)?.[
        'account_id'
      ],
    );
    sqlite.exec(`INSERT INTO checkouts VALUES ('cs_1','${id}','${a}','10','${at}','open')`);
    expect(await seen(a)).toMatchObject({ ...free, waits_open_checkout: 1 });
    sqlite.exec("UPDATE checkouts SET state='expired'");

    sqlite.exec(`INSERT INTO fleet_releases VALUES
      ('numinia-engine',1,'','',0,'0x${'a'.repeat(130)}','${a}','${a}','${at}')`);
    expect(await seen(a)).toMatchObject({ ...free, waits_signed_release: 1 });
    sqlite.exec(`INSERT INTO fleet_releases VALUES
      ('numinia-engine',2,'','',0,'0x${'b'.repeat(130)}','${b}','${b}','${at}')`);

    sqlite.exec(`INSERT INTO ledger_lines(id,account_id,kind,amount_cents,vat_cents,at) VALUES ('lot','${id}','topup',5,0,'${at}');
      INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,lot_line_id,stripe_event_id) VALUES ('out','${id}','refund',-5,'${at}','lot','evt');
      INSERT INTO community_closures(id,community_id,requested_by,requested_at,restore_until) VALUES ('clo_${'a'.repeat(32)}','test','${b}','${at}','2020-02-02T03:04:05.000Z');
      INSERT INTO closure_refunds VALUES ('clo_${'a'.repeat(32)}','lot','pay',5,'due','${at}')`);
    // Money given back still nets to zero: only the order holds it.
    expect(await seen(a)).toMatchObject({ ...free, waits_refund: 1 });
    await handleScheduled(night, env);
    expect(waiting()).toEqual([a]);
    sqlite.exec("UPDATE closure_refunds SET state='sent'");

    expect(await seen(a)).toMatchObject(free);
    await handleScheduled(night, env);
    expect(waiting()).toEqual([]);
  });

  it('refuses an unreadable queue', async () => {
    const { env } = till();
    vi.spyOn(env.TILL_DB, 'batch').mockResolvedValue([]);
    await expect(finishDueErasures(env.TILL_DB, kvClosureLog(new FakeKv()))).rejects.toThrow(
      'incomplete erasure queue',
    );
  });

  it('one that fails stops nobody else, and leaves no wallet in the error', async () => {
    const { env, desk, waiting, sqlite } = till();
    await desk.requestErasure(a);
    await desk.requestErasure(b);
    sqlite.exec(`CREATE TRIGGER stop BEFORE DELETE ON personal_erasure_requests WHEN OLD.wallet='${a}'
      BEGIN SELECT RAISE(ABORT,'late'); END`);
    const error = await handleScheduled(night, env).catch((reason: unknown) => reason as Error);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toContain('1 erasure(s) unfinished');
    expect(String(error)).not.toMatch(/0x[0-9a-f]{8}/);
    expect(waiting()).toEqual([a]);
  });

  it('delivers the next night an erasure the log could not take, with its own time', async () => {
    const { env, desk, sqlite, kv } = till();
    await desk.requestErasure(a);
    const outage = vi.spyOn(kv, 'put').mockRejectedValue(new Error('outage'));
    await expect(handleScheduled(night, env)).rejects.toThrow('unfinished');
    const [queued] = sqlite.prepare('SELECT at FROM erasure_outbox').all();
    expect(queued).toBeDefined();
    await expect(handleScheduled(night, env)).rejects.toThrow('unfinished');
    outage.mockRestore();
    await desk.overview(a); // came back meanwhile: the new account is not touched
    await handleScheduled(night, env);
    expect(sqlite.prepare('SELECT * FROM erasure_outbox').all()).toEqual([]);
    expect(await kvClosureLog(kv).list()).toMatchObject([{ at: queued?.['at'] }]);
    expect(sqlite.prepare('SELECT wallet FROM account_wallets').all()).toEqual([{ wallet: a }]);
  });
});

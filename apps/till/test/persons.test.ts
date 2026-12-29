/**
 * Story 7: signing in asks for the person of a key. The same key is always the
 * same person, who already has rows keeps their address, and a withdrawn key is
 * nobody.
 */

import { describe, expect, it } from 'vitest';
import { PERSON_PROBLEMS } from '../src/db/persons';
import { sha256Hex } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { migratedTill, seedTeam } from './sqlite-d1';

const wallet = (digit: string) => `0x${digit.repeat(40)}`;
const at = '2020-01-02T03:04:05.000Z';
const revoked = { ok: false, problems: [PERSON_PROBLEMS.revoked] };

function till() {
  const { db, sqlite } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db });
  const signIn = (address: unknown) => desk.signInPerson('wallet', 'secp256k1', address);
  const numberOf = async (address: string) => {
    const answer = await signIn(address);
    if (!answer.ok) throw new Error(answer.problems.join());
    return answer.person;
  };
  const rows = (table: string) => sqlite.prepare(`SELECT * FROM ${table}`).all();
  return { sqlite, desk, signIn, numberOf, rows };
}

describe('the person of a key', () => {
  it('is a new per_ number the first time and the same one afterwards', async () => {
    const { numberOf, rows } = till();
    const first = await numberOf(wallet('1'));
    expect(first).toMatch(/^per_[0-9a-f]{32}$/);
    expect(await numberOf(wallet('1'))).toBe(first);
    expect(await numberOf(wallet('2'))).not.toBe(first);
    expect(rows('persons')).toHaveLength(2);
    expect(rows('person_keys')).toHaveLength(2);
  });

  it('is one person when sign-ups arrive at once', async () => {
    const { numberOf, rows } = till();
    const answers = await Promise.all(Array.from({ length: 20 }, () => numberOf(wallet('1'))));
    expect(new Set(answers).size).toBe(1);
    expect(rows('persons')).toHaveLength(1);
    expect(rows('person_keys')).toHaveLength(1);
  });

  const seconds = Date.parse(at) / 1000;
  const sources: readonly (readonly [string, (who: string) => string])[] = [
    ['a person', (who) => `INSERT INTO persons VALUES ('${who}', '${at}')`],
    [
      'an account',
      (who) => `INSERT INTO accounts VALUES ('p', 'personal', '${at}');
        INSERT INTO account_wallets VALUES ('${who}', 'p')`,
    ],
    ['a sign-in', (who) => `INSERT INTO wallet_sign_ins VALUES ('${who}', '${at}', '${at}')`],
    ['a profile', (who) => `INSERT INTO wallet_profiles VALUES ('${who}', 'name', NULL, '${at}')`],
    ['settings', (who) => `INSERT INTO wallet_strip_layouts VALUES ('${who}', '[]', '${at}')`],
    ['a follow', (who) => `INSERT INTO community_follows VALUES ('harbour', '${who}', '${at}')`],
    ['an attendance', (who) => `INSERT INTO ritual_rsvps VALUES ('tide', '${who}', '${at}')`],
    [
      'a request',
      (who) => `INSERT INTO community_requests (id, community_id, wallet, kind, created_at)
        VALUES ('req_${'1'.repeat(32)}', 'harbour', '${who}', 'join', '${at}')`,
    ],
    [
      'a device session',
      (who) => `INSERT INTO device_sessions VALUES ('${'1'.repeat(32)}', '${'2'.repeat(64)}',
        '${who}', 'Phone', ${seconds}, ${seconds + 60}, 0)`,
    ],
    [
      'a session epoch',
      (who) =>
        `INSERT INTO wallet_session_epochs (wallet, epoch) VALUES ('${who}', '${'3'.repeat(40)}')`,
    ],
    [
      'a pending erasure',
      (who) =>
        `INSERT INTO personal_erasure_requests (wallet, requested_at) VALUES ('${who}', '${at}')`,
    ],
  ];

  it.each(sources)('keeps the address of a wallet that already has %s', async (_name, insert) => {
    const { sqlite, numberOf, rows } = till();
    sqlite.exec(insert(wallet('a')));
    expect(await numberOf(wallet('a'))).toBe(wallet('a'));
    expect(rows('persons').map((row) => row['number'])).toEqual([wallet('a')]);
    expect(rows('person_keys')).toHaveLength(1);
  });

  it('keeps the address of whoever answers for an AI', async () => {
    const { sqlite, numberOf } = till();
    seedTeam(sqlite, 'team', 'Team', wallet('0'));
    sqlite.exec(`INSERT INTO team_agents (account_id, agent_id, name, auth_kind,
      responsible_wallet, created_by, created_at, updated_at)
      VALUES ('team', 'ia', 'bot', 'token', '${wallet('a')}', '${wallet('0')}', '${at}', '${at}')`);
    expect(await numberOf(wallet('a'))).toBe(wallet('a'));
  });

  it('keeps the address of a member of an organization', async () => {
    const { sqlite, numberOf } = till();
    seedTeam(sqlite, 'team', 'Team', wallet('a'));
    expect(await numberOf(wallet('a'))).toBe(wallet('a'));
  });

  it('keeps a blocked address, so the block still reaches it', async () => {
    const { sqlite, numberOf } = till();
    const block = sqlite.prepare(
      'INSERT INTO account_blocks (wallet_hash, blocked, actor_hash, reason, changed_at) VALUES (?, ?, ?, ?, ?)',
    );
    block.run(await sha256Hex(wallet('a')), 1, 'f'.repeat(64), 'abuse', seconds);
    block.run(await sha256Hex(wallet('b')), 0, 'f'.repeat(64), 'lifted', seconds);
    expect(await numberOf(wallet('a'))).toBe(wallet('a'));
    expect(await numberOf(wallet('b'))).toMatch(/^per_/);
  });

  it('is nobody once withdrawn, and no new person is made', async () => {
    const { sqlite, signIn, numberOf, rows } = till();
    await numberOf(wallet('1'));
    sqlite.exec(`UPDATE person_keys SET revoked_at = '${at}'`);
    expect(await signIn(wallet('1'))).toEqual(revoked);
    expect(rows('persons')).toHaveLength(1);
    expect(rows('person_keys')).toHaveLength(1);
  });

  it('is whoever holds it now, when it was linked to another person', async () => {
    const { sqlite, numberOf } = till();
    const person = await numberOf(wallet('1'));
    sqlite.exec(`INSERT INTO person_keys VALUES ('${'9'.repeat(32)}', '${person}', 'wallet',
      'secp256k1', '${wallet('2')}', NULL, '${at}', NULL)`);
    expect(await numberOf(wallet('2'))).toBe(person);
  });

  it.each([
    ['another method', 'passkey', 'secp256k1', wallet('1')],
    ['another algorithm', 'wallet', 'ES256', wallet('1')],
    ['upper case', 'wallet', 'secp256k1', `0x${'A'.repeat(40)}`],
    ['a person number', 'wallet', 'secp256k1', `per_${'a'.repeat(32)}`],
    ['nothing', 'wallet', 'secp256k1', undefined],
  ])('refuses %s', async (_name, method, alg, keyId) => {
    const { desk } = till();
    expect(await desk.signInPerson(method, alg, keyId)).toEqual({
      ok: false,
      problems: [PERSON_PROBLEMS.key],
    });
  });
});

describe('a person with no key', () => {
  it.each([`per_${'a'.repeat(32)}`, wallet('1')])(
    'is made once under the number %s, and gets no key',
    async (number) => {
      const { desk, rows } = till();
      const answer = { ok: true, person: number };
      expect(await desk.ensurePerson(number)).toEqual(answer);
      const made = rows('persons');
      expect(made).toEqual([{ number, created_at: expect.any(String) }]);
      expect(await desk.ensurePerson(number)).toEqual(answer);
      expect(rows('persons')).toEqual(made);
      expect(rows('person_keys')).toEqual([]);
    },
  );

  it('is not made of anything that is not a number', async () => {
    const { desk, rows } = till();
    for (const sent of [undefined, '', 'per_1', `0x${'A'.repeat(40)}`]) {
      expect(await desk.ensurePerson(sent)).toEqual({
        ok: false,
        problems: [PERSON_PROBLEMS.number],
      });
    }
    expect(rows('persons')).toEqual([]);
  });
});

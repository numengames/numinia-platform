/**
 * Story 14: numinia.com asks whom a name belongs to and which wallets sign for
 * them now. It only reads, and a withdrawn wallet signs for nobody.
 */

import { describe, expect, it } from 'vitest';
import { PERSON_PROBLEMS } from '../src/db/persons';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (digit: string) => `0x${digit.repeat(40)}`;
const unknown = `per_${'0f'.repeat(16)}`;
const [first, second] = ['2020-01-02T03:04:05.000Z', '2020-01-03T03:04:05.000Z'];

function till() {
  const { db, sqlite } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db });
  let keys = 0;
  return {
    desk,
    signIn: async (address: string) => {
      const answer = await desk.signInPerson('wallet', 'secp256k1', address);
      if (!answer.ok) throw new Error(answer.problems.join());
      return answer.person;
    },
    link: (person: string, address: string, at: string) => {
      keys += 1;
      sqlite
        .prepare(
          `INSERT INTO person_keys (id, person, method, alg, key_id, created_at)
           VALUES (?, ?, 'wallet', 'secp256k1', ?, ?)`,
        )
        .run(String(keys).padStart(32, '0'), person, address, at);
    },
    withdraw: (address: string) =>
      sqlite.prepare('UPDATE person_keys SET revoked_at = ? WHERE key_id = ?').run(second, address),
    number: (address: string) =>
      sqlite.prepare('INSERT INTO persons VALUES (?, ?)').run(address, first),
    people: () => sqlite.prepare('SELECT * FROM persons').all().length,
  };
}

describe('the wallets of a person', () => {
  it('answers the same by number and by any live wallet', async () => {
    const { desk, signIn, link } = till();
    const person = await signIn(wallet('3'));
    link(person, wallet('2'), second);
    link(person, wallet('1'), first);
    const wallets = [wallet('1'), wallet('2'), wallet('3')];
    expect(await desk.personKeys([person, wallet('2')])).toEqual({
      ok: true,
      people: [
        { name: person, person, wallets, numbered: [] },
        { name: wallet('2'), person, wallets, numbered: [] },
      ],
    });
  });

  it('gives a withdrawn wallet to nobody', async () => {
    const { desk, signIn, link, withdraw } = till();
    const person = await signIn(wallet('1'));
    link(person, wallet('2'), first);
    withdraw(wallet('2'));
    expect(await desk.personKeys([person, wallet('2')])).toEqual({
      ok: true,
      people: [
        { name: person, person, wallets: [wallet('1')], numbered: [] },
        { name: wallet('2'), person: null, wallets: [], numbered: [] },
      ],
    });
  });

  it('keeps a number that is an address when its wallet is withdrawn', async () => {
    const { desk, number, link, withdraw } = till();
    number(wallet('1'));
    link(wallet('1'), wallet('1'), first);
    link(wallet('1'), wallet('2'), second);
    withdraw(wallet('1'));
    expect(await desk.personKeys([wallet('1')])).toEqual({
      ok: true,
      people: [{ name: wallet('1'), person: wallet('1'), wallets: [wallet('2')], numbered: [] }],
    });
  });

  it('marks a wallet that is the number of whoever held it before', async () => {
    const { desk, signIn, number, link, withdraw } = till();
    number(wallet('1'));
    link(wallet('1'), wallet('1'), first);
    withdraw(wallet('1'));
    const person = await signIn(wallet('2'));
    link(person, wallet('1'), first);
    const wallets = [wallet('1'), wallet('2')];
    expect(await desk.personKeys([person])).toEqual({
      ok: true,
      people: [{ name: person, person, wallets, numbered: [wallet('1')] }],
    });
  });

  it('writes nothing for a name never seen', async () => {
    const { desk, people } = till();
    expect(await desk.personKeys([wallet('9'), unknown])).toEqual({
      ok: true,
      people: [
        { name: wallet('9'), person: wallet('9'), wallets: [], numbered: [] },
        { name: unknown, person: unknown, wallets: [], numbered: [] },
      ],
    });
    expect(people()).toBe(0);
    expect(await desk.personKeys([])).toEqual({ ok: true, people: [] });
  });

  it.each([
    ['no list', wallet('1')],
    ['a wallet in capitals', [`0x${'A'.repeat(40)}`]],
    ['a number', [1]],
    ['too many names', Array.from({ length: 201 }, () => wallet('1'))],
  ])('refuses %s', async (_, names) => {
    expect(await till().desk.personKeys(names)).toEqual({
      ok: false,
      problems: [PERSON_PROBLEMS.names],
    });
  });
});

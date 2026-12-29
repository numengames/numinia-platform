/** Story 9: a wallet typed by hand ends up in its person, never in a second one. */

import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/db/accounts';
import { sha256Hex } from '../src/lib/restore';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (digit: string) => `0x${digit.repeat(40)}`;
const at = '2020-01-02T03:04:05.000Z';
const refused = { ok: false, problems: [PROBLEMS.memberWallet] };

async function scene() {
  const { db, sqlite } = migratedTill();
  const closures: unknown[] = [];
  const desk = new AccountDesk(
    {} as ExecutionContext,
    {
      TILL_DB: db,
      CLOSURES: {
        put: async (_key: string, _value: string, options: { metadata: unknown }) =>
          void closures.push(options.metadata),
      },
    } as unknown as ConstructorParameters<typeof AccountDesk>[1],
  );
  const person = async (digit: string) => {
    const answer = await desk.signInPerson('wallet', 'secp256k1', wallet(digit));
    if (!answer.ok) throw new Error(answer.problems.join());
    return answer.person;
  };
  const owner = await person('1');
  const made = await desk.createTeam(owner, 'Harbour');
  if (!made.ok) throw new Error(made.problems.join());
  const team = made.account.id;
  const listed = () =>
    sqlite
      .prepare('SELECT wallet FROM team_members WHERE account_id = ? AND owner = 0')
      .all(team)
      .map((row) => row['wallet']);
  return { sqlite, desk, person, owner, team, listed, closures };
}

describe('adding somebody by their wallet', () => {
  it('adds the person who holds it, however it is typed', async () => {
    const { desk, person, owner, team, listed } = await scene();
    const them = await person('a');
    const typed = `0x${'A'.repeat(40)}`;
    expect(await desk.setMember(owner, team, typed, 'member')).toMatchObject({ ok: true });
    expect(await desk.setMember(owner, team, wallet('a'), 'member')).toMatchObject({ ok: true });
    expect(listed()).toEqual([them]);
  });

  it('adds a linked wallet to its person', async () => {
    const { sqlite, desk, person, owner, team, listed } = await scene();
    const them = await person('a');
    sqlite.exec(`INSERT INTO person_keys VALUES ('${'9'.repeat(32)}', '${them}', 'wallet',
      'secp256k1', '${wallet('b')}', NULL, '${at}', NULL)`);
    expect(await desk.setMember(owner, team, wallet('b'), 'member')).toMatchObject({ ok: true });
    expect(listed()).toEqual([them]);
  });

  it('keeps an unknown wallet as the number they will sign in as', async () => {
    const { desk, person, owner, team, listed } = await scene();
    expect(await desk.setMember(owner, team, wallet('c'), 'member')).toMatchObject({ ok: true });
    expect(await person('c')).toBe(wallet('c'));
    expect(listed()).toEqual([wallet('c')]);
  });

  it('takes the number of a listed member, but adds nobody by a number', async () => {
    const { desk, person, owner, team, listed } = await scene();
    const them = await person('a');
    expect(await desk.setMember(owner, team, them, 'member')).toEqual(refused);
    await desk.setMember(owner, team, wallet('a'), 'member');
    expect(await desk.setMember(owner, team, them, 'admin')).toMatchObject({ ok: true });
    expect(await desk.setMember(owner, team, them, 'member')).toMatchObject({ ok: true });
    expect(await desk.removeMember(owner, team, them)).toMatchObject({ ok: true });
    expect(listed()).toEqual([]);
  });

  it('gives a role and removes by typed wallet, logging the person', async () => {
    const { sqlite, desk, person, owner, team, listed, closures } = await scene();
    const them = await person('a');
    await desk.setMember(owner, team, wallet('a'), 'member');
    const role = await desk.createRole(owner, team, { name: 'Crew', permissions: [] });
    if (!role.ok) throw new Error(role.problems.join());
    const crew = sqlite.prepare("SELECT id FROM team_roles WHERE name = 'Crew'").get();
    expect(await desk.giveRole(owner, team, wallet('a'), crew?.['id'])).toMatchObject({ ok: true });
    expect(await desk.removeMember(owner, team, wallet('a'))).toMatchObject({ ok: true });
    expect(listed()).toEqual([]);
    expect(
      sqlite.prepare("SELECT subject FROM team_log WHERE act = 'member-removed'").get(),
    ).toEqual(expect.objectContaining({ subject: them }));
    expect(closures).toContainEqual(expect.objectContaining({ walletHash: await sha256Hex(them) }));
  });

  it('refuses a withdrawn wallet, unless it is also a number', async () => {
    const { sqlite, desk, person, owner, team, listed } = await scene();
    const them = await person('a');
    sqlite.exec(`UPDATE person_keys SET revoked_at = '${at}' WHERE person = '${them}'`);
    expect(await desk.setMember(owner, team, wallet('a'), 'member')).toEqual(refused);
    sqlite.exec(`INSERT INTO persons VALUES ('${wallet('d')}', '${at}');
      INSERT INTO person_keys VALUES ('${'8'.repeat(32)}', '${wallet('d')}', 'wallet',
      'secp256k1', '${wallet('d')}', NULL, '${at}', '${at}')`);
    expect(await desk.setMember(owner, team, wallet('d'), 'member')).toMatchObject({ ok: true });
    expect(listed()).toEqual([wallet('d')]);
  });
});

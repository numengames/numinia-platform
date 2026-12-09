/**
 * Creating a community (2026-12-09), the till's side: an Oracle invites the
 * person who will run a community or names an Oracle for the time being (a
 * stand-in); the invited person accepts and becomes the owner; a claim finds
 * a community held by a stand-in open to it. The pure rules, migration 0032 on
 * the D1 shim, and the account desk as numinia.com's binding calls it.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROBLEMS } from '../src/db/accounts';
import {
  EMAIL_MAX,
  INVITATION_DAYS,
  INVITATION_PROBLEMS,
  hashToken,
  invitationExpiry,
  invitationId,
  invitationState,
  newToken,
  readEmail,
  readInvitationId,
  readToken,
} from '../src/lib/community-invitations';
import { COMMUNITY_PROBLEMS, communityAccountId } from '../src/lib/community-teams';
import { REQUEST_PROBLEMS } from '../src/lib/community-requests';
import { ORG_PROBLEMS } from '../src/lib/organizations';
import { AccountDesk } from '../src/worker';
import { MIGRATIONS, migrationFiles, migratedTill, seedTeam, sqliteD1 } from './sqlite-d1';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const ORACLE = wallet('99'); // an Oracle: its session carries the house's flag
const ORACLE_TWO = wallet('88');
const ANA = wallet('ab'); // the person invited
const MARIA = wallet('cd');
const STRANGER = wallet('ef');
const ctx = {} as ExecutionContext;
const NOW = new Date('2026-12-10T10:00:00.000Z');
const COMMUNITY = 'madrid-game';
const NAME = 'Madrid Game';

function scene() {
  const shim = migratedTill();
  return { ...shim, desk: new AccountDesk(ctx, { TILL_DB: shim.db }) };
}
type Scene = ReturnType<typeof scene>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const days = (n: number): void => {
  vi.setSystemTime(new Date(Date.now() + n * 86_400_000));
};

async function invite(s: Scene, community = COMMUNITY, email?: string) {
  const answer = await s.desk.inviteOwner(ORACLE, true, community, NAME, email);
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer;
}

async function opened(s: Scene, community = COMMUNITY): Promise<string> {
  const answer = await s.desk.ensureCommunityTeam(ORACLE, true, community, NAME);
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer.account.id;
}

async function standIn(s: Scene, oracle = ORACLE, community = COMMUNITY) {
  const answer = await s.desk.appointStandIn(ORACLE, true, community, oracle, NAME);
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer;
}

const membersOf = (s: Scene, accountId: string) =>
  s.sqlite
    .prepare(
      'SELECT wallet, owner, stand_in, role FROM team_members WHERE account_id = ? ORDER BY wallet',
    )
    .all(accountId);

const administrators = (s: Scene, accountId: string): string[] =>
  s.sqlite
    .prepare(
      `SELECT h.wallet FROM team_member_roles AS h JOIN team_roles AS r
         ON r.account_id = h.account_id AND r.id = h.role_id
        WHERE h.account_id = ? AND r.permissions LIKE '%administrator%' ORDER BY h.wallet`,
    )
    .all(accountId)
    .map((row) => String(row['wallet']));

const log = (s: Scene, accountId: string) =>
  s.sqlite
    .prepare(
      'SELECT actor, as_house, act, subject, detail FROM team_log WHERE account_id = ? ORDER BY seq',
    )
    .all(accountId);

/**
 * Another call changes the organization between the till's reading it and its
 * writing, as many times as asked: after each read (a batch that writes
 * nothing) the revision is raised, and `also` runs with it.
 */
function interfere(s: Scene, accountId: string, times: number, also = ''): void {
  const bump = s.sqlite.prepare(
    'UPDATE team_profiles SET revision = revision + 1 WHERE account_id = ?',
  );
  const { batch } = s.db;
  let left = times;
  s.db.batch = (async (statements: D1PreparedStatement[]) => {
    const results = await batch.call(s.db, statements);
    if (left > 0 && results.some((result) => result.results.length > 0)) {
      left -= 1;
      bump.run(accountId);
      if (also !== '') s.sqlite.exec(also);
    }
    return results;
  }) as typeof s.db.batch;
}

describe('the rules of an invitation', () => {
  it('lasts seven days', () => {
    expect(INVITATION_DAYS).toBe(7);
    expect(invitationExpiry(NOW)).toBe('2026-12-17T10:00:00.000Z');
  });

  it('draws a token of 32 random bytes in base64url, and an id of 32 hex', () => {
    const token = newToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newToken()).not.toBe(token);
    const id = invitationId();
    expect(id).toMatch(/^inv_[0-9a-f]{32}$/);
    expect(invitationId()).not.toBe(id);
  });

  it('keeps only the SHA-256 of a token, in lowercase hex', async () => {
    expect(await hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    const token = newToken();
    expect(await hashToken(token)).toBe(await hashToken(token));
    expect(await hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('reads a token and an id as they are written, and nothing else', () => {
    const token = newToken();
    expect(readToken(token)).toBe(token);
    for (const value of [`${token}x`, token.slice(1), `${token.slice(1)}+`, '', null, 7]) {
      expect(readToken(value)).toBeUndefined();
    }
    const id = invitationId();
    expect(readInvitationId(id)).toBe(id);
    for (const value of ['inv_', `req_${'0'.repeat(32)}`, `${id}0`, 7]) {
      expect(readInvitationId(value)).toBeUndefined();
    }
  });

  it('reads the email as a note: nothing or blank is null, an address is trimmed, a bad one is refused', () => {
    expect(readEmail(undefined)).toBeNull();
    expect(readEmail(null)).toBeNull();
    expect(readEmail('   ')).toBeNull();
    expect(readEmail('  ana@example.org ')).toBe('ana@example.org');
    for (const value of ['ana', 'a b@c.d', 'a@b@c', '@x', 'x@', 7, 'ana@exa\u0000mple.org']) {
      expect(readEmail(value)).toBeUndefined();
    }
    const long = `${'a'.repeat(EMAIL_MAX)}@example.org`;
    expect(readEmail(long)).toBeUndefined();
    expect(readEmail(`${'a'.repeat(EMAIL_MAX - 4)}@b.c`)).toBe(`${'a'.repeat(EMAIL_MAX - 4)}@b.c`);
  });

  it('says where an invitation stands: accepted and revoked are final, an open one expires', () => {
    const base = { acceptedAt: null, revokedAt: null, expiresAt: '2026-12-17T10:00:00.000Z' };
    expect(invitationState(base, '2026-12-10T10:00:00.000Z')).toBe('open');
    expect(invitationState(base, '2026-12-17T09:59:59.999Z')).toBe('open');
    expect(invitationState(base, '2026-12-17T10:00:00.000Z')).toBe('expired');
    expect(
      invitationState(
        { ...base, revokedAt: '2026-12-11T00:00:00.000Z' },
        '2026-12-30T00:00:00.000Z',
      ),
    ).toBe('revoked');
    expect(
      invitationState(
        { ...base, acceptedAt: '2026-12-11T00:00:00.000Z' },
        '2026-12-30T00:00:00.000Z',
      ),
    ).toBe('accepted');
  });
});

describe('migration 0032', () => {
  const names = migrationFiles();
  const at = names.indexOf('0032_community_invitations.sql');

  it('keeps the organizations and the log as they were, and adds the stand-in mark and the two acts', () => {
    const shim = sqliteD1();
    expect(at).toBeGreaterThan(0);
    for (const name of names.slice(0, at)) {
      shim.sqlite.exec(readFileSync(join(MIGRATIONS, name), 'utf8'));
    }
    seedTeam(shim.sqlite, 'acc_t_0032', 'Numen', ANA);
    const logBefore = shim.sqlite.prepare('SELECT * FROM team_log ORDER BY seq').all();
    const membersBefore = shim.sqlite.prepare('SELECT * FROM team_members').all();
    expect(logBefore).toHaveLength(1);

    shim.sqlite.exec(readFileSync(join(MIGRATIONS, names[at] as string), 'utf8'));

    expect(shim.sqlite.prepare('SELECT * FROM team_log ORDER BY seq').all()).toEqual(logBefore);
    expect(shim.sqlite.prepare('SELECT * FROM team_members').all()).toEqual(
      membersBefore.map((row) => ({ ...(row as object), stand_in: 0 })),
    );
    expect(shim.sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    // The log still refuses to be changed, and the founding trigger is still there.
    expect(() => shim.sqlite.exec('DELETE FROM team_log')).toThrow(/log is kept/);
    expect(
      shim.sqlite
        .prepare("SELECT name FROM sqlite_master WHERE name = 'team_members_founded_as_before'")
        .all(),
    ).toHaveLength(1);
    const insertLog = shim.sqlite.prepare(
      "INSERT INTO team_log (account_id, at, actor, as_house, act) VALUES ('acc_t_0032', ?, ?, 0, ?)",
    );
    const when = '2026-12-10T10:00:00.000Z';
    for (const act of ['invitation-accepted', 'stand-in-appointed', 'agent-token-revoked']) {
      expect(() => insertLog.run(when, ANA, act)).not.toThrow();
    }
    expect(() => insertLog.run(when, ANA, 'invented')).toThrow();
  });

  it('holds the rules of the invitation and of the stand-in mark in the tables themselves', async () => {
    const s = scene();
    const id = await opened(s);
    const row = (extra = '') =>
      `INSERT INTO community_invitations (id, community_id, community_name, token_hash, created_by, created_at, expires_at${extra ? `, ${extra.split('=')[0]}` : ''})
       VALUES ('inv_${'0a'.repeat(16)}', '${COMMUNITY}', '${NAME}', '${'ab'.repeat(32)}', '${ORACLE}', '2026-12-10T10:00:00.000Z', '2026-12-17T10:00:00.000Z'${extra ? `, ${extra.split('=')[1]}` : ''})`;
    expect(() => s.sqlite.exec(row())).not.toThrow();
    // one row per token
    expect(() =>
      s.sqlite.exec(
        row()
          .replace('inv_0a0a', 'inv_0b0b')
          .replace('inv_' + '0a'.repeat(16), 'inv_' + '0b'.repeat(16)),
      ),
    ).toThrow(/UNIQUE/);
    // accepted or revoked, never both; accepted_by goes with accepted_at
    expect(() =>
      s.sqlite.exec(
        `UPDATE community_invitations SET accepted_at = '2026-12-11T00:00:00.000Z', revoked_at = '2026-12-11T00:00:00.000Z', accepted_by = '${ANA}'`,
      ),
    ).toThrow();
    expect(() =>
      s.sqlite.exec(`UPDATE community_invitations SET accepted_at = '2026-12-11T00:00:00.000Z'`),
    ).toThrow();
    // a decided invitation is kept as it was; an open one cannot change what it says
    s.sqlite.exec(`UPDATE community_invitations SET revoked_at = '2026-12-11T00:00:00.000Z'`);
    expect(() => s.sqlite.exec(`UPDATE community_invitations SET revoked_at = NULL`)).toThrow(
      /kept as it was/,
    );
    // a stand-in is an owner, never the other way round
    s.sqlite.exec(
      `INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner, stand_in)
       VALUES ('${id}', '${MARIA}', 'admin', '${ORACLE}', '2026-12-10T10:00:00.000Z', 1, 1)`,
    );
    expect(() =>
      s.sqlite.exec(
        `INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner, stand_in)
         VALUES ('${id}', '${STRANGER}', 'member', '${ORACLE}', '2026-12-10T10:00:00.000Z', 0, 1)`,
      ),
    ).toThrow();
  });
});

describe('inviting someone to run a community', () => {
  it('answers the invitation and its token, once; the till keeps only the hash', async () => {
    const s = scene();
    const answer = await invite(s, COMMUNITY, ' ana@example.org ');
    expect(answer.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(answer.invitation).toEqual({
      id: expect.stringMatching(/^inv_[0-9a-f]{32}$/),
      communityId: COMMUNITY,
      email: 'ana@example.org',
      createdBy: ORACLE,
      createdAt: NOW.toISOString(),
      expiresAt: '2026-12-17T10:00:00.000Z',
      acceptedBy: null,
      acceptedAt: null,
      revokedAt: null,
      state: 'open',
    });
    const stored = s.sqlite.prepare('SELECT * FROM community_invitations').all();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      community_name: NAME,
      token_hash: await hashToken(answer.token),
      account_id: null,
      email: 'ana@example.org',
    });
    expect(JSON.stringify(stored)).not.toContain(answer.token);
    // no organization was opened by inviting
    expect(s.sqlite.prepare('SELECT * FROM team_profiles').all()).toEqual([]);
  });

  it('records the community’s account when its organization is open, and no email when none is sent', async () => {
    const s = scene();
    const id = await opened(s);
    const { invitation } = await invite(s);
    expect(invitation.email).toBeNull();
    expect(s.sqlite.prepare('SELECT account_id FROM community_invitations').get()).toEqual({
      account_id: id,
    });
  });

  it('is the house’s alone: a session that is not an Oracle’s is refused', async () => {
    const s = scene();
    expect(await s.desk.inviteOwner(ANA, false, COMMUNITY, NAME)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notHouse],
    });
    expect(await s.desk.inviteOwner(ANA, undefined, COMMUNITY, NAME)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notHouse],
    });
    expect(s.sqlite.prepare('SELECT * FROM community_invitations').all()).toEqual([]);
  });

  it('names every bad field at once', async () => {
    const s = scene();
    expect(await s.desk.inviteOwner('x', 'yes', 'No Good', '', 'not an email')).toEqual({
      ok: false,
      problems: [
        PROBLEMS.wallet,
        ORG_PROBLEMS.house,
        COMMUNITY_PROBLEMS.community,
        PROBLEMS.name,
        INVITATION_PROBLEMS.email,
      ],
    });
  });

  it('refuses a second invitation while one is open, and allows it once that one is revoked or has expired', async () => {
    const s = scene();
    const first = await invite(s);
    expect(await s.desk.inviteOwner(ORACLE, true, COMMUNITY, NAME)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.openInvitation],
    });
    // another community is not in the way
    expect((await invite(s, 'other-place')).invitation.communityId).toBe('other-place');
    await s.desk.revokeInvitation(ORACLE, true, first.invitation.id);
    const second = await invite(s);
    expect(second.invitation.id).not.toBe(first.invitation.id);
    expect(second.token).not.toBe(first.token);
    days(INVITATION_DAYS + 1);
    const third = await invite(s);
    expect(third.invitation.state).toBe('open');
    expect(
      s.sqlite
        .prepare('SELECT count(*) AS n FROM community_invitations WHERE community_id = ?')
        .get(COMMUNITY),
    ).toEqual({ n: 3 });
  });

  it('refuses a community that has an owner, and allows one that only has stand-ins', async () => {
    const s = scene();
    await standIn(s);
    expect((await invite(s)).invitation.state).toBe('open');
    const taken = scene();
    const id = await opened(taken, 'taken');
    taken.sqlite
      .prepare(
        "INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner) VALUES (?, ?, 'admin', ?, ?, 1)",
      )
      .run(id, MARIA, ORACLE, NOW.toISOString());
    expect(await taken.desk.inviteOwner(ORACLE, true, 'taken', NAME)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.hasOwner],
    });
  });
});

describe('the invitations of a community', () => {
  it('lists them newest first, without tokens, to the house', async () => {
    const s = scene();
    const first = await invite(s);
    await s.desk.revokeInvitation(ORACLE, true, first.invitation.id);
    days(1);
    const second = await invite(s, COMMUNITY, 'ana@example.org');
    await invite(s, 'other-place');
    const list = await s.desk.communityInvitations(ORACLE, true, COMMUNITY);
    expect(list.ok && list.invitations.map((one) => [one.id, one.state])).toEqual([
      [second.invitation.id, 'open'],
      [first.invitation.id, 'revoked'],
    ]);
    expect(JSON.stringify(list)).not.toContain(first.token);
    expect(JSON.stringify(list)).not.toContain(second.token);
    expect(JSON.stringify(list)).not.toContain('token');
    expect(await s.desk.communityInvitations(ORACLE, true, 'nobody-here')).toEqual({
      ok: true,
      invitations: [],
    });
  });

  it('shows an expired one as expired', async () => {
    const s = scene();
    await invite(s);
    days(INVITATION_DAYS);
    const list = await s.desk.communityInvitations(ORACLE, true, COMMUNITY);
    expect(list.ok && list.invitations[0]?.state).toBe('expired');
  });

  it('is the house’s alone, and names bad fields', async () => {
    const s = scene();
    await invite(s);
    expect(await s.desk.communityInvitations(ANA, false, COMMUNITY)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notHouse],
    });
    expect(await s.desk.communityInvitations('x', 1, 'No Good')).toEqual({
      ok: false,
      problems: [PROBLEMS.wallet, ORG_PROBLEMS.house, COMMUNITY_PROBLEMS.community],
    });
  });
});

describe('withdrawing an invitation', () => {
  it('revokes an open one, once', async () => {
    const s = scene();
    const { invitation } = await invite(s);
    days(1);
    const revoked = await s.desk.revokeInvitation(ORACLE, true, invitation.id);
    expect(revoked).toEqual({
      ok: true,
      invitation: {
        ...invitation,
        revokedAt: Date.now() && new Date().toISOString(),
        state: 'revoked',
      },
    });
    expect(await s.desk.revokeInvitation(ORACLE, true, invitation.id)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
  });

  it('refuses an invitation that was accepted or has expired, one that is not there, and a stranger to the house', async () => {
    const s = scene();
    const accepted = await invite(s);
    await s.desk.acceptInvitation(ANA, accepted.token);
    expect(await s.desk.revokeInvitation(ORACLE, true, accepted.invitation.id)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
    const other = await invite(s, 'other-place');
    days(INVITATION_DAYS);
    expect(await s.desk.revokeInvitation(ORACLE, true, other.invitation.id)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
    expect(await s.desk.revokeInvitation(ORACLE, true, invitationId())).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.noSuchInvitation],
    });
    expect(await s.desk.revokeInvitation(ANA, false, other.invitation.id)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notHouse],
    });
    expect(await s.desk.revokeInvitation('x', 'yes', 'nope')).toEqual({
      ok: false,
      problems: [PROBLEMS.wallet, ORG_PROBLEMS.house, INVITATION_PROBLEMS.invitationId],
    });
  });

  it('loses a race to whoever decided it first', async () => {
    const s = scene();
    const { invitation } = await invite(s);
    const { batch } = s.db;
    s.db.batch = ((statements: D1PreparedStatement[]) => {
      s.sqlite.exec(
        `UPDATE community_invitations SET revoked_at = '${NOW.toISOString()}' WHERE id = '${invitation.id}'`,
      );
      return batch.call(s.db, statements);
    }) as typeof s.db.batch;
    expect(await s.desk.revokeInvitation(ORACLE, true, invitation.id)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
  });
});

describe('reading an invitation', () => {
  it('shows what the link is for, and where it stands, to anyone holding it', async () => {
    const s = scene();
    const { token, invitation } = await invite(s);
    const preview = {
      communityId: COMMUNITY,
      communityName: NAME,
      expiresAt: invitation.expiresAt,
      state: 'open',
    };
    expect(await s.desk.readInvitation(token)).toEqual({ ok: true, invitation: preview });
    days(INVITATION_DAYS);
    expect(await s.desk.readInvitation(token)).toEqual({
      ok: true,
      invitation: { ...preview, state: 'expired' },
    });
  });

  it('says revoked and accepted, and nothing about who or for whom', async () => {
    const s = scene();
    const revoked = await invite(s, 'one');
    await s.desk.revokeInvitation(ORACLE, true, revoked.invitation.id);
    const accepted = await invite(s, 'two', 'ana@example.org');
    await s.desk.acceptInvitation(ANA, accepted.token);
    const one = await s.desk.readInvitation(revoked.token);
    const two = await s.desk.readInvitation(accepted.token);
    expect(one.ok && one.invitation.state).toBe('revoked');
    expect(two.ok && two.invitation.state).toBe('accepted');
    expect(JSON.stringify(two)).not.toContain('ana@example.org');
    expect(JSON.stringify(two)).not.toContain(ANA);
  });

  it('refuses what is not a token and a token nobody holds', async () => {
    const s = scene();
    await invite(s);
    expect(await s.desk.readInvitation('nope')).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.token],
    });
    expect(await s.desk.readInvitation(newToken())).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.noSuchInvitation],
    });
  });
});

describe('accepting an invitation', () => {
  it('opens the organization, makes the wallet its owner holding the administrator role, and logs it', async () => {
    const s = scene();
    const { token, invitation } = await invite(s);
    const accepted = await s.desk.acceptInvitation(ANA, token);
    const id = await communityAccountId(COMMUNITY);
    expect(accepted).toEqual({
      ok: true,
      accountId: id,
      invitation: {
        ...invitation,
        acceptedBy: ANA,
        acceptedAt: NOW.toISOString(),
        state: 'accepted',
      },
    });
    // The Oracle who invited opened it, as the house does for an accepted claim.
    expect(membersOf(s, id)).toEqual([
      { wallet: ORACLE, owner: 0, stand_in: 0, role: 'admin' },
      { wallet: ANA, owner: 1, stand_in: 0, role: 'admin' },
    ]);
    expect(administrators(s, id)).toEqual([ORACLE, ANA]);
    expect(
      s.sqlite
        .prepare('SELECT accepted_by, accepted_at, account_id FROM community_invitations')
        .get(),
    ).toEqual({
      accepted_by: ANA,
      accepted_at: NOW.toISOString(),
      account_id: id,
    });
    const acts = log(s, id);
    expect(acts.map((line) => line['act'])).toEqual([
      'organization-created',
      'member-added', // the Oracle, as the house joins what it opens
      'role-given',
      'member-added',
      'role-given',
      'invitation-accepted',
    ]);
    expect(acts.at(-1)).toEqual({
      actor: ANA,
      as_house: 0,
      act: 'invitation-accepted',
      subject: ANA,
      detail: JSON.stringify({ invitation: invitation.id }),
    });
    // the member added is written as added by the Oracle who invited, in the house's name
    expect(acts[3]).toMatchObject({ actor: ORACLE, as_house: 1, subject: ANA });
  });

  it('accepts as itself when the wallet is an Oracle’s: never as the house', async () => {
    const s = scene();
    const { token } = await invite(s);
    // Oracle Two's session carries house:true on every other act; here there is no such flag.
    expect(await s.desk.acceptInvitation(ORACLE_TWO, token)).toMatchObject({ ok: true });
    const id = await communityAccountId(COMMUNITY);
    const mine = log(s, id).filter((line) => line['act'] === 'invitation-accepted');
    expect(mine).toEqual([expect.objectContaining({ actor: ORACLE_TWO, as_house: 0 })]);
    expect(membersOf(s, id).find((row) => row['wallet'] === ORACLE_TWO)).toMatchObject({
      owner: 1,
    });
  });

  it('lets the Oracle who invited accept their own invitation: the stand-in way, at once', async () => {
    const s = scene();
    const { token } = await invite(s);
    expect(await s.desk.acceptInvitation(ORACLE, token)).toMatchObject({ ok: true });
    const id = await communityAccountId(COMMUNITY);
    expect(membersOf(s, id)).toEqual([{ wallet: ORACLE, owner: 1, stand_in: 0, role: 'admin' }]);
    expect(administrators(s, id)).toEqual([ORACLE]);
  });

  it('marks a member already in, and gives the role only once', async () => {
    const s = scene();
    const id = await opened(s);
    await s.desk.setMember(ORACLE, id, ANA, 'member', true);
    const { token } = await invite(s);
    expect(await s.desk.acceptInvitation(ANA, token)).toMatchObject({ ok: true });
    expect(membersOf(s, id).find((row) => row['wallet'] === ANA)).toMatchObject({
      owner: 1,
      stand_in: 0,
    });
    expect(administrators(s, id)).toContain(ANA);
  });

  it('makes the person the owner and the stand-ins administrators', async () => {
    const s = scene();
    await standIn(s, ORACLE);
    await standIn(s, ORACLE_TWO);
    const id = await communityAccountId(COMMUNITY);
    expect(membersOf(s, id)).toEqual(
      [
        { wallet: ORACLE_TWO, owner: 1, stand_in: 1, role: 'admin' },
        { wallet: ORACLE, owner: 1, stand_in: 1, role: 'admin' },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    const { token } = await invite(s);
    expect(await s.desk.acceptInvitation(ANA, token)).toMatchObject({ ok: true });
    expect(membersOf(s, id)).toEqual(
      [
        { wallet: ANA, owner: 1, stand_in: 0, role: 'admin' },
        { wallet: ORACLE_TWO, owner: 0, stand_in: 0, role: 'admin' },
        { wallet: ORACLE, owner: 0, stand_in: 0, role: 'admin' },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    // they still hold the administrator role: administrators, not owners
    expect(administrators(s, id)).toEqual([ANA, ORACLE, ORACLE_TWO].sort());
    const accepted = log(s, id).at(-1);
    expect(accepted?.['act']).toBe('invitation-accepted');
    expect(JSON.parse(String(accepted?.['detail']))).toMatchObject({
      standIns: [ORACLE, ORACLE_TWO].sort().join(','),
    });
  });

  it('turns the stand-in who accepts into the real owner', async () => {
    const s = scene();
    await standIn(s);
    const { token } = await invite(s);
    expect(await s.desk.acceptInvitation(ORACLE, token)).toMatchObject({ ok: true });
    const id = await communityAccountId(COMMUNITY);
    expect(membersOf(s, id)).toEqual([{ wallet: ORACLE, owner: 1, stand_in: 0, role: 'admin' }]);
    expect(await s.desk.myCommunityRequests(STRANGER, COMMUNITY)).toMatchObject({
      standing: { member: false, hasOwner: true, heldByStandIn: false },
    });
  });

  it('refuses an invitation accepted, revoked or expired, a token nobody holds, and bad fields', async () => {
    const s = scene();
    const used = await invite(s, 'one');
    await s.desk.acceptInvitation(ANA, used.token);
    expect(await s.desk.acceptInvitation(MARIA, used.token)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
    const revoked = await invite(s, 'two');
    await s.desk.revokeInvitation(ORACLE, true, revoked.invitation.id);
    expect(await s.desk.acceptInvitation(ANA, revoked.token)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
    const late = await invite(s, 'three');
    days(INVITATION_DAYS);
    expect(await s.desk.acceptInvitation(ANA, late.token)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
    expect(await s.desk.acceptInvitation(ANA, newToken())).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.noSuchInvitation],
    });
    expect(await s.desk.acceptInvitation('x', 'nope')).toEqual({
      ok: false,
      problems: [PROBLEMS.wallet, INVITATION_PROBLEMS.token],
    });
    // nothing was opened for the refused ones
    expect(membersOf(s, await communityAccountId('two'))).toEqual([]);
    expect(membersOf(s, await communityAccountId('three'))).toEqual([]);
  });

  it('refuses when the community has an owner already, and leaves the invitation open', async () => {
    const s = scene();
    const { token } = await invite(s);
    const id = await opened(s);
    s.sqlite
      .prepare(
        "INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner) VALUES (?, ?, 'admin', ?, ?, 1)",
      )
      .run(id, MARIA, ORACLE, NOW.toISOString());
    expect(await s.desk.acceptInvitation(ANA, token)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.hasOwner],
    });
    const read = await s.desk.readInvitation(token);
    expect(read.ok && read.invitation.state).toBe('open');
  });

  it('says why when the organization cannot be opened', async () => {
    const s = scene();
    // a name the register may hold but an organization may not carry
    const token = newToken();
    s.sqlite
      .prepare(
        `INSERT INTO community_invitations (id, community_id, community_name, token_hash, created_by, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        invitationId(),
        COMMUNITY,
        'N'.repeat(100),
        await hashToken(token),
        ORACLE,
        NOW.toISOString(),
        invitationExpiry(NOW),
      );
    expect(await s.desk.acceptInvitation(ANA, token)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.noOrganization, PROBLEMS.name],
    });
  });

  it('tries again when the organization changed meanwhile, and says so when it keeps changing', async () => {
    const s = scene();
    const id = await opened(s);
    const { token } = await invite(s);
    interfere(s, id, 1);
    expect(await s.desk.acceptInvitation(ANA, token)).toMatchObject({ ok: true });
    const t = scene();
    const other = await opened(t);
    const second = await invite(t);
    interfere(t, other, 3);
    expect(await t.desk.acceptInvitation(ANA, second.token)).toEqual({
      ok: false,
      problems: [PROBLEMS.meanwhile],
    });
    expect(membersOf(t, other).find((row) => row['wallet'] === ANA)).toBeUndefined();
    const read = await t.desk.readInvitation(second.token);
    expect(read.ok && read.invitation.state).toBe('open');
  });

  it('refuses, on the second try, an invitation that was decided meanwhile', async () => {
    const s = scene();
    const id = await opened(s);
    const { token, invitation } = await invite(s);
    interfere(
      s,
      id,
      1,
      `UPDATE community_invitations SET revoked_at = '${NOW.toISOString()}' WHERE id = '${invitation.id}'`,
    );
    expect(await s.desk.acceptInvitation(ANA, token)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notOpen],
    });
  });

  it('closes the door to «Es mi comunidad» once the person has accepted', async () => {
    const s = scene();
    const { token } = await invite(s);
    await s.desk.acceptInvitation(ANA, token);
    expect(await s.desk.requestCommunity(MARIA, COMMUNITY, 'claim')).toEqual({
      ok: false,
      problems: [REQUEST_PROBLEMS.hasOwner],
    });
  });
});

describe('naming an Oracle as the owner for the time being', () => {
  it('opens the organization and makes the Oracle an owner marked as a stand-in, holding the administrator role', async () => {
    const s = scene();
    const answer = await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE_TWO, NAME);
    const id = await communityAccountId(COMMUNITY);
    expect(answer).toEqual({ ok: true, communityId: COMMUNITY, accountId: id, wallet: ORACLE_TWO });
    expect(membersOf(s, id)).toEqual(
      [
        { wallet: ORACLE_TWO, owner: 1, stand_in: 1, role: 'admin' },
        { wallet: ORACLE, owner: 0, stand_in: 0, role: 'admin' },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    expect(administrators(s, id)).toEqual([ORACLE, ORACLE_TWO].sort());
    expect(log(s, id).at(-1)).toEqual({
      actor: ORACLE,
      as_house: 1,
      act: 'stand-in-appointed',
      subject: ORACLE_TWO,
      detail: null,
    });
  });

  it('marks the Oracle who is already a member, the one who opened it', async () => {
    const s = scene();
    const id = await opened(s);
    await standIn(s, ORACLE);
    expect(membersOf(s, id)).toEqual([{ wallet: ORACLE, owner: 1, stand_in: 1, role: 'admin' }]);
    expect(administrators(s, id)).toEqual([ORACLE]);
  });

  it('changes nothing when the Oracle is one already', async () => {
    const s = scene();
    await standIn(s, ORACLE_TWO);
    const id = await communityAccountId(COMMUNITY);
    const before = log(s, id).length;
    await standIn(s, ORACLE_TWO);
    expect(log(s, id)).toHaveLength(before);
  });

  it('needs the name only to open the organization', async () => {
    const s = scene();
    expect(await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.noOrganization, PROBLEMS.name],
    });
    await opened(s);
    expect(await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE)).toMatchObject({
      ok: true,
    });
  });

  it('is the house’s alone, names bad fields, and refuses a community with an owner', async () => {
    const s = scene();
    expect(await s.desk.appointStandIn(ANA, false, COMMUNITY, ANA, NAME)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.notHouse],
    });
    expect(await s.desk.appointStandIn('x', 'yes', 'No Good', 'y')).toEqual({
      ok: false,
      problems: [
        PROBLEMS.wallet,
        ORG_PROBLEMS.house,
        COMMUNITY_PROBLEMS.community,
        PROBLEMS.wallet,
      ],
    });
    const { token } = await invite(s);
    await s.desk.acceptInvitation(ANA, token);
    expect(await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE_TWO, NAME)).toEqual({
      ok: false,
      problems: [INVITATION_PROBLEMS.hasOwner],
    });
  });

  it('tries again when the organization changed meanwhile, and says so when it keeps changing', async () => {
    const s = scene();
    const id = await opened(s);
    interfere(s, id, 1);
    expect(await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE_TWO, NAME)).toMatchObject({
      ok: true,
    });
    const t = scene();
    const other = await opened(t);
    interfere(t, other, 3);
    expect(await t.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE_TWO, NAME)).toEqual({
      ok: false,
      problems: [PROBLEMS.meanwhile],
    });
  });
});

describe('a community held by a stand-in', () => {
  it('says so in where the wallet stands, and only while every owner is a stand-in', async () => {
    const s = scene();
    const standing = async () => {
      const answer = await s.desk.myCommunityRequests(STRANGER, COMMUNITY);
      return answer.ok ? answer.standing : undefined;
    };
    expect(await standing()).toEqual({ member: false, hasOwner: false, heldByStandIn: false });
    await standIn(s);
    expect(await standing()).toEqual({ member: false, hasOwner: true, heldByStandIn: true });
    const id = await communityAccountId(COMMUNITY);
    s.sqlite
      .prepare(
        "INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner) VALUES (?, ?, 'admin', ?, ?, 1)",
      )
      .run(id, MARIA, ORACLE, NOW.toISOString());
    expect(await standing()).toEqual({ member: false, hasOwner: true, heldByStandIn: false });
  });

  it('may be claimed; the claim accepted makes the claimant the owner and the stand-ins administrators', async () => {
    const s = scene();
    await standIn(s);
    const id = await communityAccountId(COMMUNITY);
    const claim = await s.desk.requestCommunity(MARIA, COMMUNITY, 'claim', 'Es nuestra');
    if (!claim.ok) throw new Error(claim.problems.join());
    // the join of a stranger is still fine, and a member asks nothing
    expect(await s.desk.requestCommunity(ORACLE, COMMUNITY, 'claim')).toEqual({
      ok: false,
      problems: [REQUEST_PROBLEMS.member],
    });
    const decided = await s.desk.decideCommunityRequest(ORACLE, claim.request.id, true, true);
    expect(decided).toMatchObject({ ok: true, request: { state: 'accepted' } });
    expect(membersOf(s, id)).toEqual(
      [
        { wallet: MARIA, owner: 1, stand_in: 0, role: 'admin' },
        { wallet: ORACLE, owner: 0, stand_in: 0, role: 'admin' },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    expect(await s.desk.requestCommunity(STRANGER, COMMUNITY, 'claim')).toEqual({
      ok: false,
      problems: [REQUEST_PROBLEMS.hasOwner],
    });
    expect(await s.desk.myCommunityRequests(STRANGER, COMMUNITY)).toMatchObject({
      standing: { hasOwner: true, heldByStandIn: false },
    });
  });

  it('is claimed by the stand-in themselves: they become the real owner', async () => {
    const s = scene();
    await standIn(s, ORACLE_TWO);
    const id = await communityAccountId(COMMUNITY);
    // an Oracle's own wallet is a member, so it asks nothing: the claim comes from a member only through the house
    s.sqlite.exec(
      `INSERT INTO community_requests (id, community_id, wallet, kind, created_at)
       VALUES ('req_${'0c'.repeat(16)}', '${COMMUNITY}', '${ORACLE_TWO}', 'claim', '${NOW.toISOString()}')`,
    );
    expect(
      await s.desk.decideCommunityRequest(ORACLE, `req_${'0c'.repeat(16)}`, true, true),
    ).toMatchObject({ ok: true });
    expect(membersOf(s, id).find((row) => row['wallet'] === ORACLE_TWO)).toMatchObject({
      owner: 1,
      stand_in: 0,
    });
  });
});

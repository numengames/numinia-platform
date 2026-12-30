/**
 * Creating a community (2026-12-09) in the fixture desk: an Oracle invites the
 * person who will run a community or names an Oracle for the time being (a
 * stand-in); the invited person accepts and becomes the owner; a claim finds a
 * community held by a stand-in open to it. A fake of the till (apps/till),
 * pinned here the way the till pins its own.
 */

import { describe, expect, it } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import type { AccountDesk, DeskLogAnswer, DeskRolesAnswer } from '../accounts';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';
import {
  INVITATION_DAYS,
  INVITATION_PROBLEMS,
  hashInvitationToken,
} from '../community-invitations';
import { REQUEST_PROBLEMS } from '../community-requests';
import { communityAccountId } from '../community-teams';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const ORACLE = wallet('99');
const ORACLE_TWO = wallet('88');
const ANA = wallet('ab');
const MARIA = wallet('cd');
const STRANGER = wallet('ef');
const START = new Date('2026-12-10T10:00:00.000Z');
const COMMUNITY = 'madrid-game';
const NAME = 'Madrid Game';
const seed = deskSeed as unknown as AccountsSeed;

type Loose = {
  [K in keyof AccountDesk]: (...args: unknown[]) => ReturnType<AccountDesk[K]>;
};

function scene() {
  let clock = START;
  const desk = createAccountsFixtureDesk(seed, () => clock) as unknown as Loose;
  return {
    desk,
    days: (n: number): void => {
      clock = new Date(clock.getTime() + n * 86_400_000);
    },
  };
}
type Scene = ReturnType<typeof scene>;

const problems = (answer: unknown): string[] =>
  (answer as { ok: false; problems: string[] }).problems;

async function invite(s: Scene, community = COMMUNITY, email?: string) {
  const answer = await s.desk.inviteOwner(ORACLE, true, community, NAME, email);
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer;
}

async function standIn(s: Scene, oracle: string) {
  const answer = await s.desk.appointStandIn(ORACLE, true, COMMUNITY, oracle, NAME);
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer;
}

const members = async (s: Scene, community = COMMUNITY) => {
  const id = await communityAccountId(community);
  const answer = (await s.desk.roles(ORACLE, id, true)) as DeskRolesAnswer;
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer.members
    .map((member) => ({ wallet: member.wallet, owner: member.owner }))
    .sort((a, b) => a.wallet.localeCompare(b.wallet));
};

/** The log's acts oldest first, the house's own read of it left out. */
const logOf = async (s: Scene, who: string, community = COMMUNITY) => {
  const id = await communityAccountId(community);
  const answer = (await s.desk.log(who, id, false)) as DeskLogAnswer;
  if (!answer.ok) throw new Error(answer.problems.join());
  return [...answer.lines].filter((line) => line.act !== 'house-read').reverse();
};

describe('inviting someone to run a community', () => {
  it('answers the invitation and its token, once; the list never shows the token', async () => {
    const s = scene();
    const { invitation, token } = await invite(s, COMMUNITY, ' ana@example.org ');
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(invitation).toEqual({
      id: expect.stringMatching(/^inv_[0-9a-f]{32}$/),
      communityId: COMMUNITY,
      email: 'ana@example.org',
      createdBy: ORACLE,
      createdAt: START.toISOString(),
      expiresAt: '2026-12-17T10:00:00.000Z',
      acceptedBy: null,
      acceptedAt: null,
      revokedAt: null,
      state: 'open',
    });
    const list = await s.desk.communityInvitations(ORACLE, true, COMMUNITY);
    expect(list).toEqual({ ok: true, invitations: [invitation] });
    expect(JSON.stringify(list)).not.toContain(token);
    expect(JSON.stringify(list)).not.toContain(await hashInvitationToken(token));
    expect(JSON.stringify(list)).not.toContain(NAME);
    expect((await invite(s, 'other-place')).invitation.email).toBeNull();
  });

  it('is the house’s alone and names every bad field', async () => {
    const s = scene();
    expect(problems(await s.desk.inviteOwner(ANA, false, COMMUNITY, NAME))).toEqual([
      INVITATION_PROBLEMS.notHouse,
    ]);
    expect(problems(await s.desk.inviteOwner('x', 'yes', 'No Good', '', 'not an email'))).toEqual([
      'wallet must be a lowercase 0x address',
      'house must be true or false',
      'communityId must be a community id',
      'name must be 1 to 60 characters',
      INVITATION_PROBLEMS.email,
    ]);
    expect(problems(await s.desk.communityInvitations(ANA, false, COMMUNITY))).toEqual([
      INVITATION_PROBLEMS.notHouse,
    ]);
    expect(problems(await s.desk.communityInvitations('x', 1, 'No Good'))).toEqual([
      'wallet must be a lowercase 0x address',
      'house must be true or false',
      'communityId must be a community id',
    ]);
  });

  it('refuses a second one while one is open; allows it once revoked or expired', async () => {
    const s = scene();
    const first = await invite(s);
    expect(problems(await s.desk.inviteOwner(ORACLE, true, COMMUNITY, NAME))).toEqual([
      INVITATION_PROBLEMS.openInvitation,
    ]);
    await invite(s, 'other-place');
    await s.desk.revokeInvitation(ORACLE, true, first.invitation.id);
    s.days(1);
    const second = await invite(s);
    s.days(INVITATION_DAYS);
    const third = await invite(s);
    const list = await s.desk.communityInvitations(ORACLE, true, COMMUNITY);
    expect(list.ok && list.invitations.map((one) => [one.id, one.state])).toEqual([
      [third.invitation.id, 'open'],
      [second.invitation.id, 'expired'],
      [first.invitation.id, 'revoked'],
    ]);
    expect(await s.desk.communityInvitations(ORACLE, true, 'nobody-here')).toEqual({
      ok: true,
      invitations: [],
    });
  });

  it('allows a community that only has stand-ins, and refuses one that has an owner', async () => {
    const s = scene();
    await standIn(s, ORACLE_TWO);
    expect((await invite(s)).invitation.state).toBe('open');
    const taken = scene();
    const claim = await taken.desk.requestCommunity(MARIA, 'taken', 'claim');
    if (!claim.ok) throw new Error('claim');
    await taken.desk.decideCommunityRequest(ORACLE, claim.request.id, true, true, 'Taken');
    expect(problems(await taken.desk.inviteOwner(ORACLE, true, 'taken', 'Taken'))).toEqual([
      INVITATION_PROBLEMS.hasOwner,
    ]);
  });
});

describe('withdrawing and reading an invitation', () => {
  it('revokes an open one, once; refuses the rest, in the till’s words', async () => {
    const s = scene();
    const { invitation } = await invite(s);
    s.days(1);
    const revoked = await s.desk.revokeInvitation(ORACLE, true, invitation.id);
    expect(revoked).toEqual({
      ok: true,
      invitation: { ...invitation, revokedAt: '2026-12-11T10:00:00.000Z', state: 'revoked' },
    });
    expect(problems(await s.desk.revokeInvitation(ORACLE, true, invitation.id))).toEqual([
      INVITATION_PROBLEMS.notOpen,
    ]);
    expect(problems(await s.desk.revokeInvitation(ORACLE, true, `inv_${'1'.repeat(32)}`))).toEqual([
      INVITATION_PROBLEMS.noSuchInvitation,
    ]);
    expect(problems(await s.desk.revokeInvitation(ANA, false, invitation.id))).toEqual([
      INVITATION_PROBLEMS.notHouse,
    ]);
    expect(problems(await s.desk.revokeInvitation('x', 'yes', 'nope'))).toEqual([
      'wallet must be a lowercase 0x address',
      'house must be true or false',
      INVITATION_PROBLEMS.invitationId,
    ]);
  });

  it('shows anyone holding the link what it is for and where it stands, and nothing of who', async () => {
    const s = scene();
    const { token, invitation } = await invite(s, COMMUNITY, 'ana@example.org');
    const preview = {
      communityId: COMMUNITY,
      communityName: NAME,
      expiresAt: invitation.expiresAt,
      state: 'open',
    };
    expect(await s.desk.readInvitation(token)).toEqual({ ok: true, invitation: preview });
    s.days(INVITATION_DAYS);
    const late = await s.desk.readInvitation(token);
    expect(late.ok && late.invitation.state).toBe('expired');
    await s.desk.acceptInvitation(ANA, (await invite(s)).token);
    expect(JSON.stringify(late)).not.toContain('ana@example.org');
    expect(problems(await s.desk.readInvitation('nope'))).toEqual([INVITATION_PROBLEMS.token]);
    expect(problems(await s.desk.readInvitation('a'.repeat(43)))).toEqual([
      INVITATION_PROBLEMS.noSuchInvitation,
    ]);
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
        acceptedAt: START.toISOString(),
        state: 'accepted',
      },
    });
    // The Oracle who invited opened it, as the house does for an accepted claim.
    expect(await members(s)).toEqual(
      [
        { wallet: ANA, owner: true },
        { wallet: ORACLE, owner: false },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    const detail = (await s.desk.roles(ORACLE, id, true)) as DeskRolesAnswer;
    if (!detail.ok) throw new Error(detail.problems.join());
    const administration = detail.roles.find((role) =>
      role.permissions.includes('administrator'),
    )?.id;
    expect(administration).toBeDefined();
    expect(detail.members.every((m) => m.roleIds.includes(administration as string))).toBe(true);
    const log = await logOf(s, ANA);
    expect(log.map((line) => line.act)).toEqual([
      'organization-created',
      'member-added',
      'role-given',
      'member-added',
      'role-given',
      'invitation-accepted',
    ]);
    expect(log.slice(1, 5).map((line) => line.subject)).toEqual([ORACLE, ORACLE, ANA, ANA]);
    expect(log.at(-1)).toMatchObject({
      actor: ANA,
      asHouse: false,
      subject: ANA,
      detail: { invitation: invitation.id },
    });
    expect(log.at(-3)).toMatchObject({ actor: ORACLE, asHouse: true, subject: ANA });
  });

  it('accepts as itself when the wallet is an Oracle’s: never as the house', async () => {
    const s = scene();
    const { token } = await invite(s);
    expect((await s.desk.acceptInvitation(ORACLE_TWO, token)).ok).toBe(true);
    const log = await logOf(s, ORACLE_TWO);
    expect(log.at(-1)).toMatchObject({
      act: 'invitation-accepted',
      actor: ORACLE_TWO,
      asHouse: false,
    });
    expect((await members(s)).find((m) => m.wallet === ORACLE_TWO)?.owner).toBe(true);
  });

  it('makes the person the owner and the stand-ins administrators', async () => {
    const s = scene();
    await standIn(s, ORACLE_TWO);
    await standIn(s, ORACLE);
    const standing = (await s.desk.myCommunityRequests(STRANGER, COMMUNITY)) as {
      ok: true;
      standing: unknown;
    };
    expect(standing.standing).toEqual({ member: false, hasOwner: true, heldByStandIn: true });
    const { token } = await invite(s);
    expect((await s.desk.acceptInvitation(ANA, token)).ok).toBe(true);
    expect(await members(s)).toEqual(
      [
        { wallet: ANA, owner: true },
        { wallet: ORACLE_TWO, owner: false },
        { wallet: ORACLE, owner: false },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    const log = await logOf(s, ANA);
    expect(log.at(-1)?.detail).toEqual({
      invitation: expect.stringMatching(/^inv_/),
      standIns: [ORACLE, ORACLE_TWO].sort().join(','),
    });
    const after = (await s.desk.myCommunityRequests(STRANGER, COMMUNITY)) as {
      ok: true;
      standing: unknown;
    };
    expect(after.standing).toEqual({ member: false, hasOwner: true, heldByStandIn: false });
  });

  it('turns the stand-in who accepts into the real owner', async () => {
    const s = scene();
    await standIn(s, ORACLE_TWO);
    const { token } = await invite(s);
    expect((await s.desk.acceptInvitation(ORACLE_TWO, token)).ok).toBe(true);
    const mine = await members(s);
    expect(mine.find((m) => m.wallet === ORACLE_TWO)?.owner).toBe(true);
    expect(mine.filter((m) => m.owner)).toHaveLength(1);
  });

  it('marks a member already in', async () => {
    const s = scene();
    const claim = await s.desk.requestCommunity(ANA, COMMUNITY, 'join');
    if (!claim.ok) throw new Error('join');
    await s.desk.decideCommunityRequest(ORACLE, claim.request.id, true, true, NAME);
    expect((await members(s)).find((m) => m.wallet === ANA)?.owner).toBe(false);
    const { token } = await invite(s);
    expect((await s.desk.acceptInvitation(ANA, token)).ok).toBe(true);
    expect((await members(s)).find((m) => m.wallet === ANA)?.owner).toBe(true);
  });

  it('refuses an invitation used, revoked or expired, a token nobody holds, and bad fields', async () => {
    const s = scene();
    const used = await invite(s, 'one');
    await s.desk.acceptInvitation(ANA, used.token);
    expect(problems(await s.desk.acceptInvitation(MARIA, used.token))).toEqual([
      INVITATION_PROBLEMS.notOpen,
    ]);
    const revoked = await invite(s, 'two');
    await s.desk.revokeInvitation(ORACLE, true, revoked.invitation.id);
    expect(problems(await s.desk.acceptInvitation(ANA, revoked.token))).toEqual([
      INVITATION_PROBLEMS.notOpen,
    ]);
    const late = await invite(s, 'three');
    s.days(INVITATION_DAYS);
    expect(problems(await s.desk.acceptInvitation(ANA, late.token))).toEqual([
      INVITATION_PROBLEMS.notOpen,
    ]);
    expect(problems(await s.desk.acceptInvitation(ANA, 'a'.repeat(43)))).toEqual([
      INVITATION_PROBLEMS.noSuchInvitation,
    ]);
    expect(problems(await s.desk.acceptInvitation('x', 'nope'))).toEqual([
      'wallet must be a lowercase 0x address',
      INVITATION_PROBLEMS.token,
    ]);
  });

  it('refuses when the community got an owner meanwhile, and closes «Es mi comunidad»', async () => {
    const s = scene();
    const { token } = await invite(s);
    const claim = await s.desk.requestCommunity(MARIA, COMMUNITY, 'claim');
    if (!claim.ok) throw new Error('claim');
    await s.desk.decideCommunityRequest(ORACLE, claim.request.id, true, true, NAME);
    expect(problems(await s.desk.acceptInvitation(ANA, token))).toEqual([
      INVITATION_PROBLEMS.hasOwner,
    ]);
    expect(problems(await s.desk.requestCommunity(STRANGER, COMMUNITY, 'claim'))).toEqual([
      REQUEST_PROBLEMS.hasOwner,
    ]);
  });
});

describe('naming an Oracle as the owner for the time being', () => {
  it('opens the organization and makes the Oracle an owner, logged as the house’s', async () => {
    const s = scene();
    const answer = await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE_TWO, NAME);
    const id = await communityAccountId(COMMUNITY);
    expect(answer).toEqual({ ok: true, communityId: COMMUNITY, accountId: id, wallet: ORACLE_TWO });
    expect(await members(s)).toEqual(
      [
        { wallet: ORACLE_TWO, owner: true },
        { wallet: ORACLE, owner: false },
      ].sort((a, b) => a.wallet.localeCompare(b.wallet)),
    );
    const log = await logOf(s, ORACLE_TWO);
    expect(log.at(-1)).toMatchObject({
      act: 'stand-in-appointed',
      actor: ORACLE,
      asHouse: true,
      subject: ORACLE_TWO,
      detail: null,
    });
  });

  it('marks the Oracle who opened it, and changes nothing when named twice', async () => {
    const s = scene();
    await standIn(s, ORACLE);
    expect((await members(s)).find((m) => m.wallet === ORACLE)?.owner).toBe(true);
    const before = (await logOf(s, ORACLE)).length;
    await standIn(s, ORACLE);
    expect(await logOf(s, ORACLE)).toHaveLength(before);
  });

  it('needs the name only to open the organization', async () => {
    const s = scene();
    expect(problems(await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE))).toEqual([
      INVITATION_PROBLEMS.noOrganization,
      'name must be 1 to 60 characters',
    ]);
    await standIn(s, ORACLE_TWO);
    expect((await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE)).ok).toBe(true);
  });

  it('is the house’s alone, names bad fields, and refuses a community with an owner', async () => {
    const s = scene();
    expect(problems(await s.desk.appointStandIn(ANA, false, COMMUNITY, ANA, NAME))).toEqual([
      INVITATION_PROBLEMS.notHouse,
    ]);
    expect(problems(await s.desk.appointStandIn('x', 'yes', 'No Good', 'y'))).toEqual([
      'wallet must be a lowercase 0x address',
      'house must be true or false',
      'communityId must be a community id',
      'wallet must be a lowercase 0x address',
    ]);
    await s.desk.acceptInvitation(ANA, (await invite(s)).token);
    expect(
      problems(await s.desk.appointStandIn(ORACLE, true, COMMUNITY, ORACLE_TWO, NAME)),
    ).toEqual([INVITATION_PROBLEMS.hasOwner]);
  });
});

describe('a community held by a stand-in', () => {
  it('says so in where a wallet stands, only while every owner is a stand-in', async () => {
    const s = scene();
    const standing = async () => {
      const answer = (await s.desk.myCommunityRequests(STRANGER, COMMUNITY)) as {
        ok: true;
        standing: unknown;
      };
      return answer.standing;
    };
    expect(await standing()).toEqual({ member: false, hasOwner: false, heldByStandIn: false });
    await standIn(s, ORACLE_TWO);
    expect(await standing()).toEqual({ member: false, hasOwner: true, heldByStandIn: true });
  });

  it('may be claimed; a claim accepted makes the claimant the owner and the stand-ins administrators', async () => {
    const s = scene();
    await standIn(s, ORACLE_TWO);
    const claim = await s.desk.requestCommunity(MARIA, COMMUNITY, 'claim', 'Es nuestra');
    if (!claim.ok) throw new Error(claim.problems.join());
    expect(problems(await s.desk.requestCommunity(ORACLE_TWO, COMMUNITY, 'claim'))).toEqual([
      REQUEST_PROBLEMS.member,
    ]);
    const decided = await s.desk.decideCommunityRequest(ORACLE, claim.request.id, true, true);
    expect(decided).toMatchObject({ ok: true, request: { state: 'accepted' } });
    const mine = await members(s);
    expect(mine.find((m) => m.wallet === MARIA)?.owner).toBe(true);
    expect(mine.find((m) => m.wallet === ORACLE_TWO)?.owner).toBe(false);
    expect(problems(await s.desk.requestCommunity(STRANGER, COMMUNITY, 'claim'))).toEqual([
      REQUEST_PROBLEMS.hasOwner,
    ]);
    const after = (await s.desk.myCommunityRequests(STRANGER, COMMUNITY)) as {
      ok: true;
      standing: unknown;
    };
    expect(after.standing).toEqual({ member: false, hasOwner: true, heldByStandIn: false });
  });
});

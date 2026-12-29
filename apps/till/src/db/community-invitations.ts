/**
 * Creating a community (2026-12-09): who runs it. Only an Oracle creates a
 * community; the person in charge — its owner — is either an Oracle named at
 * once (a stand-in, `stand_in` of migration 0032) or someone from outside,
 * reached by an invitation (`community_invitations`, the same migration).
 *
 * - `inviteOwner`: the house invites someone to run a community; refused while
 *   the community has an owner that is not a stand-in, or an invitation still
 *   open. Answers the invitation and its token — the only time the token is
 *   seen: the till keeps its SHA-256.
 * - `communityInvitations`: the community's invitations, newest first, without
 *   tokens, to the house.
 * - `revokeInvitation`: the house withdraws an open invitation.
 * - `readInvitation`: anyone holding the token reads what it is for and where
 *   it stands.
 * - `acceptInvitation`: a signed-in wallet accepts: it becomes an owner holding
 *   the administrator role — the organization is opened first if it is not, as
 *   accepting a claim does — and the stand-ins step down to administrators.
 *   It never acts as the house, even when the wallet is an Oracle's: the
 *   person who is invited accepts as themselves.
 * - `appointStandIn`: the house names an Oracle as the owner for the time
 *   being, with no invitation.
 *
 * Every argument comes from numinia.com and is read as untrusted; a refusal is
 * an answer with problems in words, never a throw.
 */

import { readTeamName, readWallet } from '../lib/accounts';
import {
  INVITATION_PROBLEMS,
  hashToken,
  invitationExpiry,
  invitationId,
  invitationState,
  newToken,
  readEmail,
  readInvitationId,
  readToken,
  type Invitation,
  type InvitationPreview,
} from '../lib/community-invitations';
import { COMMUNITY_PROBLEMS, communityAccountId, readCommunityId } from '../lib/community-teams';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { PROBLEMS, refuse, type Refusal } from './accounts';
import { ensureCommunityTeam } from './community-teams';
import {
  commit,
  loadOrganization,
  logLine,
  memberIn,
  ownerStatements,
  standIns,
  type Organization,
} from './organizations';
import { column, instant, text, type Row, type TillDatabase } from './repository';

export type InviteAnswer =
  { readonly ok: true; readonly invitation: Invitation; readonly token: string } | Refusal;
export type InvitationsAnswer =
  { readonly ok: true; readonly invitations: readonly Invitation[] } | Refusal;
export type RevokeInvitationAnswer =
  { readonly ok: true; readonly invitation: Invitation } | Refusal;
export type ReadInvitationAnswer =
  { readonly ok: true; readonly invitation: InvitationPreview } | Refusal;
export type AcceptInvitationAnswer =
  { readonly ok: true; readonly invitation: Invitation; readonly accountId: string } | Refusal;
export type StandInAnswer =
  | {
      readonly ok: true;
      readonly communityId: string;
      readonly accountId: string;
      readonly wallet: string;
    }
  | Refusal;

const COLUMNS = `id, community_id, community_name, email, created_by, created_at, expires_at,
                 accepted_by, accepted_at, revoked_at`;

/** Written only while the community has no invitation open at `?8`: one at a time. */
const INSERT_INVITATION = `
  INSERT INTO community_invitations
    (id, community_id, community_name, account_id, token_hash, email, created_by, created_at, expires_at)
  SELECT ?1, ?2, ?3, (SELECT id FROM accounts WHERE id = ?4), ?5, ?6, ?7, ?8, ?9
   WHERE NOT EXISTS (
     SELECT 1 FROM community_invitations
      WHERE community_id = ?2 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?8
   )`;

const SELECT_ONE = `SELECT ${COLUMNS} FROM community_invitations WHERE id = ?1`;

const SELECT_BY_TOKEN = `SELECT ${COLUMNS} FROM community_invitations WHERE token_hash = ?1`;

const SELECT_OF_COMMUNITY = `
  SELECT ${COLUMNS} FROM community_invitations
   WHERE community_id = ?1 ORDER BY created_at DESC, id`;

/** An open invitation is withdrawn once; one decided or expired meanwhile changes nothing. */
const REVOKE = `
  UPDATE community_invitations SET revoked_at = ?2
   WHERE id = ?1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?2`;

/** Accepted once, by the wallet ?2, while open and while the organization ?4 still holds revision ?5. */
const ACCEPT = `
  UPDATE community_invitations SET accepted_by = ?2, accepted_at = ?3, account_id = ?4
   WHERE id = ?1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?3
     AND (SELECT revision FROM team_profiles WHERE account_id = ?4) = ?5`;

/** Tries this often when another call changes the organization between reading it and writing. */
const ATTEMPTS = 3;

function invitationOf(row: Row, now: string): Invitation {
  const email = column(row, 'email');
  const acceptedBy = column(row, 'accepted_by');
  const acceptedAt = column(row, 'accepted_at');
  const revokedAt = column(row, 'revoked_at');
  const invitation = {
    id: text(row, 'id'),
    communityId: text(row, 'community_id'),
    email: email === null ? null : text(row, 'email'),
    createdBy: text(row, 'created_by'),
    createdAt: instant(row, 'created_at'),
    expiresAt: instant(row, 'expires_at'),
    acceptedBy: acceptedBy === null ? null : text(row, 'accepted_by'),
    acceptedAt: acceptedAt === null ? null : instant(row, 'accepted_at'),
    revokedAt: revokedAt === null ? null : instant(row, 'revoked_at'),
  };
  return { ...invitation, state: invitationState(invitation, now) };
}

/** True when the organization has an owner that is not a stand-in: the community is run already. */
function hasRealOwner(org: Organization | null): boolean {
  return org !== null && org.members.some((member) => member.isOwner && !member.standIn);
}

/**
 * `AccountDesk.inviteOwner`: the house invites someone to run a community.
 * `name` is the community's name as the register has it: the invitation keeps
 * it, to open the organization with it when the invitation is accepted;
 * `email` is a note of whom the link is for (never verified).
 */
export async function inviteOwner(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentCommunity: unknown,
  sentName: unknown,
  sentEmail: unknown,
  now: Date,
): Promise<InviteAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const community = readCommunityId(sentCommunity);
  const name = readTeamName(sentName);
  const email = readEmail(sentEmail);
  if (
    wallet === undefined ||
    house === undefined ||
    community === undefined ||
    name === undefined ||
    email === undefined
  ) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(community === undefined ? [COMMUNITY_PROBLEMS.community] : []),
      ...(name === undefined ? [PROBLEMS.name] : []),
      ...(email === undefined ? [INVITATION_PROBLEMS.email] : []),
    );
  }
  if (!house) return refuse(INVITATION_PROBLEMS.notHouse);
  const accountId = await communityAccountId(community);
  if (hasRealOwner(await loadOrganization(db, accountId))) {
    return refuse(INVITATION_PROBLEMS.hasOwner);
  }
  const token = newToken();
  const id = invitationId();
  const at = now.toISOString();
  const [written, found] = await db.batch<Row>([
    db
      .prepare(INSERT_INVITATION)
      .bind(
        id,
        community,
        name,
        accountId,
        await hashToken(token),
        email,
        wallet,
        at,
        invitationExpiry(now),
      ),
    db.prepare(SELECT_ONE).bind(id),
  ]);
  if (written?.meta.changes !== 1) return refuse(INVITATION_PROBLEMS.openInvitation);
  const row = found?.results[0];
  if (row === undefined) throw new Error('till database: an invitation just made is not there');
  return { ok: true, invitation: invitationOf(row, at), token };
}

/** `AccountDesk.communityInvitations`: the community's invitations, newest first, to the house. */
export async function communityInvitations(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentCommunity: unknown,
  now: Date,
): Promise<InvitationsAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const community = readCommunityId(sentCommunity);
  if (wallet === undefined || house === undefined || community === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(community === undefined ? [COMMUNITY_PROBLEMS.community] : []),
    );
  }
  if (!house) return refuse(INVITATION_PROBLEMS.notHouse);
  const { results } = await db.prepare(SELECT_OF_COMMUNITY).bind(community).all<Row>();
  const at = now.toISOString();
  return { ok: true, invitations: results.map((row) => invitationOf(row, at)) };
}

/** `AccountDesk.revokeInvitation`: the house withdraws an invitation that is still open. */
export async function revokeInvitation(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentId: unknown,
  now: Date,
): Promise<RevokeInvitationAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const id = readInvitationId(sentId);
  if (wallet === undefined || house === undefined || id === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(id === undefined ? [INVITATION_PROBLEMS.invitationId] : []),
    );
  }
  if (!house) return refuse(INVITATION_PROBLEMS.notHouse);
  const at = now.toISOString();
  const row = await db.prepare(SELECT_ONE).bind(id).first<Row>();
  if (row === null) return refuse(INVITATION_PROBLEMS.noSuchInvitation);
  if (invitationOf(row, at).state !== 'open') return refuse(INVITATION_PROBLEMS.notOpen);
  const [revoked, found] = await db.batch<Row>([
    db.prepare(REVOKE).bind(id, at),
    db.prepare(SELECT_ONE).bind(id),
  ]);
  // Guarded by the same rule: nothing changed means somebody got there first.
  if (revoked?.meta.changes !== 1) return refuse(INVITATION_PROBLEMS.notOpen);
  const stored = found?.results[0];
  if (stored === undefined) throw new Error('till database: an invitation is not there');
  return { ok: true, invitation: invitationOf(stored, at) };
}

/** `AccountDesk.readInvitation`: public — what the link is for and where it stands. */
export async function readInvitation(
  db: TillDatabase,
  sentToken: unknown,
  now: Date,
): Promise<ReadInvitationAnswer> {
  const token = readToken(sentToken);
  if (token === undefined) return refuse(INVITATION_PROBLEMS.token);
  const row = await db
    .prepare(SELECT_BY_TOKEN)
    .bind(await hashToken(token))
    .first<Row>();
  if (row === null) return refuse(INVITATION_PROBLEMS.noSuchInvitation);
  const invitation = invitationOf(row, now.toISOString());
  return {
    ok: true,
    invitation: {
      communityId: invitation.communityId,
      communityName: text(row, 'community_name'),
      expiresAt: invitation.expiresAt,
      state: invitation.state,
    },
  };
}

/**
 * `AccountDesk.acceptInvitation`: the signed-in wallet takes the community.
 * There is no `house` argument on purpose: an Oracle's session carries the
 * house's flag, and accepting must not run as the house — the wallet becomes
 * the owner as itself, and the log says so.
 */
export async function acceptInvitation(
  db: TillDatabase,
  sentWallet: unknown,
  sentToken: unknown,
  now: Date,
  houseCommunity?: string,
): Promise<AcceptInvitationAnswer> {
  const wallet = readWallet(sentWallet);
  const token = readToken(sentToken);
  if (wallet === undefined || token === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(token === undefined ? [INVITATION_PROBLEMS.token] : []),
    );
  }
  const hash = await hashToken(token);
  const at = now.toISOString();
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const row = await db.prepare(SELECT_BY_TOKEN).bind(hash).first<Row>();
    if (row === null) return refuse(INVITATION_PROBLEMS.noSuchInvitation);
    const invitation = invitationOf(row, at);
    if (invitation.state !== 'open') return refuse(INVITATION_PROBLEMS.notOpen);
    const accountId = await communityAccountId(invitation.communityId);
    let org = await loadOrganization(db, accountId);
    if (org === null) {
      // Opened as an accepted claim opens it: by the house, the Oracle who invited, with the name kept.
      const opened = await ensureCommunityTeam(
        db,
        invitation.createdBy,
        true,
        invitation.communityId,
        text(row, 'community_name'),
        now,
        houseCommunity,
      );
      if (!opened.ok) return refuse(INVITATION_PROBLEMS.noOrganization, ...opened.problems);
      org = await loadOrganization(db, accountId);
      if (org === null) throw new Error('till database: a community’s organization is gone');
    }
    if (hasRealOwner(org)) return refuse(INVITATION_PROBLEMS.hasOwner);
    const replaced = standIns(org, wallet);
    const written = await commit(db, org, [
      // The owner is written as added by the Oracle who invited, in the house's name.
      ...ownerStatements(
        db,
        org,
        { wallet: invitation.createdBy, as: 'house' },
        wallet,
        invitation.createdBy,
        false,
        now,
      ),
      logLine(
        db,
        accountId,
        now,
        { wallet, as: 'member' },
        'invitation-accepted',
        wallet,
        {
          invitation: invitation.id,
          ...(replaced.length === 0 ? {} : { standIns: replaced.join(',') }),
        },
        org.revision,
      ),
      db.prepare(ACCEPT).bind(invitation.id, wallet, at, accountId, org.revision),
    ]);
    if (written) {
      return {
        ok: true,
        invitation: { ...invitation, acceptedBy: wallet, acceptedAt: at, state: 'accepted' },
        accountId,
      };
    }
  }
  return refuse(PROBLEMS.meanwhile);
}

/**
 * `AccountDesk.appointStandIn`: the house names an Oracle (the store checks
 * that `oracleWallet` is one) as the owner for the time being. The
 * organization is opened first, with `name`, when it is not. Appointing one
 * already appointed changes nothing; a community with a real owner takes no
 * stand-in.
 */
export async function appointStandIn(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentCommunity: unknown,
  sentOracle: unknown,
  sentName: unknown,
  now: Date,
  houseCommunity?: string,
): Promise<StandInAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const community = readCommunityId(sentCommunity);
  const oracle = readWallet(sentOracle);
  if (
    wallet === undefined ||
    house === undefined ||
    community === undefined ||
    oracle === undefined
  ) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(community === undefined ? [COMMUNITY_PROBLEMS.community] : []),
      ...(oracle === undefined ? [PROBLEMS.wallet] : []),
    );
  }
  if (!house) return refuse(INVITATION_PROBLEMS.notHouse);
  const accountId = await communityAccountId(community);
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    let org = await loadOrganization(db, accountId);
    if (org === null) {
      const opened = await ensureCommunityTeam(
        db,
        wallet,
        true,
        community,
        sentName,
        now,
        houseCommunity,
      );
      if (!opened.ok) return refuse(INVITATION_PROBLEMS.noOrganization, ...opened.problems);
      org = await loadOrganization(db, accountId);
      if (org === null) throw new Error('till database: a community’s organization is gone');
    }
    if (hasRealOwner(org)) return refuse(INVITATION_PROBLEMS.hasOwner);
    if (memberIn(org, oracle)?.standIn === true) {
      return { ok: true, communityId: community, accountId, wallet: oracle };
    }
    const by = { wallet, as: 'house' } as const;
    const written = await commit(db, org, [
      ...ownerStatements(db, org, by, oracle, wallet, true, now),
      logLine(db, accountId, now, by, 'stand-in-appointed', oracle, null, org.revision),
    ]);
    if (written) return { ok: true, communityId: community, accountId, wallet: oracle };
  }
  return refuse(PROBLEMS.meanwhile);
}

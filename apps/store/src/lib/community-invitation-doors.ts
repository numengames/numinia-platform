/**
 * Creating a community (2026-12-09), the store's doors: who runs a community
 * an Oracle prepared is either an Oracle named at once (a stand-in) or a
 * person from outside reached by an invitation link.
 *
 * - The house's doors (an Oracle's session alone; 403 for any other before the
 *   body is read): POST /api/admin/community-invitation `{ community, name,
 *   email? }` makes the link (its token is shown here, once); GET `?community=`
 *   lists a community's invitations, never their tokens; DELETE `{ id }`
 *   withdraws an open one; POST /api/admin/community-stand-in `{ community,
 *   name?, wallet }` names an Oracle (the wallet must be one of the env's
 *   allowlist) as the owner for the time being; GET answers the Oracles by
 *   display name, the one asking first.
 * - The invitation's own doors: GET /api/invitation `?token=` tells anyone what
 *   the link is for and where it stands; POST `{ token }` is the signed-in
 *   person accepting. Accepting never runs as the house, even in an Oracle's
 *   session: the desk is not told `house`.
 *
 * Who asks is the session's, read from our own signed cookie
 * (lib/auth/session-wallet.ts `sessionAsker`), never from a body. Server only.
 */

import { z } from 'zod';
import { isPersonId } from '@numinia/domain';
import type { AccountDesk, Asker } from './accounts';
import { shortWallet } from './accounts';
import {
  INVITATION_PROBLEMS,
  readInvitationEmail,
  readInvitationToken,
} from './community-invitations';
import { readCommunityId } from './community-teams';
import { logEvent } from './telemetry';
import { answer, ask, bodyOf, forbidden, lowercase, notBound, type Log } from './worlds-homes';

const NAME_MAX = 80;

const refusal = z.object({ ok: z.literal(false), problems: z.array(z.string()) });
const invitation = z.object({
  id: z.string(),
  communityId: z.string(),
  email: z.string().nullable(),
  createdAt: z.string(),
  expiresAt: z.string(),
  state: z.enum(['open', 'accepted', 'revoked', 'expired']),
});
const SHAPES = {
  invite: z.union([z.object({ ok: z.literal(true), invitation, token: z.string() }), refusal]),
  list: z.union([z.object({ ok: z.literal(true), invitations: z.array(invitation) }), refusal]),
  one: z.union([z.object({ ok: z.literal(true), invitation }), refusal]),
  preview: z.union([
    z.object({
      ok: z.literal(true),
      invitation: z.object({
        communityId: z.string(),
        communityName: z.string(),
        expiresAt: z.string(),
        state: z.enum(['open', 'accepted', 'revoked', 'expired']),
      }),
    }),
    refusal,
  ]),
  accepted: z.union([
    z.object({ ok: z.literal(true), invitation, accountId: z.string() }),
    refusal,
  ]),
  standIn: z.union([
    z.object({ ok: z.literal(true), communityId: z.string(), wallet: z.string() }),
    refusal,
  ]),
  people: z.union([
    z.object({
      ok: z.literal(true),
      people: z.array(z.object({ wallet: z.string(), name: z.string().optional() })),
    }),
    refusal,
  ]),
} as const;

/** What a browser may read of an invitation: no wallet of anybody. */
const shown = (one: z.infer<typeof invitation>) => ({
  id: one.id,
  communityId: one.communityId,
  email: one.email,
  createdAt: one.createdAt,
  expiresAt: one.expiresAt,
  state: one.state,
});

/** The till's refusal as the browser gets it: 403 for the house's door, 404 for what is not there, 409 for what cannot be now, else 400. */
function refused(problems: readonly string[]): Response {
  const has = (word: string): boolean => problems.includes(word);
  const status = has(INVITATION_PROBLEMS.notHouse)
    ? 403
    : has(INVITATION_PROBLEMS.noSuchInvitation)
      ? 404
      : has(INVITATION_PROBLEMS.notOpen) ||
          has(INVITATION_PROBLEMS.hasOwner) ||
          has(INVITATION_PROBLEMS.openInvitation)
        ? 409
        : 400;
  return answer({ error: 'refused', problems }, status);
}

/** A community's display name as the till opens its organization with: trimmed, 1 to 80 characters. */
export function readCommunityName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  return name.length > 0 && name.length <= NAME_MAX ? name : undefined;
}

const record = (json: unknown): Readonly<Record<string, unknown>> | null =>
  typeof json === 'object' && json !== null && !Array.isArray(json)
    ? (json as Readonly<Record<string, unknown>>)
    : null;

/** The body of the house's invitation — `{ community, name, email? }` — or null. */
export function readInviteBody(json: unknown): {
  readonly community: string;
  readonly name: string;
  readonly email: string | null;
} | null {
  const body = record(json);
  if (body === null) return null;
  const community = readCommunityId(body.community);
  const name = readCommunityName(body.name);
  const email = readInvitationEmail(body.email);
  const keys = Object.keys(body).filter((key) => key !== 'email');
  if (keys.length !== 2 || community === undefined || name === undefined) return null;
  return email === undefined ? null : { community, name, email };
}

/** The body of a stand-in — `{ community, wallet, name? }` — with the wallet lowercase, or null. */
export function readStandInBody(json: unknown): {
  readonly community: string;
  readonly wallet: string;
  readonly name: string | null;
} | null {
  const body = record(json);
  if (body === null) return null;
  const community = readCommunityId(body.community);
  const wallet = typeof body.wallet === 'string' && isPersonId(body.wallet) ? body.wallet : null;
  const name = body.name === undefined ? null : readCommunityName(body.name);
  const keys = Object.keys(body).filter((key) => key !== 'name');
  if (keys.length !== 2 || community === undefined || wallet === null || name === undefined) {
    return null;
  }
  return { community, wallet: wallet.toLowerCase(), name };
}

/** The body of a withdrawal `{ id }` or an acceptance `{ token }`: the one value, or undefined. */
function readOne(json: unknown, key: 'id' | 'token'): string | undefined {
  const body = record(json);
  if (body === null || Object.keys(body).length !== 1) return undefined;
  const value = body[key];
  return key === 'token'
    ? readInvitationToken(value)
    : typeof value === 'string'
      ? value
      : undefined;
}

/**
 * POST /api/admin/community-invitation `{ community, name, email? }`: the house
 * makes the link for a person from outside to run the community. Answers
 * `{ ok: true, invitation, token }`; the token is in no other answer.
 */
export async function answerInvite(
  desk: AccountDesk | null,
  asker: Asker | null,
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const read = readInviteBody(body.json);
  if (read === null) return answer({ error: 'body: { community, name, email? }' }, 400);
  if (desk === null) return notBound();
  const asked = await ask(
    log,
    'inviteOwner',
    () => desk.inviteOwner(lowercase(asker), true, read.community, read.name, read.email),
    SHAPES.invite,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({ level: 'info', kind: 'community-invitation', action: 'made', community: read.community });
  return answer({ ok: true, invitation: shown(asked.value.invitation), token: asked.value.token });
}

/** GET /api/admin/community-invitation?community=: a community's invitations, newest first, to the house. */
export async function answerInvitations(
  desk: AccountDesk | null,
  asker: Asker | null,
  url: URL,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const community = readCommunityId(url.searchParams.get('community'));
  if (community === undefined) return answer({ error: 'community must be a community id' }, 400);
  if (desk === null) return notBound();
  const asked = await ask(
    log,
    'communityInvitations',
    () => desk.communityInvitations(lowercase(asker), true, community),
    SHAPES.list,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  return answer({ ok: true, invitations: asked.value.invitations.map(shown) });
}

/** DELETE /api/admin/community-invitation `{ id }`: the house withdraws an open invitation. */
export async function answerRevoke(
  desk: AccountDesk | null,
  asker: Asker | null,
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const id = readOne(body.json, 'id');
  if (id === undefined) return answer({ error: 'body: { id }' }, 400);
  if (desk === null) return notBound();
  const asked = await ask(
    log,
    'revokeInvitation',
    () => desk.revokeInvitation(lowercase(asker), true, id),
    SHAPES.one,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({ level: 'info', kind: 'community-invitation', action: 'revoked' });
  return answer({ ok: true, invitation: shown(asked.value.invitation) });
}

/**
 * GET /api/admin/community-stand-in: the Oracles by the name they published
 * (the short wallet when none), the one asking first, to the house. The
 * names come from the census the house may read; a desk that cannot say
 * leaves the wallets.
 */
export async function answerOracles(
  desk: AccountDesk | null,
  asker: Asker | null,
  oracles: readonly string[],
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const me = lowercase(asker);
  const wallets = houseWallets(me, oracles);
  const people = await Promise.all(
    wallets.map(async (wallet) => {
      const name = await publishedName(desk, me, wallet);
      return { wallet, name: name ?? shortWallet(wallet), you: wallet === me };
    }),
  );
  return answer({ ok: true, oracles: people });
}

/** The asking Oracle first, then the env's, each once, lowercase. */
function houseWallets(me: string, oracles: readonly string[]): string[] {
  return [...new Set([me, ...oracles.map((wallet) => wallet.toLowerCase())])];
}

/** The name a wallet published, as the census the house reads has it; undefined when it cannot be said. */
async function publishedName(
  desk: AccountDesk | null,
  me: string,
  wallet: string,
): Promise<string | undefined> {
  try {
    const found = SHAPES.people.safeParse(await desk?.citizens(me, true, wallet));
    if (!found.success || !('people' in found.data)) return undefined;
    return found.data.people.find((person) => person.wallet === wallet)?.name;
  } catch {
    return undefined;
  }
}

/**
 * POST /api/admin/community-stand-in `{ community, wallet, name? }`: the house
 * names an Oracle as the owner of a community for the time being. 400 for a
 * wallet that is no Oracle of the env's list (the till cannot know that), so
 * nobody can be made an owner this way who is not the house.
 */
export async function answerStandIn(
  desk: AccountDesk | null,
  asker: Asker | null,
  oracles: readonly string[],
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const read = readStandInBody(body.json);
  if (read === null) return answer({ error: 'body: { community, wallet, name? }' }, 400);
  if (!houseWallets(lowercase(asker), oracles).includes(read.wallet)) {
    return answer({ error: 'wallet is not an Oracle' }, 400);
  }
  if (desk === null) return notBound();
  const asked = await ask(
    log,
    'appointStandIn',
    () => desk.appointStandIn(lowercase(asker), true, read.community, read.wallet, read.name),
    SHAPES.standIn,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({
    level: 'info',
    kind: 'community-invitation',
    action: 'stand-in',
    community: read.community,
  });
  return answer({ ok: true, communityId: asked.value.communityId, wallet: asked.value.wallet });
}

/** GET /api/invitation?token=: what the link is for and where it stands, to anyone holding it. */
export async function answerInvitationPreview(
  desk: AccountDesk | null,
  url: URL,
  log: Log = logEvent,
): Promise<Response> {
  const token = readInvitationToken(url.searchParams.get('token'));
  if (token === undefined) return answer({ error: 'token must be an invitation token' }, 400);
  if (desk === null) return notBound();
  const asked = await ask(log, 'readInvitation', () => desk.readInvitation(token), SHAPES.preview);
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  return answer({ ok: true, invitation: asked.value.invitation });
}

/**
 * POST /api/invitation `{ token }`: the signed-in person accepts and becomes the
 * owner of the community. 401 with no session. The desk is asked without
 * `house`: an Oracle's session accepts as a person.
 */
export async function answerInvitationAccept(
  desk: AccountDesk | null,
  asker: Asker | null,
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return answer({ error: 'sign-in' }, 401);
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const token = readOne(body.json, 'token');
  if (token === undefined) return answer({ error: 'body: { token }' }, 400);
  if (desk === null) return notBound();
  const asked = await ask(
    log,
    'acceptInvitation',
    () => desk.acceptInvitation(lowercase(asker), token),
    SHAPES.accepted,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({
    level: 'info',
    kind: 'community-invitation',
    action: 'accepted',
    community: asked.value.invitation.communityId,
  });
  return answer({
    ok: true,
    communityId: asked.value.invitation.communityId,
    accountId: asked.value.accountId,
  });
}

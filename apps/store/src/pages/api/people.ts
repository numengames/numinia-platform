/**
 * The people of a community's organization (STD-053 PRS-004): a member of
 * it is shown the groups, anyone else — no session, or a stranger to it —
 * only how many. `?comunidad=<id>`; the organization is the one the
 * community's file links (`team`), or the one the till derives from its id,
 * never one the browser names. Only a community public now has a team here,
 * those born on the site included. See ./saldo/index.ts for the trust model
 * of the till's desk.
 */

import type { APIRoute } from 'astro';
import { communityDesk, publicCommunities } from '../../components/communities/catalogue';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionWallet } from '../../lib/auth/session-wallet';
import { answerPeople } from '../../lib/accounts-source';
import { teamOf } from '../../lib/communities';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, url }) => {
  const desk = communityDesk();
  const read = await publicCommunities(desk);
  if (!read.ok) return read.response;
  return answerPeople(
    desk,
    await sessionWallet(cookies.get(SESSION_COOKIE)?.value),
    await teamOf(read.communities, url.searchParams.get('comunidad')),
  );
};

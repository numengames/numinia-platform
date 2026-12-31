/**
 * «Hazla tuya» for real (cut G, 2026-10-17): the house or an administrator
 * of the community's organization accepts or declines an open request. POST
 * `{ request, accept, community }` answers `{ ok: true, request }` with the
 * request decided; a claim accepted makes the asker the Titular (the house
 * opens the organization first when it is not open), a join accepted makes
 * them a member. The community is one of the register or one public now that
 * was born on the site. 403 for anyone else; see lib/community-requests.ts.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../../../components/communities/register';
import { accountsFrom } from '../../../../lib/accounts-source';
import { SESSION_COOKIE } from '../../../../lib/auth/server';
import { sessionAsker } from '../../../../lib/auth/session-wallet';
import { answerDecide } from '../../../../lib/community-requests';
import { mergedCommunities } from '../../../../lib/community-resolve';
import { runtimeBinding } from '../../../../lib/runtime-env';

export const prerender = false;

export const POST: APIRoute = async ({ cookies, request }) => {
  const desk = accountsFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  if (asker === null) return answerDecide(desk, asker, [], request);
  const read = await mergedCommunities(desk, REGISTER);
  if (!read.ok) return read.response;
  // Every community of the register stays decidable; those born on the site join them.
  const current = new Set(read.communities.map(({ id }) => id));
  const known = [...read.communities, ...REGISTER.filter(({ id }) => !current.has(id))];
  return answerDecide(desk, asker, known, request);
};

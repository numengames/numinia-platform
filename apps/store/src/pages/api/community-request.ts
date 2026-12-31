/**
 * «Hazla tuya» for real (cut G, 2026-10-17): the signed-in person asks for a
 * community, filed or born on the site; a withdrawn or closed one is a 404.
 * POST `{ community, kind: 'claim' | 'join',
 * note? }` answers `{ ok: true, request }`; asking twice finds the first
 * open one. GET `?comunidad=<id>` (or none) answers the person's own
 * requests, newest first. 401 with no session; see lib/community-requests.ts.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../components/communities/register';
import { accountsFrom } from '../../lib/accounts-source';
import { mergedCommunities } from '../../lib/community-resolve';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { answerMyRequests, answerRequestCommunity } from '../../lib/community-requests';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

// DATA_SOURCE is frozen at build, like Saldo's: CI and screenshots read the fixture desk.
const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const POST: APIRoute = async ({ cookies, request }) => {
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  const till = desk();
  // Signed out: the answer is 401 whatever is public, so the till is not asked.
  if (asker === null) return answerRequestCommunity(till, asker, [], request);
  const read = await mergedCommunities(till, REGISTER);
  if (!read.ok) return read.response;
  // One in preparation is there for the house and its own people only.
  return answerRequestCommunity(till, asker, read.communities, request, undefined, read.preparing);
};

export const GET: APIRoute = async ({ cookies, url }) => {
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  const till = desk();
  if (asker === null || !url.searchParams.has('comunidad')) {
    return answerMyRequests(till, asker, url);
  }
  const read = await mergedCommunities(till, REGISTER);
  if (!read.ok) return read.response;
  return answerMyRequests(till, asker, url, undefined, read.preparing);
};

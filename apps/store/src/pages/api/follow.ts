/**
 * «Seguir» for real (cut «Seguir»): GET answers the communities the
 * session's wallet follows and how many follow the ids asked (`?ids=a,b`);
 * POST `{ communityId, on }` says «sigo» or «ya no sigo». Any signed-in
 * person; 401 without a session. Followable and listed: the communities
 * public now, those born on the site included. See ../saldo/index.ts for the
 * trust model and lib/follows.ts for the rules.
 */

import type { APIRoute } from 'astro';
import { publicCommunities } from '../../components/communities/catalogue';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { listedFor } from '../../lib/community-resolve';
import { answerFollowChange, answerFollows, followsFrom } from '../../lib/follows';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

const handle: APIRoute = async ({ cookies, request, url }) => {
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  // Signed out: the answer is 401 whatever is public, so the till is not asked.
  const read = asker === null ? null : await publicCommunities();
  if (read !== null && !read.ok) return read.response;
  const known = new Set(read === null ? [] : listedFor(asker, read).map(({ id }) => id));
  const desk = followsFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });
  return request.method === 'POST'
    ? answerFollowChange(desk, asker, request, known)
    : answerFollows(desk, asker, url, known);
};

export const GET = handle;
export const POST = handle;

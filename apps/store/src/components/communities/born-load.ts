/**
 * What a community's cover needs, read on the server: the community public now
 * (the register with the till's cards over it, those born on the site
 * included, the closed ones out), or a prepared one for whoever runs it. The
 * same for every locale: the five routes ask here.
 */

import { accountsFrom } from '../../lib/accounts-source';
import type { Community } from '../../lib/communities';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { readPreparedCommunity } from '../../lib/community-prepared';
import { runtimeBinding } from '../../lib/runtime-env';
import { publicCommunities, requestCommunities } from './catalogue';
import { COMMUNITIES, REGISTER } from './register';
import { bringsSession } from './room-load';
import { houseCommunity } from '../../lib/house-community';

/** A card's page is as fresh as its card: the same minute /api/community-cards keeps. */
const BORN_CACHE = 'public, max-age=60';

export type BornPageLoad =
  | {
      readonly status: 200;
      readonly community: Community;
      readonly cache: string;
      /** True for a prepared community, shown only to whoever runs it. */
      readonly prepared?: true;
    }
  | { readonly status: 404 | 502 | 503; readonly cache: string };

/** The route's rest is one segment, an id: `a` — never `a/b`. */
function idOf(rest: string | undefined): string | undefined {
  return rest !== undefined && !rest.includes('/') ? rest : undefined;
}

/**
 * `session` is the visitor's own signed cookie: with it, a prepared community
 * (no card, not published) answers to whoever runs it — never from a cache.
 */
export async function loadBornPage(
  rest: string | undefined,
  session?: string,
  request?: Request,
): Promise<BornPageLoad> {
  const desk = accountsFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });
  const read = await (request === undefined
    ? publicCommunities(desk)
    : requestCommunities(request));
  // An unread till is not a missing community.
  // The house cannot be closed: its filed face stands while the till is away.
  if (!read.ok) {
    const house =
      idOf(rest) === houseCommunity() && COMMUNITIES.find((entry) => entry.id === houseCommunity());
    return house
      ? { status: 200, community: house, cache: 'no-store' }
      : { status: 503, cache: 'no-store' };
  }
  const id = idOf(rest);
  const community = read.communities.find((entry) => entry.id === id);
  // The same page to anyone, but an answer to a session is never a shared copy.
  const signed = session !== undefined || (request !== undefined && bringsSession(request));
  if (community !== undefined) {
    return { status: 200, community, cache: signed ? 'private, no-store' : BORN_CACHE };
  }
  if (session !== undefined) {
    const own = await readPreparedCommunity(desk, await sessionAsker(session), REGISTER, id);
    if (own.status === 200) {
      return { status: 200, community: own.community, cache: 'private, no-store', prepared: true };
    }
  }
  return { status: 404, cache: 'public, max-age=10' };
}

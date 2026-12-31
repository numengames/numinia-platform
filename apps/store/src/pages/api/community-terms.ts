/**
 * «Normas de la comunidad» in public (condiciones/w3): GET `?comunidad=<id>`
 * answers the version in force and the history of a public community's terms,
 * as JSON, with no session and no author. See lib/public-terms.ts for the
 * shape — the page of the community, world-copying (w4) and the AIs read it.
 * Public means public now, those born on the site included; a 404 is not kept.
 */

import type { APIRoute } from 'astro';
import { communityDesk, publicCommunities } from '../../components/communities/catalogue';
import { readCommunityId } from '../../lib/community-teams';
import { answerPublicTerms } from '../../lib/public-terms';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const desk = communityDesk();
  // Not an id: a 400 that needs no list of communities.
  if (readCommunityId(url.searchParams.get('comunidad')) === undefined) {
    return answerPublicTerms(desk, url, () => false);
  }
  const read = await publicCommunities(desk);
  if (!read.ok) return read.response;
  const known = new Set(read.communities.map(({ id }) => id));
  const response = await answerPublicTerms(desk, url, (id) => known.has(id));
  // A community can be published, withdrawn or closed at any time.
  if (response.status === 404) response.headers.set('cache-control', 'no-store');
  return response;
};

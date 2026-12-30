/**
 * What the public page of a community's terms needs, read on the server: the
 * community from the register (only a published one: anything else is a 404,
 * the same answer for «not on file» and «only prepared») — or one the house
 * published from the site, a card of the till (house community cards,
 * 2026-12-01) — and its terms from the till. The page itself is the same in every locale; this is the one
 * place the five routes ask.
 */

import { accountsFrom } from '../../lib/accounts-source';
import { readCommunityId } from '../../lib/community-teams';
import { PUBLIC_TERMS_CACHE, readPublicTerms, type PublicTermsDoc } from '../../lib/public-terms';
import { runtimeBinding } from '../../lib/runtime-env';
import type { Community } from '../../lib/communities';
import { readBornCommunity } from '../../lib/community-cards';
import { COMMUNITIES, REGISTER } from './register';
import { bringsSession } from './room-load';

export type TermsPageLoad =
  | { readonly status: 404 }
  | {
      readonly status: 200 | 502 | 503;
      readonly community: Community;
      /** Null when the till could not be read: the page says so instead of showing «no rules». */
      readonly doc: PublicTermsDoc | null;
      readonly cache: string;
    };

export async function loadTermsPage(
  id: string | undefined,
  request: Request,
): Promise<TermsPageLoad> {
  const communityId = readCommunityId(id);
  if (communityId === undefined) return { status: 404 };
  const desk = accountsFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });
  let community: Community | undefined = COMMUNITIES.find(
    (candidate) => candidate.id === communityId,
  );
  if (community === undefined) {
    const born = await readBornCommunity(desk, REGISTER, communityId);
    if (born.status !== 200) return { status: 404 };
    community = born.community;
  }
  const read = await readPublicTerms(desk, communityId);
  if (read.ok) {
    // The terms are the same to anyone; the menu around them is not.
    const cache = bringsSession(request) ? 'private, no-store' : PUBLIC_TERMS_CACHE;
    return { status: 200, community, doc: read.doc, cache };
  }
  return {
    status: read.response.status === 503 ? 503 : 502,
    community,
    doc: null,
    cache: 'no-store',
  };
}

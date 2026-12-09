/**
 * What the public «Mundos» page of a community needs, read on the server: the community from
 * the register — or one the house published from the site (house community cards,
 * 2026-12-01) — and the city's index of worlds, which says each world's state, who is inside
 * and its picture. The page is the same in every locale; this is the one place the five
 * routes ask. A community that is not public is a 404, the same answer as for its rules.
 */

import { accountsFrom } from '../../lib/accounts-source';
import { readBornCommunity } from '../../lib/community-cards';
import { readCommunityId } from '../../lib/community-teams';
import { communityWorlds, type CommunityWorld } from '../../lib/community-world';
import { pick, type Community } from '../../lib/communities';
import { runtimeBinding } from '../../lib/runtime-env';
import { loadWorldIndex } from '../mundos/world-index-data';
import { COMMUNITIES, REGISTER } from './register';

export type CommunityWorldsLoad =
  | { readonly status: 404 }
  | {
      readonly status: 200;
      readonly community: Community;
      /** Its worlds, its home first, each open or «Por abrir». */
      readonly worlds: readonly CommunityWorld[];
      /** The city's index could not be read: what is not open is then not said. */
      readonly unread: boolean;
      readonly cache: string;
    };

/** The index is kept 30 s per instance; the page is as fresh as that. */
const CACHE = 'public, max-age=30';

export async function loadCommunityWorlds(
  id: string | undefined,
  locale = 'en',
): Promise<CommunityWorldsLoad> {
  const communityId = readCommunityId(id);
  if (communityId === undefined) return { status: 404 };
  let community: Community | undefined = COMMUNITIES.find(
    (candidate) => candidate.id === communityId,
  );
  if (community === undefined) {
    const desk = accountsFrom({
      binding: runtimeBinding('TILL_ACCOUNTS'),
      dataSource: process.env.DATA_SOURCE,
    });
    const born = await readBornCommunity(desk, REGISTER, communityId);
    if (born.status !== 200) return { status: 404 };
    community = born.community;
  }
  const index = await loadWorldIndex();
  return {
    status: 200,
    community,
    worlds: communityWorlds(community, index.ok ? index.cards : [], (name) => pick(name, locale)),
    unread: !index.ok,
    cache: CACHE,
  };
}

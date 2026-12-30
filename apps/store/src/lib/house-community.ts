/**
 * Which community is this installation's own: the one the menu, the footer, the strip of
 * places and the house's rooms link to. An installation names it in `HOUSE_COMMUNITY`
 * (`houseCommunity` in an installed copy's config.json); told nothing, or something that is
 * not a community id, it is the sample community.
 *
 * Its account keeps the worlds nobody claims (lib/world-owner.ts), it cannot be closed, and
 * the house gets its organization opened (lib/house-team.ts). The till reads the same setting.
 *
 * The server reads its environment and tells the browser in a meta tag (layouts/BaseLayout.astro).
 */
import { readCommunityId } from './community-teams';
import { runtimeEnv } from './runtime-env';

export const HOUSE_COMMUNITY_META = 'numinia-house-community';
export const HOUSE_KEEPER_META = 'numinia-house-keeper';
export const DEFAULT_HOUSE_COMMUNITY = 'numen-games';

/** What this installation was told, or null. */
export function declaredHouseCommunity(): string | null {
  const told =
    typeof document === 'undefined'
      ? runtimeEnv()['HOUSE_COMMUNITY']
      : document.querySelector(`meta[name="${HOUSE_COMMUNITY_META}"]`)?.getAttribute('content');
  return readCommunityId(told?.trim()) ?? null;
}

export function houseCommunity(): string {
  return declaredHouseCommunity() ?? DEFAULT_HOUSE_COMMUNITY;
}

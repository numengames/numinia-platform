import type { Community } from '../../lib/communities';

/** Every community has its Bazaar; one with nothing yet shows an empty room. */
export function communityPaths(communities: readonly Community[]) {
  return communities.map((community) => ({ params: { id: community.id }, props: { community } }));
}

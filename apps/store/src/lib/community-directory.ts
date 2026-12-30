import type { Community } from './communities';

/** The founder has a separate public link but can belong to a personal list. */
export function listedCommunities<T extends Pick<Community, 'state'>>(
  communities: readonly T[],
  mine = false,
): readonly T[] {
  if (mine) return communities;
  const founder = communities.find((community) => community.state === 'founder');
  return communities.filter((community) => community !== founder);
}

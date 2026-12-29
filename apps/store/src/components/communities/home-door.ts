/**
 * lib/home-standing.ts asked with this request's desk: the one way the pages of a home decide
 * who is of it.
 */
import { homeStanding, type HomeCommunity, type HomeStanding } from '../../lib/home-standing';
import { communityDesk } from './catalogue';

/** Who this wallet is in the community now. */
export async function standingIn(
  wallet: string | null,
  community: HomeCommunity,
): Promise<HomeStanding> {
  return homeStanding(communityDesk(), wallet, community);
}

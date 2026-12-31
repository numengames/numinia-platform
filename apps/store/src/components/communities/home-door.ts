/**
 * lib/home-standing.ts asked with this request's session and desk: the one way the
 * pages of a home decide who is of it.
 */
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import type { Community } from '../../lib/communities';
import {
  homeStanding,
  mayEnterHome,
  type HomeCommunity,
  type HomeStanding,
} from '../../lib/home-standing';
import { communityDesk } from './catalogue';
import { gone, loadRoom, type RoomPath, type RoomRequest } from './room-load';

interface Cookies {
  get(name: string): { readonly value: string } | undefined;
}

/** Who this wallet is in the community now. */
export async function standingIn(
  wallet: string | null,
  community: HomeCommunity,
): Promise<HomeStanding> {
  return homeStanding(communityDesk(), wallet, community);
}

/** Whether this session may see the home's things. */
export async function entersHome(cookies: Cookies, community: HomeCommunity): Promise<boolean> {
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  return mayEnterHome(communityDesk(), asker, community);
}

/** `loadRoom` for the page of one of a home's things: to anyone else it is not there (404). */
export async function loadHomeRoom<Props extends object>(
  asked: RoomRequest & { readonly cookies: Cookies },
  paths: (
    communities: readonly Community[],
  ) => readonly RoomPath<Props>[] | Promise<readonly RoomPath<Props>[]>,
): Promise<(Props & { readonly community: Community }) | Response> {
  const found = await loadRoom(asked, paths);
  if (found instanceof Response) return found;
  if (!(await entersHome(asked.cookies, found.community))) return gone();
  asked.response?.headers.set('cache-control', 'private, no-store');
  return found;
}

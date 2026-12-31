/**
 * The rooms of a community, resolved on request: the communities public now
 * (born ones in, retired and closed ones out), then the one page of the room's
 * own list that the address names. A till that cannot be read answers 503,
 * never a 404. One read of the till per request, shared with the menu
 * (catalogue.ts requestCommunities).
 */

import { SESSION_COOKIE } from '../../lib/auth/server';
import type { Community } from '../../lib/communities';
import { readCommunityId } from '../../lib/community-teams';
import { houseCommunity } from '../../lib/house-community';
import { requestCommunities } from './catalogue';
import { COMMUNITIES } from './register';

/** As fresh as the community's card. */
export const ROOM_CACHE = 'public, max-age=60';

export const gone = (): Response =>
  new Response(null, { status: 404, headers: { 'cache-control': 'public, max-age=10' } });
const unread = (): Response =>
  new Response(null, {
    status: 503,
    headers: { 'cache-control': 'no-store', 'retry-after': '30' },
  });

export async function publishedRoom(
  id: string | undefined,
  request: Request,
): Promise<Community | Response> {
  const communityId = readCommunityId(id);
  if (communityId === undefined) return gone();
  const read = await requestCommunities(request);
  // The house cannot be closed: its filed face stands while the till is away.
  if (!read.ok)
    return (
      COMMUNITIES.find((entry) => entry.id === houseCommunity() && id === houseCommunity()) ??
      unread()
    );
  return read.communities.find((entry) => entry.id === communityId) ?? gone();
}

/** Whether the request brings a session cookie, valid or not. */
export const bringsSession = (request: Request): boolean =>
  (request.headers.get('cookie') ?? '')
    .split(';')
    .some((part) => part.trim().startsWith(`${SESSION_COOKIE}=`));

/** An answer to a session, or about a prepared community, is never a shared copy. */
export const roomCache = (community: Community, session: boolean): string =>
  session || community.visibility === 'house' ? 'private, no-store' : ROOM_CACHE;

/**
 * For a room with a loader of its own: the answer that closes it (404 retired or
 * closed; 503 for one only the till knows), or undefined to let the loader speak.
 * A filed community keeps its static face while the till is away.
 */
export async function closedRoom(
  id: string | undefined,
  request: Request,
): Promise<Response | undefined> {
  const found = await publishedRoom(id, request);
  if (!(found instanceof Response)) return undefined;
  return found.status === 503 && COMMUNITIES.some((entry) => entry.id === id) ? undefined : found;
}

export interface RoomPath<Props> {
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly props?: Props;
}

export interface RoomRequest {
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly request: Request;
  readonly response?: { readonly headers: Headers };
}

/** `paths` is what the room would have listed at build, asked for this one community. */
export async function loadRoom<Props extends object>(
  { params, request, response }: RoomRequest,
  paths: (
    communities: readonly Community[],
  ) => readonly RoomPath<Props>[] | Promise<readonly RoomPath<Props>[]>,
  room: typeof publishedRoom = publishedRoom,
): Promise<(Props & { readonly community: Community }) | Response> {
  const community = await room(params['id'], request);
  if (community instanceof Response) return community;
  const page = (await paths([community])).find((path) =>
    Object.entries(path.params).every(([key, value]) => (value ?? '') === (params[key] ?? '')),
  );
  if (page === undefined) return gone();
  response?.headers.set('cache-control', roomCache(community, bringsSession(request)));
  return { ...(page.props as Props), community };
}

/**
 * What a route served on demand lists: the communities that are public now
 * (lib/community-resolve.ts, asked of this request's desk) and their
 * encounters. Read once per request and never kept, so a failed read is never
 * served again.
 */

import type { AccountDesk } from '../../lib/accounts';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { accountsFrom } from '../../lib/accounts-source';
import type { Community, Ritual } from '../../lib/communities';
import { readPreparedCommunity } from '../../lib/community-prepared';
import { mergedCommunities, type MergedRead } from '../../lib/community-resolve';
import { allRituals, readTillRituals } from '../../lib/rituals-till';
import { runtimeBinding } from '../../lib/runtime-env';
import { shownCommunities } from '../../lib/world-owner';
import { loadWorldIndexFor } from '../mundos/world-index-data';
import { COMMUNITIES, communityRituals, REGISTER, rituals, SOLO_COMMUNITY } from './register';

export function communityDesk(): AccountDesk | null {
  return accountsFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });
}

/** The public communities; an installation of a single community lists only that one. */
export async function publicCommunities(
  desk: AccountDesk | null = communityDesk(),
): Promise<MergedRead> {
  const read = await mergedCommunities(desk, REGISTER);
  if (!read.ok || SOLO_COMMUNITY === null) return read;
  return { ok: true, communities: read.communities.filter(({ id }) => id === SOLO_COMMUNITY) };
}

/** The public communities naming only the worlds this session may see (lib/world-owner.ts). */
export async function shownTo(
  token?: string,
  desk: AccountDesk | null = communityDesk(),
): Promise<MergedRead> {
  const read = await publicCommunities(desk);
  if (!read.ok) return read;
  const asker = token === undefined ? null : await sessionAsker(token);
  const { hidden } = await loadWorldIndexFor(asker);
  return { ...read, communities: shownCommunities(read.communities, hidden) };
}

export const sessionToken = (request: Request): string | undefined =>
  request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);

/** One read for everything a rendered page asks; it goes with the request. */
const reads = new WeakMap<Request, Promise<MergedRead>>();

export function requestCommunities(request: Request): Promise<MergedRead> {
  const read = reads.get(request) ?? shownTo(sessionToken(request));
  reads.set(request, read);
  return read;
}

/**
 * The communities the menu and the strip name. A page written at build keeps
 * the register's; one served on demand names those public now, and none when
 * the cards cannot be read.
 */
export async function chromeCommunities(
  request: Request,
  prerendered: boolean,
): Promise<readonly Community[]> {
  if (prerendered) return COMMUNITIES;
  const read = await requestCommunities(request);
  return read.ok ? read.communities : [];
}

/**
 * The one community a page's address names, for the page's own chrome (its name, its colours): one
 * public now, or a prepared one for whoever runs it. An address anyone can type names nothing else,
 * so a 404 is the same for a community that is not public and for one that does not exist.
 */
export async function chromeCommunity(
  request: Request,
  prerendered: boolean,
  id: string | null,
): Promise<Community | null> {
  if (id === null) return null;
  const read = prerendered ? null : await requestCommunities(request);
  // A filed community keeps its face while the till is away (room-load.ts closedRoom).
  const shown = read?.ok ? read.communities : COMMUNITIES;
  const found = shown.find((entry) => entry.id === id);
  if (found !== undefined || prerendered) return found ?? null;
  if (!REGISTER.some((entry) => entry.id === id && entry.visibility === 'house')) return null;
  const asker = await sessionAsker(sessionToken(request));
  const own = await readPreparedCommunity(communityDesk(), asker, REGISTER, id);
  return own.status === 200 ? own.community : null;
}

/** What a list page draws: the communities public now, or the answer to send instead. */
export async function pageCommunities(request: Request): Promise<readonly Community[] | Response> {
  const read = await requestCommunities(request);
  return read.ok ? read.communities : read.response;
}

/**
 * The city's encounters of those communities, the files and the till's rows.
 * `complete` is false when the rows could not be read: the files alone then,
 * an answer nobody should keep.
 */
export async function cityEncounters(
  desk: AccountDesk | null,
  communities: readonly Community[],
  upcomingOnly: boolean,
  now: number = Date.now(),
): Promise<{ readonly events: readonly Ritual[]; readonly complete: boolean }> {
  const rows = desk === null ? [] : await readTillRituals(desk, null, upcomingOnly, communities);
  const files = rituals(new Date(now), communities);
  return {
    events: allRituals(files, rows ?? [], communities, now),
    complete: rows !== null,
  };
}

export type FiledEncounter =
  | { readonly status: 200; readonly ritual: Ritual; readonly community: Community }
  | { readonly status: 404 | 502 };

/**
 * The page of an encounter kept in a file, anniversaries included: only of a
 * community public now. 502 when the till cannot say which ones are.
 */
export async function filedEncounter(
  request: Request,
  id: string | undefined,
): Promise<FiledEncounter> {
  const read = await requestCommunities(request);
  if (!read.ok) return { status: 502 };
  const ritual = communityRituals(new Date(), read.communities).find((entry) => entry.id === id);
  const community = read.communities.find((entry) => entry.id === ritual?.community);
  return ritual && community ? { status: 200, ritual, community } : { status: 404 };
}

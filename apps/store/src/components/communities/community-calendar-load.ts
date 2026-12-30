/**
 * What a community's own calendar needs, read on the server: the community
 * (one public now, filed or born on the site, or a prepared one shown to
 * whoever runs it), its files and its live rows from
 * the till, narrowed to it (lib/community-calendar.ts). The page and the
 * .ics ask here, in every locale: one place, so they can never differ.
 */

import type { Asker } from '../../lib/accounts';
import { communityFeed, ownRituals } from '../../lib/community-calendar';
import { readCommunityId } from '../../lib/community-teams';
import { ritualsOf, type Community, type Ritual } from '../../lib/communities';
import { siteOrigin } from '../../lib/env';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { readPreparedCommunity } from '../../lib/community-prepared';
import { readTillRituals } from '../../lib/rituals-till';
import { communityDesk, publicCommunities } from './catalogue';
import { communityRituals, REGISTER } from './register';

export type CommunityCalendarLoad =
  | { readonly status: 404 | 502 | 503; readonly cache: string }
  | {
      readonly status: 200;
      readonly community: Community;
      readonly rituals: readonly Ritual[];
      readonly cache: string;
      /** True for a prepared community, shown only to whoever runs it. */
      readonly prepared: boolean;
    };

const PUBLIC_CACHE = 'public, max-age=60';

/** The community and its public encounters; `session` lets whoever runs a prepared one see it. */
export async function loadCommunityCalendar(
  id: string | undefined,
  session?: string,
): Promise<CommunityCalendarLoad> {
  const communityId = readCommunityId(id);
  if (communityId === undefined) return { status: 404, cache: 'public, max-age=10' };
  const desk = communityDesk();
  const read = await publicCommunities(desk);
  if (!read.ok) return { status: 502, cache: 'no-store' };
  // A home's calendar is one of its rooms: it resolves as the other rooms do.
  let community: Community | undefined = read.communities.find((entry) => entry.id === communityId);
  // With a session the page marks the reader's own places (and a home's private days): never a shared copy.
  let cache = session === undefined ? PUBLIC_CACHE : 'private, no-store';
  let prepared = false;
  // Who the places are read for: a public calendar is the same for everybody.
  let asker: Asker | null = null;
  if (community === undefined) {
    // Not public now: only whoever runs a prepared one sees it, never from a cache.
    asker = session === undefined ? null : await sessionAsker(session);
    const own =
      asker === null ? null : await readPreparedCommunity(desk, asker, REGISTER, communityId);
    if (own?.status !== 200) return { status: 404, cache: 'public, max-age=10' };
    community = own.community;
    cache = 'private, no-store';
    prepared = true;
  }
  // Every row of this community, not cancelled (past ones too): the till filters, ownRituals checks again.
  const rows =
    desk === null ? [] : await readTillRituals(desk, [community.id], false, [community], asker);
  if (rows === null) cache = 'no-store';
  const now = Date.now();
  return {
    status: 200,
    community,
    rituals: ownRituals(
      community,
      ritualsOf(community.id, communityRituals(new Date(now), [community])),
      rows ?? [],
      now,
    ),
    cache,
    prepared,
  };
}

/**
 * `<id>/calendar.ics`: that community's feed, or null when it is not a public
 * one (never a prepared one: no session here). A till that fails answers its
 * status, never a 404 a calendar would take as the feed being gone.
 */
export async function loadCommunityFeed(id: string | undefined): Promise<Response | null> {
  const loaded = await loadCommunityCalendar(id);
  if (loaded.status === 404) return null;
  if (loaded.status !== 200) {
    return new Response(null, {
      status: loaded.status,
      headers: { 'cache-control': loaded.cache },
    });
  }
  return new Response(
    communityFeed(loaded.community, loaded.rituals, {
      site: siteOrigin(),
      stamp: Date.now(),
    }),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'cache-control': loaded.cache } },
  );
}

/**
 * One ritual as an iCalendar file: the "Add to your calendar" link on its
 * page. Same writer as the feeds, one event. On demand since cut M: a file
 * of the register by its slug, an encounter of the till by its `rit_` id.
 */

import type { APIRoute } from 'astro';
import { communityDesk, publicCommunities } from '../../components/communities/catalogue';
import { communityRituals } from '../../components/communities/register';
import { icsFeed, pick, type Community, type Ritual } from '../../lib/communities';
import { siteOrigin } from '../../lib/env';
import {
  isTillRitualId,
  ritualFromTill,
  tillRitual,
  withShownPlaces,
} from '../../lib/rituals-till';

export const prerender = false;

/** The ritual of an id and the communities it is written with, or the status to answer. */
type Lookup =
  | { readonly ritual: Ritual; readonly communities: readonly Community[] }
  | { readonly status: 404 | 502 };

const ABSENT: Lookup = { status: 404 };
/** The cards or the closures cannot be read: whether it may be served is not known. */
const UNKNOWN: Lookup = { status: 502 };

/** Only of a community public now: one withdrawn by its card, or closed, has no file. */
async function ritualById(id: string): Promise<Lookup> {
  const desk = communityDesk();
  if (!isTillRitualId(id)) {
    const now = await publicCommunities(desk);
    if (!now.ok) return UNKNOWN;
    const ritual = communityRituals(new Date(), now.communities).find((entry) => entry.id === id);
    return ritual ? { ritual, communities: now.communities } : ABSENT;
  }
  const found = await tillRitual(desk, id);
  if (desk === null || found === null || found.cancelledAt !== null) return ABSENT;
  const now = await publicCommunities(desk);
  if (!now.ok) return UNKNOWN;
  const community = now.communities.find((entry) => entry.id === found.communityId);
  const [row] = await withShownPlaces(desk, [found], now.communities);
  return community && row
    ? { ritual: ritualFromTill(row, community.name, Date.now()), communities: now.communities }
    : ABSENT;
}

export const GET: APIRoute = async ({ params }) => {
  const found = await ritualById(params.id ?? '');
  if ('status' in found) {
    return new Response(null, { status: found.status, headers: { 'cache-control': 'no-store' } });
  }
  const { ritual, communities } = found;
  return new Response(
    icsFeed([ritual], communities, {
      name: `${pick(ritual.title, 'en')} · Numinia`,
      site: siteOrigin(),
      locale: 'en',
      stamp: Date.now(),
    }),
    {
      // Kept nowhere: it must be gone the day its community is.
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' },
    },
  );
};

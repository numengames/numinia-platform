import type { APIRoute } from 'astro';
import { cityEncounters, communityDesk, shownTo } from '../../components/communities/catalogue';
import { loadWorldIndex } from '../../components/mundos/world-index-data';
import { cityStats, joinedMonths } from '../../lib/city-stats';

export const prerender = false;

/**
 * Public aggregates only, of the communities public now. A failed read is not
 * an empty city: 502 for the cards, 503 for the till's encounters, and the
 * page keeps its dashes.
 */
export const GET: APIRoute = async ({ url }) => {
  const headers = { 'cache-control': 'no-store' };
  const desk = communityDesk();
  if (desk === null) return new Response(null, { status: 503, headers });
  const read = await shownTo(undefined, desk);
  if (!read.ok) return read.response;
  const { events, complete } = await cityEncounters(desk, read.communities, true);
  if (!complete) return new Response(null, { status: 503, headers });
  const stats = cityStats(read.communities, events);
  // `?detail` adds what the statistics page draws: the same public communities, counted.
  if (!url?.searchParams.has('detail')) return Response.json(stats, { headers });
  const index = await loadWorldIndex();
  return Response.json(
    {
      ...stats,
      places: read.communities.flatMap((community) => community.places),
      joined: joinedMonths(read.communities),
      worlds: index.ok ? index.cards.length : null,
    },
    { headers },
  );
};

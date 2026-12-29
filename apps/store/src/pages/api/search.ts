/**
 * What the city's search can find, for one locale: GET ?l=<locale> answers
 * `{ entries: [{ kind, title, sub, path }] }` — the communities public now
 * (those born on the site too), their encounters, their worlds of the index
 * and the city's own screens.
 * Public and keyless: nothing here that the site's pages do not already
 * show to a visitor. No people.
 *
 * The worlds come from the index's kept answer (30 s); when the fleet
 * cannot be read the search still answers, without worlds.
 */

import { SUPPORTED_LOCALES } from '@numinia/domain';
import type { APIRoute } from 'astro';
import { cityEncounters, communityDesk, shownTo } from '../../components/communities/catalogue';
import { loadWorldIndex } from '../../components/mundos/world-index-data';
import { ownerLabel } from '../../lib/world-owner';
import { placeOf } from '../../lib/place-menu';
import { searchEntries } from '../../lib/search';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const asked = url.searchParams.get('l');
  const locale = SUPPORTED_LOCALES.find((known) => known === asked) ?? 'en';
  const desk = communityDesk();
  const read = await shownTo(undefined, desk);
  if (!read.ok) return read.response;
  const [{ events, complete }, index] = await Promise.all([
    cityEncounters(desk, read.communities, false),
    loadWorldIndex().catch(() => ({ ok: false as const })),
  ]);
  const names = new Map(read.communities.map((community) => [community.id, community.name]));
  const entries = searchEntries(
    {
      communities: read.communities,
      encounters: events,
      // The index keeps its own list: a world goes only with a community public now.
      worlds: (index.ok ? index.cards : []).flatMap((world) => {
        const name = world.person
          ? ownerLabel(world.community.name, locale)
          : names.get(world.community.id);
        return name === undefined ? [] : [{ id: world.id, name: world.name, community: { name } }];
      }),
      // The platform's rooms are signage for a rank; the public search never lists them.
      pages: placeOf(locale, '/').items.filter((entry) => entry.ranks === undefined),
    },
    locale,
  );
  return new Response(JSON.stringify({ entries }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': complete ? 'public, max-age=60' : 'no-store',
    },
  });
};

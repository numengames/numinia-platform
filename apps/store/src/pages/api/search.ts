/**
 * What the city's search can find, for one locale: GET ?l=<locale> answers
 * `{ entries: [{ kind, title, sub, path }] }` — the published communities,
 * their encounters, the worlds of the index and the city's own screens.
 * Public and keyless: nothing here that the site's pages do not already
 * show to a visitor. No people.
 *
 * The worlds come from the index's kept answer (30 s); when the fleet
 * cannot be read the search still answers, without worlds.
 */

import { SUPPORTED_LOCALES } from '@numinia/domain';
import type { APIRoute } from 'astro';
import { COMMUNITIES, rituals } from '../../components/communities/register';
import { loadWorldIndex } from '../../components/mundos/world-index-data';
import { placeOf } from '../../lib/place-menu';
import { searchEntries } from '../../lib/search';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const asked = url.searchParams.get('l');
  const locale = SUPPORTED_LOCALES.find((known) => known === asked) ?? 'en';
  const index = await loadWorldIndex().catch(() => ({ ok: false as const }));
  const entries = searchEntries(
    {
      communities: COMMUNITIES,
      encounters: rituals(),
      worlds: index.ok ? index.cards : [],
      pages: placeOf(locale, '/').items,
    },
    locale,
  );
  return new Response(JSON.stringify({ entries }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=60',
    },
  });
};

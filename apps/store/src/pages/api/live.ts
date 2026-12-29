/**
 * How many people (and, beside them, AIs) are inside each community's
 * home right now — numbers only. Live and each community's page ask here;
 * the counts are ./_inside.ts'.
 *
 * Public and keyless. Which homes are counted follows the communities public
 * now, read on every request: one withdrawn or closed is dropped at once, a
 * private world is never counted here, and cards that cannot be read answer 502.
 */

import type { APIRoute } from 'astro';
import { shownTo } from '../../components/communities/catalogue';
import { insideOf } from './_inside';
import { countedSedes } from '../../lib/communities';

export const prerender = false;

export const GET: APIRoute = async () => {
  const read = await shownTo();
  if (!read.ok) return read.response;
  const counts = [...(await insideOf(countedSedes(read.communities)))];
  return Response.json(
    {
      inside: Object.fromEntries(counts.map(([id, { people }]) => [id, people])),
      ais: Object.fromEntries(counts.map(([id, { ais }]) => [id, ais])),
    },
    { headers: { 'cache-control': 'public, max-age=30' } },
  );
};

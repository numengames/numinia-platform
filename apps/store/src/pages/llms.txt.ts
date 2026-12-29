/**
 * llms.txt — every address is absolute and matches PUBLIC_SITE_URL (IA-2).
 * On demand, not written at build: it lists the communities public now (born
 * on the site included, under the card's name) and their encounters, so one
 * withdrawn or closed leaves it at once. Cards that cannot be read answer 502;
 * a text missing the till's rows is never kept.
 */

import type { APIRoute } from 'astro';
import { AGORA_PLAZA } from '@numinia/domain';
import { cityEncounters, communityDesk, shownTo } from '../components/communities/catalogue';
import { siteOrigin } from '../lib/env';
import { llmsTxt } from '../lib/llms-txt';

export const prerender = false;

export const GET: APIRoute = async () => {
  const desk = communityDesk();
  const read = await shownTo(undefined, desk);
  if (!read.ok) return read.response;
  const { events, complete } = await cityEncounters(desk, read.communities, false);
  const body = llmsTxt({
    site: siteOrigin(),
    communities: read.communities,
    rituals: events,
    commons: { href: AGORA_PLAZA.worldUrl, name: AGORA_PLAZA.name.en },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'cache-control': complete ? 'public, max-age=60' : 'no-store',
    },
  });
};

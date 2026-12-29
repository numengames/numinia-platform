/**
 * The city's calendar as a live iCalendar feed (cut O, 2026-10-18): the
 * upcoming encounters of the register's files AND the ones published from
 * the city into the till (cut M), which the static /calendar.ics cannot
 * carry — it is written at build. On demand, cached a minute like
 * /api/rituals; a till that is not there leaves the files alone, so the
 * feed is never emptier than the static one. Texts in English (the file's
 * own language); the day is the same everywhere.
 *
 * The communities are those public now, born on the site included, under the
 * card's name. Cards that cannot be read answer 502; a feed missing the
 * till's rows is never kept.
 */

import type { APIRoute } from 'astro';
import {
  cityEncounters,
  communityDesk,
  publicCommunities,
} from '../components/communities/catalogue';
import { icsFeed, upcoming } from '../lib/communities';
import { siteOrigin } from '../lib/env';

export const prerender = false;

export const GET: APIRoute = async () => {
  const now = Date.now();
  const desk = communityDesk();
  const read = await publicCommunities(desk);
  if (!read.ok) return read.response;
  const { events, complete } = await cityEncounters(desk, read.communities, true, now);
  return new Response(
    icsFeed(upcoming(events), read.communities, {
      name: 'Numinia',
      site: siteOrigin(),
      locale: 'en',
      stamp: now,
    }),
    {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'cache-control': complete ? 'public, max-age=60' : 'no-store',
      },
    },
  );
};

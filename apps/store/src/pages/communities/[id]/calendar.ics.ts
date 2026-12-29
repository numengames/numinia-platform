/**
 * One community's calendar as an iCalendar feed: its own encounters only —
 * the register's files, upcoming and held, and the ones published live from
 * the site — so a member's calendar keeps the chronicle's dates too. On
 * demand (the live ones live in the till), any public community of the
 * register or opened from the site; an empty one answers an empty, valid
 * calendar, an unknown or non-public one a 404.
 */

import type { APIRoute } from 'astro';
import { loadCommunityFeed } from '../../../components/communities/community-calendar-load';

export const prerender = false;

export const GET: APIRoute = async ({ params }) =>
  (await loadCommunityFeed(params.id)) ??
  new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });

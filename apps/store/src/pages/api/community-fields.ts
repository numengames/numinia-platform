/**
 * Card t_371c917d (2026-10-18): a community's house override, public — the
 * name or summary the Oracle wrote over the register's file, for the
 * community's own page to show on load. GET `?comunidad=`, answers `{ ok,
 * fields }`; `fields` is null while nobody has edited it. A community public
 * now, born on the site or filed; any other is a 404.
 */

import type { APIRoute } from 'astro';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { listedFor } from '../../lib/community-resolve';
import { communityDesk, publicCommunities } from '../../components/communities/catalogue';
import { answerCommunityFields } from '../../lib/community-fields';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, url }) => {
  const desk = communityDesk();
  const read = await publicCommunities(desk);
  if (!read.ok) return read.response;
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  return answerCommunityFields(desk, url, listedFor(asker, read));
};

/**
 * GET /api/community-pieces?comunidad=<id>: only which sections a public
 * community turned off, with no session (lib/public-pieces.ts). The rest of
 * the settings stays behind /api/saldo/settings.
 */
import type { APIRoute } from 'astro';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { listedFor } from '../../lib/community-resolve';
import { communityDesk, publicCommunities } from '../../components/communities/catalogue';
import { answerPublicPieces } from '../../lib/public-pieces';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, url }) => {
  const desk = communityDesk();
  const read = await publicCommunities(desk);
  if (!read.ok) return read.response;
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  return answerPublicPieces(desk, url, listedFor(asker, read));
};

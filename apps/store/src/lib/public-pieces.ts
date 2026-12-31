/**
 * Which sections a public community turned off, and nothing else of its
 * settings: GET /api/community-pieces?comunidad=<id>, with no session, so the
 * menu a visitor or a stranger sees leaves them out too. The account is read
 * off the register here, never taken from the address.
 */
import type { AccountDesk } from './accounts';
import { teamOf, type Community } from './communities';
import { readCommunityId } from './community-teams';
import { logEvent } from './telemetry';
import { ask, type Log } from './worlds-homes';
import { z } from 'zod';

const SHAPE = z.union([
  z.object({ ok: z.literal(true), off: z.array(z.string()) }),
  z.object({ ok: z.literal(false), problems: z.array(z.string()) }),
]);

const respond = (body: unknown, status: number): Response =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function answerPublicPieces(
  desk: AccountDesk | null,
  url: URL,
  communities: readonly Community[],
  log: Log = logEvent,
): Promise<Response> {
  const id = readCommunityId(url.searchParams.get('comunidad'));
  if (id === undefined) return respond({ error: 'comunidad must be a community id' }, 400);
  const account = await teamOf(communities, id);
  if (account === null) return respond({ error: 'not-found' }, 404);
  if (desk === null) return respond({ error: 'not-bound' }, 503);
  const asked = await ask(log, 'piecesOff', () => desk.piecesOff(account), SHAPE);
  if (!asked.ok) return asked.response;
  if (!asked.value.ok) return respond({ error: 'refused' }, 400);
  return respond({ off: asked.value.off }, 200);
}

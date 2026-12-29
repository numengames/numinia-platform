/**
 * A world's description, written by whoever runs the community that keeps the
 * world (D-124). GET `?world=id` says whether the session may (and, only if it
 * may, how it stands); POST writes it into the community's archive. The rules,
 * and who may, are lib/world-description-api.ts: the session's wallet is read
 * from our own signed cookie, never from the request, and the till decides
 * again.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../components/communities/register';
import { loadWorldIndexFor } from '../../components/mundos/world-index-data';
import { worldDescription } from '../../components/mundos/world-descriptions';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { answerDescription, answerPutDescription } from '../../lib/world-description-api';
import type { DescriptionDoor } from '../../lib/world-description-api';
import { descriptionPen } from './_world-description-pen';
import { desk, fleetWorlds } from './mundos/_fleet';

export const prerender = false;

async function door(cookie: string | undefined): Promise<DescriptionDoor> {
  const [asker, fleet] = await Promise.all([sessionAsker(cookie), fleetWorlds()]);
  // A private world's name too, for whoever may see it.
  const index = await loadWorldIndexFor(asker);
  const names = new Map(index.ok ? index.cards.map((card) => [card.id, card.name]) : []);
  return {
    desk: desk(),
    asker,
    register: REGISTER,
    known: fleet.ids,
    nameOf: (world) => names.get(world),
    read: worldDescription,
    pen: await descriptionPen(),
    now: new Date(),
  };
}

export const GET: APIRoute = async ({ cookies, url }) =>
  answerDescription(await door(cookies.get(SESSION_COOKIE)?.value), url.searchParams.get('world'));

export const POST: APIRoute = async ({ cookies, request }) =>
  answerPutDescription(await door(cookies.get(SESSION_COOKIE)?.value), request);

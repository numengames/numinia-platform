/**
 * «Me apunto» for real (cut «Tu agenda»): GET answers the encounters the
 * session's wallet is going to and how many are going to the ids asked
 * (`?ids=a,b`); POST `{ ritualId, on }` says «voy» or «ya no voy». Any
 * signed-in person; 401 without a session. See ../saldo/index.ts for the
 * trust model and lib/rsvp-source.ts for the rules.
 */

import type { APIRoute } from 'astro';
import { publicCommunities } from '../../components/communities/catalogue';
import { communityRituals } from '../../components/communities/register';
import { accountsFrom } from '../../lib/accounts-source';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { readTillRituals } from '../../lib/rituals-till';
import { answerRsvpChange, answerRsvps, rsvpsFrom } from '../../lib/rsvp-source';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

const source = () => ({
  binding: runtimeBinding('TILL_ACCOUNTS'),
  dataSource: process.env.DATA_SOURCE,
});

/**
 * The encounters of the communities public now, filed (every anniversary
 * too) and the till's live ones; null when the till does not answer.
 */
async function knownIds(): Promise<ReadonlySet<string> | null> {
  const desk = accountsFrom(source());
  const now = await publicCommunities(desk);
  if (!now.ok) return null;
  const ids = new Set(communityRituals(new Date(), now.communities).map((ritual) => ritual.id));
  if (desk === null) return ids;
  const rows = await readTillRituals(desk, null, false, now.communities);
  if (rows === null) return null;
  for (const row of rows) {
    if (row.cancelledAt === null && now.communities.some((entry) => entry.id === row.communityId)) {
      ids.add(row.id);
    }
  }
  return ids;
}

const handle: APIRoute = async ({ cookies, request, url }) => {
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  // Signed out: the answer is 401 whatever the calendar says, so the till is not asked.
  const known = asker === null ? new Set<string>() : await knownIds();
  if (known === null) {
    return Response.json(
      { error: 'till-failed' },
      { status: 502, headers: { 'cache-control': 'private, no-store' } },
    );
  }
  const desk = rsvpsFrom(source());
  return request.method === 'POST'
    ? answerRsvpChange(desk, asker, request, known)
    : answerRsvps(desk, asker, url, known);
};

export const GET = handle;
export const POST = handle;

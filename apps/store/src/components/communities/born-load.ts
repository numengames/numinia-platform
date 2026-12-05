/**
 * What the page of a community the house opened from the site needs, read on
 * the server (house community cards, 2026-12-01): the published card in the
 * till over the register's community, if it has one. The register builds the
 * pages it knows; this serves the rest on demand, so a card shows at once.
 * The same for every locale: the five routes ask here.
 */

import { accountsFrom } from '../../lib/accounts-source';
import type { Community } from '../../lib/communities';
import { readBornCommunity } from '../../lib/community-cards';
import { icsFeed } from '../../lib/communities';
import { env } from '../../lib/env';
import { runtimeBinding } from '../../lib/runtime-env';
import { COMMUNITIES, REGISTER } from './register';

/** A card's page is as fresh as its card: the same minute /api/community-cards keeps. */
const BORN_CACHE = 'public, max-age=60';

export type BornPageLoad =
  | { readonly status: 200; readonly community: Community; readonly cache: string }
  | { readonly status: 404 | 502 | 503; readonly cache: string };

/** The route's rest is one segment, an id: `a` — never `a/b`. */
function idOf(rest: string | undefined): string | undefined {
  return rest !== undefined && !rest.includes('/') ? rest : undefined;
}

export async function loadBornPage(rest: string | undefined): Promise<BornPageLoad> {
  const read = await readBornCommunity(
    accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE }),
    REGISTER,
    idOf(rest),
  );
  if (read.status === 200) return { status: 200, community: read.community, cache: BORN_CACHE };
  return { status: read.status, cache: read.status === 404 ? 'public, max-age=10' : 'no-store' };
}

/**
 * `<id>/calendar.ics` for a community of a card: its page says «Suscribirse»,
 * so the address answers — an empty feed, the community has no encounters of
 * the register's — instead of a 404. Null when the route is not that, or the
 * community is not a card's.
 */
export async function loadBornCalendar(rest: string | undefined): Promise<Response | null> {
  const match = /^([^/]+)\/calendar\.ics$/.exec(rest ?? '');
  if (match === null) return null;
  const loaded = await loadBornPage(match[1]);
  if (loaded.status !== 200) return null;
  return new Response(
    icsFeed([], COMMUNITIES, {
      name: `${loaded.community.name} · Numinia`,
      site: env.publicSiteUrl.replace(/\/$/, ''),
      locale: 'en',
      stamp: Date.now(),
    }),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'cache-control': BORN_CACHE } },
  );
}

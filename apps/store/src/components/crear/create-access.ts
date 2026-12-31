/**
 * What this visitor may create, read on the server before the page answers: nothing without a
 * session, an encounter for whoever runs a community, everything for the house.
 */
import type { AstroGlobal } from 'astro';
import { accountsFrom } from '../../lib/accounts-source';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { communityAccountId } from '../../lib/community-teams';
import { administered } from '../../lib/crear-encuentro';
import { runtimeBinding } from '../../lib/runtime-env';
import { requestCommunities } from '../communities/catalogue';

export interface CreateAccess {
  readonly signedIn: boolean;
  readonly oracle: boolean;
  /** They run at least one community. */
  readonly runs: boolean;
  /** The communities they run could not be read. */
  readonly unavailable: boolean;
}

export async function createAccess(
  Astro: Pick<AstroGlobal, 'cookies' | 'request' | 'response'>,
): Promise<CreateAccess> {
  Astro.response.headers.set('Cache-Control', 'private, no-store');
  const asker = await sessionAsker(Astro.cookies.get(SESSION_COOKIE)?.value);
  if (!asker) return { signedIn: false, oracle: false, runs: false, unavailable: false };
  let runs = false;
  let unavailable = false;
  try {
    const desk = accountsFrom({
      binding: runtimeBinding('TILL_ACCOUNTS'),
      dataSource: process.env.DATA_SOURCE,
    });
    const overview = await desk?.overview(asker.wallet);
    const read = await requestCommunities(Astro.request);
    if (!read.ok) Astro.response.status = read.response.status;
    if (read.ok && overview && 'accounts' in overview) {
      const derived = new Map(
        await Promise.all(
          read.communities.map(async (c) => [c.id, await communityAccountId(c.id)] as const),
        ),
      );
      runs = administered(overview.accounts, read.communities, derived).length > 0;
    } else unavailable = true;
  } catch {
    unavailable = true;
  }
  return { signedIn: true, oracle: asker.house === true, runs, unavailable };
}

/** Which community a page of the panel is asked for, read on the server with the visitor's session. */
import type { APIContext } from 'astro';
import type { SupportedLocale } from '@numinia/domain';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { communityOfAccount } from '../../lib/community-accounts';
import { HOUSE_ACCOUNTS } from '../../lib/house-data';
import { orgFromSearch } from '../../lib/panel';
import { panelDoor } from '../../lib/retired-doors';
import { desk } from '../../pages/api/mundos/_fleet';
import { requestCommunities } from '../communities/catalogue';

type Asked = Pick<APIContext, 'url' | 'request' | 'cookies'>;

/** The person's own organizations, or none when nobody is signed in or the till does not answer. */
async function ownTeams(page: Asked): Promise<readonly string[]> {
  const asker = await sessionAsker(page.cookies.get(SESSION_COOKIE)?.value);
  const till = desk();
  if (asker === null || till === null) return [];
  try {
    const overview = await till.overview(asker.wallet.toLowerCase());
    if (!('accounts' in overview)) return [];
    return overview.accounts.filter((a) => a.kind === 'team' && a.as !== 'house').map((a) => a.id);
  } catch {
    return [];
  }
}

/**
 * The answer of a retired page of the panel; null when the page itself has to answer (an
 * organization whose community has no public page). With no `?org=`, `own` opens the person's
 * community when they have exactly one; otherwise the list.
 */
export async function answerPanelDoor(
  page: Asked,
  locale: SupportedLocale,
  rel: string,
  list: string,
  own = false,
): Promise<Response | null> {
  const asked = orgFromSearch(page.url.search);
  const teams = asked === null && own ? await ownTeams(page) : [];
  const org = asked ?? (teams.length === 1 ? (teams[0] ?? null) : null);
  if (org === null) return panelDoor(locale, null, null, rel, list);
  const read = await requestCommunities(page.request);
  const communities = read.ok ? read.communities : [];
  const accounts = { ...(await communityOfAccount(communities)), ...HOUSE_ACCOUNTS };
  // The address may name the till's account or, as the menus of a community do, the community itself.
  const id = Object.hasOwn(accounts, org) ? accounts[org] : org;
  const community = communities.some((entry) => entry.id === id) ? (id ?? null) : null;
  return panelDoor(locale, org, community, rel, list);
}

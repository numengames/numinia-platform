/**
 * The page of a prepared community, before it is published: the register
 * builds no page for it, so nobody outside finds it — but whoever runs it has
 * to see what they are preparing. It is shown to the house and to the members
 * of its organization, and to nobody else: to anyone else the address is not
 * there at all (404, never 403 — a prepared community is not announced).
 */

import type { AccountDesk, Asker } from './accounts';
import type { Community } from './communities';

export type PreparedRead =
  { readonly status: 200; readonly community: Community } | { readonly status: 404 };

const ABSENT: PreparedRead = { status: 404 };

export async function readPreparedCommunity(
  desk: Pick<AccountDesk, 'myCommunityRequests'> | null,
  asker: Asker | null,
  register: readonly Community[],
  id: string | undefined,
): Promise<PreparedRead> {
  const community = register.find((entry) => entry.id === id && entry.visibility === 'house');
  if (community === undefined || asker === null) return ABSENT;
  if (asker.house) return { status: 200, community };
  if (desk === null) return ABSENT;
  // Fail closed: a desk that cannot answer shows nothing.
  const asked = await desk.myCommunityRequests(asker.wallet, community.id).catch(() => null);
  if (asked === null || !('standing' in asked) || asked.standing?.member !== true) return ABSENT;
  return { status: 200, community };
}

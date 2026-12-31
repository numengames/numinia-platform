/**
 * D-133 (2026-12-09): a community stays «Preparada» — `visibility:
 * house`, not in the city — until it has its owner. The owner is the person an
 * invitation made one, or an Oracle the house named for the time being; both
 * are owners in the till, so the gate asks the till whether the community's
 * organization has one. Server only: the house's editor of the register
 * (api/admin/community-file.ts) asks before it writes a card published.
 */

import type { AccountDesk } from './accounts';

/** Whether a community has an owner: yes, no, or the till could not say. */
export type OwnerState = 'owned' | 'unowned' | 'unknown';

/** The till's standing of `wallet` towards a community, read as «does it have an owner». */
export async function ownerStateOf(
  desk: AccountDesk | null,
  wallet: string,
  communityId: string,
): Promise<OwnerState> {
  if (desk === null) return 'unknown';
  try {
    const asked = await desk.myCommunityRequests(wallet.toLowerCase(), communityId);
    if (asked.ok !== true || typeof asked.standing?.hasOwner !== 'boolean') return 'unknown';
    return asked.standing.hasOwner ? 'owned' : 'unowned';
  } catch {
    return 'unknown';
  }
}

/** Only a community with an owner may be published; fail closed on anything else. */
export const mayPublish = (state: OwnerState): boolean => state === 'owned';

/**
 * Which community an organization of the till is of (cut G «Hazla tuya»):
 * the organization the house opens for a community has a derived account id
 * (community-teams.ts), and a community's file may name an older one
 * (`team:`). Built once at render from the register, for the panel's Members
 * to find the community's «Peticiones», and for the Census to name each
 * community. Server-side: the register never reaches the browser whole. The
 * register comes in (components/communities/register.ts reads markdown).
 */

import type { Community } from './communities';
import { communityAccountId, readCommunityId } from './community-teams';

/**
 * The till accounts of the communities deleted from the register, so that
 * no list (the strip, «Tus comunidades», Saldo, the house's dialogs) shows
 * them any more. Deleting a community removes its file but leaves its till
 * account (balance, people) on file, untouched; the register keeps the
 * deleted ids in `deleted.json` and this turns them into account ids. Since D-131 the file
 * is legacy — the communities deleted before closing existed, counted as already erased —
 * and the till's closures cover every community closed after it.
 * `deleted` is that file's content, read as untrusted: anything that is not
 * a community id is skipped. An id back on file (a community made again
 * with the same id) is not gone, nor is an account a community on file
 * still names as its `team:`.
 */
export async function goneAccounts(
  deleted: unknown,
  register: readonly Community[],
): Promise<ReadonlySet<string>> {
  if (!Array.isArray(deleted)) return new Set();
  const onFile = await communityOfAccount(register);
  const ids = (deleted as readonly unknown[])
    .map(readCommunityId)
    .filter((id): id is string => id !== undefined);
  const accounts = await Promise.all(ids.map((id) => communityAccountId(id)));
  return new Set(accounts.filter((account) => onFile[account] === undefined));
}

/** `{ accountId: communityId }` for every organization the register ties to a community. */
export async function communityOfAccount(
  register: readonly Community[],
): Promise<Record<string, string>> {
  const pairs = await Promise.all(
    register.map(async (community): Promise<readonly (readonly [string, string])[]> => [
      [await communityAccountId(community.id), community.id],
      ...(community.team === undefined ? [] : [[community.team, community.id] as const]),
    ]),
  );
  return Object.fromEntries(pairs.flat());
}

/** `{ communityId: name }` for the register. */
export function communityNames(register: readonly Community[]): Record<string, string> {
  return Object.fromEntries(register.map((community) => [community.id, community.name]));
}

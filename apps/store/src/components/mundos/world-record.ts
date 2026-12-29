/**
 * What a world's record page asks before it draws: whether the world may be shown to whoever looks,
 * and what they may do in it. Every answer comes from the same places the API of the worlds asks.
 */
import type { AccountDesk, Asker } from '../../lib/accounts';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { readWorldPage, worldPageStatus, type WorldPage } from '../../lib/mundos';
import { logEvent } from '../../lib/telemetry';
import { BUILD_PERMISSION } from '../../lib/world-door';
import { answerWorld } from '../../lib/worlds-homes';
import { desk, fleetWorlds } from '../../pages/api/mundos/_fleet';
import { hiddenFrom, worldRules } from './world-index-data';

/**
 * True when the page must say «not available»: an id the fleet does not have, or a private world
 * for whoever is not of its community. Both get the same answer. A fleet that cannot be read
 * proves nothing: the page is served and says what it can.
 */
export async function worldMissing(id: string, token: string | undefined): Promise<boolean> {
  if ((await worldPageStatus(id, async () => (await fleetWorlds()).ids)) === 404) return true;
  return hiddenFrom(id, await sessionAsker(token));
}

/** The world's answer (GET /api/mundos/<id>), as the asker would get it; null when there is none. */
export async function worldAnswer(id: string, asker: Asker | null): Promise<WorldPage | null> {
  try {
    const fleet = await fleetWorlds();
    const response = await answerWorld(
      desk(),
      asker,
      id,
      fleet.ids,
      logEvent,
      fleet.hosts,
      await worldRules(),
    );
    return response.ok ? readWorldPage(await response.json()) : null;
  } catch {
    return null;
  }
}

/**
 * Whether the pencil is drawn: the house, the world's own person, an owner of its organization or
 * whoever holds a role that administers it or its AIs. A plain member is not offered it. It only
 * decides what is drawn: each write is still judged by its own door.
 */
export async function mayManage(
  till: AccountDesk | null,
  asker: Asker | null,
  page: WorldPage | null,
): Promise<boolean> {
  if (asker === null || page === null || !page.manage || page.home === null) return false;
  if (asker.house || page.home.person) return true;
  if (till === null) return false;
  const wallet = asker.wallet.toLowerCase();
  try {
    const view = await till.roles(wallet, page.home.accountId);
    if (!('members' in view)) return false;
    const me = view.members.find((member) => member.wallet.toLowerCase() === wallet);
    if (me === undefined) return false;
    return (
      me.owner ||
      view.roles.some(
        (role) =>
          (role.position === 0 || me.roleIds.includes(role.id)) &&
          role.permissions.some(
            (permission) => permission === 'manage-organization' || permission === BUILD_PERMISSION,
          ),
      )
    );
  } catch {
    return false;
  }
}

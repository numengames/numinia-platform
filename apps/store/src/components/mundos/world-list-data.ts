/**
 * What the list of worlds knows about whoever looks, asked of the till with the session's wallet:
 * which worlds are yours and your part in them, the organizations you lead and, for those, how many
 * people may enter. Server only; nothing is asked without a session.
 */
import type { AccountDesk, Asker } from '../../lib/accounts';
import { myWorlds } from '../../lib/my-worlds';
import { enterersOf } from '../../lib/world-people';

export type WorldRole = 'lead' | 'member';

export interface MyPart {
  /** False when the till could not be read. */
  readonly ok: boolean;
  /** World id → your part. */
  readonly roles: ReadonlyMap<string, WorldRole>;
  /** The organizations you are an administrator of. */
  readonly leads: ReadonlySet<string>;
  /** World id → people who may enter, for the worlds you lead through an organization. */
  readonly mayEnter: ReadonlyMap<string, number>;
}

const NOBODY: MyPart = { ok: true, roles: new Map(), leads: new Set(), mayEnter: new Map() };

export async function myPart(desk: AccountDesk | null, asker: Asker | null): Promise<MyPart> {
  if (asker === null) return NOBODY;
  const failed: MyPart = { ...NOBODY, ok: false };
  if (desk === null) return failed;
  const wallet = asker.wallet.toLowerCase();
  try {
    const [overview, mine] = await Promise.all([desk.overview(wallet), myWorlds(desk, wallet)]);
    if (mine === null || !('accounts' in overview)) return failed;
    const leads = new Set(
      overview.accounts
        .filter((a) => a.kind === 'team' && a.as !== 'house' && a.role === 'admin')
        .map((a) => a.id),
    );
    const roles = new Map<string, WorldRole>();
    const mayEnter = new Map<string, number>();
    for (const community of mine.communities) {
      const lead = leads.has(community.accountId);
      let people: number | null = null;
      if (lead && community.worldIds.length > 0) {
        try {
          const view = await desk.roles(wallet, community.accountId);
          if ('members' in view) people = enterersOf(view).people.length;
        } catch {
          people = null;
        }
      }
      for (const id of community.worldIds) {
        if (lead || !roles.has(id)) roles.set(id, lead ? 'lead' : 'member');
        if (people !== null) mayEnter.set(id, people);
      }
    }
    for (const id of mine.own ?? []) roles.set(id, 'lead');
    return { ok: true, roles, leads, mayEnter };
  } catch {
    return failed;
  }
}

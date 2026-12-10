/**
 * The organizations the wallet is in, as the chrome's strip and menu read
 * them from GET /api/saldo. Kept apart from lib/belong.ts (which pulls the
 * register's whole vocabulary with it) so that the chrome, loaded on every
 * page, ships only these few lines once someone is signed in. lib/belong.ts
 * re-exports them. The readers of the follows and of the worlds are here for the
 * same reason: the L.A.P.'s page reads them without the register.
 *
 * Pure: no zod, no server code.
 */

/** One organization of yours, as the till's `overview` lists it. */
export interface BelongOrg {
  readonly id: string;
  readonly name: string;
  readonly role: 'admin' | 'member';
}

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const isText = (value: unknown): value is string =>
  typeof value === 'string' && value !== '';

/**
 * The organizations the wallet is in, from GET /api/saldo's body: the teams,
 * never the personal account and never one entered as the house. Null when
 * the body is not an overview.
 */
export function readBelongOrgs(overview: unknown): readonly BelongOrg[] | null {
  if (!isRecord(overview) || !Array.isArray(overview['accounts'])) return null;
  const orgs: BelongOrg[] = [];
  for (const entry of overview['accounts'] as unknown[]) {
    if (!isRecord(entry) || entry['kind'] !== 'team' || entry['as'] === 'house') continue;
    if (!isText(entry['id'])) return null;
    orgs.push({
      id: entry['id'],
      name: isText(entry['name']) ? entry['name'] : entry['id'],
      role: entry['role'] === 'admin' ? 'admin' : 'member',
    });
  }
  return orgs;
}

/** GET /api/follow's body: the ids of the communities followed, or an empty list. */
export function readBelongFollows(body: unknown): readonly string[] {
  if (!isRecord(body) || !Array.isArray(body['mine'])) return [];
  return (body['mine'] as unknown[]).filter(isText);
}

/** GET /api/mundos/mine's body: the world ids by organization, or an empty map. */
export function readBelongWorlds(body: unknown): ReadonlyMap<string, readonly string[]> {
  const worlds = new Map<string, readonly string[]>();
  if (!isRecord(body) || body['ok'] !== true || !Array.isArray(body['communities'])) return worlds;
  for (const team of body['communities'] as unknown[]) {
    if (!isRecord(team) || !isText(team['accountId']) || !Array.isArray(team['worldIds'])) continue;
    worlds.set(team['accountId'], (team['worldIds'] as unknown[]).filter(isText));
  }
  return worlds;
}

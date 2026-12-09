/**
 * The organizations the wallet is in, as the chrome's strip and menu read
 * them from GET /api/saldo. Kept apart from lib/belong.ts (which pulls the
 * register's whole vocabulary with it) so that the chrome, loaded on every
 * page, ships only these few lines once someone is signed in. lib/belong.ts
 * re-exports them.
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

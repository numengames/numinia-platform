/**
 * The installation's own community (`HOUSE_COMMUNITY`): its administrators are the Oracles and
 * it is never closed. Told nothing, the founding one, as before.
 */

import { describe, expect, it } from 'vitest';
import { houseCommunityOf, communityRoles } from '../src/lib/community-teams';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const HOUSE = wallet('99');
const STRANGER = wallet('ee');
const ctx = {} as ExecutionContext;
const roleNames = (community: string, house?: string): readonly string[] =>
  communityRoles(community, 'es', (index) => `r${index}`, house).map(({ name }) => name);

describe('the house community of an installation', () => {
  it('is the founding one when told nothing or nonsense', () => {
    for (const told of [undefined, '', '../x', 7]) {
      expect(houseCommunityOf(told)).toBe('numen-games');
    }
    expect(houseCommunityOf(' my-house ')).toBe('my-house');
  });

  it('gives the Oracles to the declared community only', () => {
    expect(roleNames('my-house', 'my-house')).toContain('Oráculos');
    expect(roleNames('numen-games', 'my-house')).not.toContain('Oráculos');
    expect(roleNames('numen-games')).toContain('Oráculos');
  });

  it('is never closed, and a stranger still gets 403 on it', async () => {
    const shim = migratedTill();
    const desk = new AccountDesk(ctx, { TILL_DB: shim.db, HOUSE_COMMUNITY: 'my-house' });
    const opened = await desk.ensureCommunityTeam(HOUSE, true, 'my-house', 'My House');
    if (!opened.ok) throw new Error(opened.problems.join());
    expect(await desk.settings(STRANGER, opened.account.id, false)).toMatchObject({ ok: false });
    expect(await desk.ensureCommunityTeam(STRANGER, false, 'other', 'Other')).toMatchObject({
      ok: false,
    });
    expect(await desk.closeCommunity(HOUSE, 'my-house', true)).toMatchObject({ ok: false });
    expect(await desk.closeCommunity(HOUSE, 'numen-games', true)).toMatchObject({ ok: true });
  });
});

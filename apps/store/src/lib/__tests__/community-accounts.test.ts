/**
 * Which community an organization is of (cut G): the derived account and
 * the one a community's file names both lead back to the community.
 */

import { describe, expect, it } from 'vitest';
import type { Community } from '../communities';
import { communityAccountId } from '../community-teams';
import { communityNames, communityOfAccount, goneAccounts } from '../community-accounts';

const register = [
  { id: 'reset', name: 'Reset', team: 'acc_t_legacy' },
  { id: 'merge', name: 'Merge', team: undefined },
] as unknown as readonly Community[];

describe('communityOfAccount', () => {
  it('maps the derived account and the named one to the community', async () => {
    const map = await communityOfAccount(register);
    expect(map[await communityAccountId('reset')]).toBe('reset');
    expect(map['acc_t_legacy']).toBe('reset');
    expect(map[await communityAccountId('merge')]).toBe('merge');
    expect(Object.keys(map)).toHaveLength(3);
  });
});

describe('goneAccounts', () => {
  it('turns each deleted id into its account, skipping what is not an id', async () => {
    const gone = await goneAccounts(['p1', 'P 1', 7, null], register);
    expect([...gone]).toEqual([await communityAccountId('p1')]);
  });

  it('keeps an id back on file and an account a community still names', async () => {
    const named = [
      { id: 'kept', name: 'Kept', team: await communityAccountId('old') },
    ] as unknown as readonly Community[];
    expect((await goneAccounts(['merge'], register)).size).toBe(0);
    expect((await goneAccounts(['old'], named)).size).toBe(0);
  });

  it('reads nothing from a file that is not a list', async () => {
    expect((await goneAccounts({ p1: true }, register)).size).toBe(0);
    expect((await goneAccounts(undefined, register)).size).toBe(0);
  });
});

describe('communityNames', () => {
  it('names each community', () => {
    expect(communityNames(register)).toEqual({ reset: 'Reset', merge: 'Merge' });
  });
});

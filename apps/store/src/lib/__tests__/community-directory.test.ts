import { describe, expect, it } from 'vitest';
import { listedCommunities } from '../community-directory';

describe('community directory', () => {
  const founder = { state: 'founder' } as const;
  const open = { state: 'opened' } as const;
  const register = [open, founder] as const;

  it('omits the founder from the public list and count', () => {
    expect(listedCommunities(register)).toEqual([open]);
    expect(listedCommunities([founder])).toEqual([]);
    expect(listedCommunities([open])).toEqual([open]);
    expect(listedCommunities([])).toEqual([]);
  });

  it('keeps the full register for personal membership filtering', () => {
    expect(listedCommunities(register, true)).toEqual(register);
  });
});

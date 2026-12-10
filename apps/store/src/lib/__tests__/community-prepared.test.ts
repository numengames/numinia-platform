/**
 * A prepared community's page: there for the house and for the members of its
 * organization, absent for everybody else — and for a published community,
 * whose page the register builds.
 */

import { describe, expect, it } from 'vitest';
import type { AccountDesk, Asker, DeskMyRequestsAnswer } from '../accounts';
import type { Community } from '../communities';
import { readPreparedCommunity } from '../community-prepared';

const HOUSE: Asker = { wallet: `0x${'99'.repeat(20)}`, house: true };
const ANA: Asker = { wallet: `0x${'ab'.repeat(20)}`, house: false };

const register = [
  { id: 'adigital', visibility: 'house' },
  { id: 'merge', visibility: 'public' },
] as unknown as readonly Community[];

const deskSaying = (
  answer: DeskMyRequestsAnswer | Error,
): Pick<AccountDesk, 'myCommunityRequests'> => ({
  myCommunityRequests: () =>
    answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
});

const member = deskSaying({ ok: true, requests: [], standing: { member: true, hasOwner: true } });
const outsider = deskSaying({
  ok: true,
  requests: [],
  standing: { member: false, hasOwner: true },
});

describe('readPreparedCommunity', () => {
  it('shows a prepared community to the house, with no desk at all', async () => {
    const read = await readPreparedCommunity(null, HOUSE, register, 'adigital');
    expect(read).toEqual({ status: 200, community: register[0] });
  });

  it('shows it to a member of its organization', async () => {
    expect((await readPreparedCommunity(member, ANA, register, 'adigital')).status).toBe(200);
  });

  it('is absent for a person outside, signed in or not', async () => {
    expect((await readPreparedCommunity(outsider, ANA, register, 'adigital')).status).toBe(404);
    expect((await readPreparedCommunity(member, null, register, 'adigital')).status).toBe(404);
  });

  it('is absent when the desk is missing, refuses, says nothing of standing or fails', async () => {
    const refusal = deskSaying({ ok: false, problems: ['unknown'] } as DeskMyRequestsAnswer);
    const bare = deskSaying({ ok: true, requests: [] });
    const broken = deskSaying(new Error('down'));
    for (const desk of [null, refusal, bare, broken]) {
      expect((await readPreparedCommunity(desk, ANA, register, 'adigital')).status).toBe(404);
    }
  });

  it('is absent for a published community, an unknown id and no id', async () => {
    for (const id of ['merge', 'nope', undefined]) {
      expect((await readPreparedCommunity(member, HOUSE, register, id)).status).toBe(404);
    }
  });
});

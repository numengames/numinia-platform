/** Story 8: a `per_` person does what a wallet does. */

import { describe, expect, it } from 'vitest';
import { scheduleDraft } from '../src/db/desk';
import { SEED_TARIFF } from '../src/lib/tariff';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

function till() {
  const { db, sqlite } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db, RESTORE_EPOCH: '0' });
  const person = async (digit: string) => {
    const answer = await desk.signInPerson('wallet', 'secp256k1', `0x${digit.repeat(40)}`);
    if (!answer.ok) throw new Error(answer.problems.join());
    return answer.person;
  };
  return { db, sqlite, desk, person };
}

describe('a per_ person', () => {
  it('creates an organization, follows and places a world', async () => {
    const { desk, person } = till();
    const me = await person('1');
    const made = await desk.createTeam(me, 'Harbour');
    if (!made.ok) throw new Error(made.problems.join());
    const followed = await desk.follow(me, 'harbour');
    expect(followed).toMatchObject({ ok: true });
    expect(JSON.stringify(await desk.myFollows(me))).toContain('harbour');
    const placed = await desk.placeWorld(me, true, ['torre'], made.account.id);
    expect(placed).toMatchObject({ ok: true });
    expect(await desk.worldsOf(me, true, made.account.id)).toMatchObject({ ok: true });
    expect(await desk.overview(me)).toMatchObject({ ok: true });
  });

  it('has a world of their own placed by their number', async () => {
    const { desk, person, sqlite } = till();
    const me = await person('1');
    await desk.overview(me);
    expect(await desk.placeWorld(me, true, ['torre'], me)).toMatchObject({ ok: true });
    expect(sqlite.prepare('SELECT placed_by FROM world_placements').get()).toEqual(
      expect.objectContaining({ placed_by: me }),
    );
  });

  it('closes their other sessions', async () => {
    const { desk, person } = till();
    const me = await person('1');
    const now = Math.floor(Date.now() / 1000);
    const open = async (device: string) => {
      const sid = await desk.openDeviceSession(me, device, now, now + 3600);
      if (sid === null) throw new Error('no session');
      return sid;
    };
    const [here, there] = [await open('Laptop'), await open('Phone')];
    expect(await desk.listDeviceSessions(me, here)).toHaveLength(2);
    expect(await desk.revokeDeviceSession(me, here, 'others')).toBe(true);
    expect(await desk.validDeviceSession(me, here)).toBe(true);
    expect(await desk.validDeviceSession(me, there)).toBe(false);
  });

  it('is blocked without their number staying in the reason or a device label', async () => {
    const { desk, person, sqlite } = till();
    const [me, other] = [await person('1'), await person('2')];
    const now = Math.floor(Date.now() / 1000);
    expect(await desk.openDeviceSession(me, `Phone ${other}`, now, now + 3600)).toBeNull();
    expect(await desk.setAccountBlock(other, true, me, `same as ${other}`)).toBe(true);
    expect(sqlite.prepare('SELECT reason FROM account_blocks').get()).toEqual(
      expect.objectContaining({ reason: 'same as [wallet]' }),
    );
    expect(await desk.openDeviceSession(other, 'Phone', now, now + 3600)).toBeNull();
  });

  it('is blocked by the wallet that signs them in', async () => {
    const { desk, person } = till();
    const [admin, them] = [await person('1'), await person('2')];
    const now = Math.floor(Date.now() / 1000);
    const sid = await desk.openDeviceSession(them, 'Phone', now, now + 3600);
    if (sid === null) throw new Error('no session');
    expect(await desk.setAccountBlock(`0x${'1'.repeat(40)}`, true, admin, 'self')).toBe(false);
    expect(await desk.setAccountBlock(`0x${'2'.repeat(40)}`, true, admin, 'abuse')).toBe(true);
    expect(await desk.validDeviceSession(them, sid)).toBe(false);
    expect(await desk.openDeviceSession(them, 'Phone', now, now + 3600)).toBeNull();
    expect(await desk.setAccountBlock(`0x${'2'.repeat(40)}`, false, admin, 'lifted')).toBe(true);
    expect(await desk.openDeviceSession(them, 'Phone', now, now + 3600)).not.toBeNull();
  });

  it('publishes a tariff version', async () => {
    const { db, person } = till();
    const me = await person('1');
    const draft = {
      startsOn: '2026-10-14',
      sizes: SEED_TARIFF.sizes,
      rules: SEED_TARIFF.rules,
      basis: null,
    };
    expect(await scheduleDraft(db, draft, me, new Date('2026-10-13T12:00:00.000Z'))).toMatchObject({
      ok: true,
      version: { createdBy: me },
    });
  });
});

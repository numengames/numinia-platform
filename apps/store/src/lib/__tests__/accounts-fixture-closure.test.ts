/**
 * Closing a community in the fixture desk (D-131): the trash in memory, who may close and
 * take back, the term that runs out, and the fixture-only way to make it run out at once.
 * It keeps the till's rules (apps/till), in the till's words.
 */

import { describe, expect, it, vi } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import type { AccountDesk, DeskClosure } from '../accounts';
import { createAccountsFixtureDesk, expireClosureOf, type AccountsSeed } from '../accounts-fixture';
import { TRASH_DAYS, type ClosedEntry } from '../community-closure';

let clock = new Date('2026-12-09T10:00:00.000Z');
const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const HOUSE = wallet('99');
const OWNER = wallet('a1');
const MEMBER = wallet('b2');
const STRANGER = wallet('c3');
const seed = deskSeed as unknown as AccountsSeed;
const DAY = 86_400_000;

async function scene(trashMs?: number): Promise<{ desk: AccountDesk; account: string }> {
  clock = new Date('2026-12-09T10:00:00.000Z');
  const desk = createAccountsFixtureDesk(
    seed,
    () => clock,
    trashMs === undefined ? undefined : { trashMs },
  );
  const opened = await desk.ensureCommunityTeam(HOUSE, true, 'vic', 'Vic');
  if (!opened.ok) throw new Error('team');
  const invite = await desk.inviteOwner(HOUSE, true, 'vic', 'Vic');
  if (!invite.ok) throw new Error('invitation');
  expect(await desk.acceptInvitation(OWNER, invite.token)).toMatchObject({
    ok: true,
    accountId: opened.account.id,
  });
  await desk.setMember(HOUSE, opened.account.id, MEMBER, 'member', true);
  return { desk, account: opened.account.id };
}

const closureOk = (answer: unknown): DeskClosure => {
  const typed = answer as { ok: boolean; closure?: DeskClosure };
  if (!typed.ok || typed.closure === undefined) throw new Error(JSON.stringify(answer));
  return typed.closure;
};

describe('closing a community', () => {
  it('puts it in the trash for TRASH_DAYS days, for the house or an owner of its account', async () => {
    const { desk, account } = await scene();
    const closed = closureOk(await desk.closeCommunity(OWNER, 'vic', false));
    expect(closed).toEqual({
      communityId: 'vic',
      accountId: account,
      state: 'trash',
      requestedAt: '2026-12-09T10:00:00.000Z',
      restoreUntil: new Date(clock.getTime() + TRASH_DAYS * DAY).toISOString(),
      booksLockedUntil: null,
      refunds: [],
    });
    const other = await scene();
    expect(closureOk(await other.desk.closeCommunity(HOUSE, 'vic', true)).state).toBe('trash');
  });

  it('refuses a member, a stranger, a house that is not the house, the founder, and a bad ask', async () => {
    const { desk } = await scene();
    expect(await desk.closeCommunity(MEMBER, 'vic', false)).toMatchObject({ ok: false });
    expect(await desk.closeCommunity(STRANGER, 'vic', false)).toMatchObject({ ok: false });
    expect(await desk.closeCommunity(HOUSE, 'numen-games', true)).toEqual({
      ok: false,
      problems: ['the community that founded the city cannot be closed'],
    });
    expect(await desk.closeCommunity(OWNER, 'vic', 'yes' as never)).toMatchObject({ ok: false });
    expect(await desk.closeCommunity('nope', 7 as never, false)).toMatchObject({
      ok: false,
      problems: expect.arrayContaining(['communityId must be a community id']) as string[],
    });
    expect(await desk.closeCommunity(STRANGER, 'unknown-one', false)).toMatchObject({ ok: false });
    // The house may close a community whose account does not exist: it has no account to hide.
    expect(closureOk(await desk.closeCommunity(HOUSE, 'unknown-one', true)).accountId).toBeNull();
  });

  it('refuses closing twice, and a top-up while it is closed', async () => {
    const { desk, account } = await scene();
    await desk.closeCommunity(OWNER, 'vic', false);
    expect(await desk.closeCommunity(OWNER, 'vic', false)).toEqual({
      ok: false,
      problems: ['the community is already closed'],
    });
    expect(await desk.startTopup(OWNER, account, '10', 'http://localhost:4321/', false)).toEqual({
      ok: false,
      problems: ['a closed community takes no top-ups'],
    });
    const back = await desk.restoreCommunity(OWNER, 'vic', false);
    expect(closureOk(back).state).toBe('restored');
  });

  it('finds the seeded account of a community the house never opened, with what it paid in', async () => {
    clock = new Date('2026-12-09T10:00:00.000Z');
    const desk = createAccountsFixtureDesk(seed, () => clock);
    const closed = closureOk(await desk.closeCommunity(HOUSE, 'active-inference', true));
    expect(closed.accountId).toBe('acc_team_active_inference');
    clock = new Date(clock.getTime() + (TRASH_DAYS + 1) * DAY);
    const [purged] = ((await desk.closures(true)) as { closures: DeskClosure[] }).closures;
    expect(purged?.state).toBe('purged');
    expect(purged?.refunds).toHaveLength(1);
    expect(purged?.refunds[0]?.state).toBe('due');
    expect(purged?.refunds[0]?.amountCents).toBeGreaterThan(0);
    expect(purged?.refunds[0]?.amountCents).toBeLessThanOrEqual(1426);
  });
});

describe('taking a community back', () => {
  it('works inside the trash and leaves the community open again', async () => {
    const { desk } = await scene();
    await desk.closeCommunity(OWNER, 'vic', false);
    clock = new Date(clock.getTime() + 10 * DAY);
    expect(closureOk(await desk.restoreCommunity(OWNER, 'vic', false)).state).toBe('restored');
    const closed = await desk.closures(true);
    expect(closed).toMatchObject({ ok: true, closures: [{ state: 'restored' }] });
    // Open again: it can be closed once more.
    expect(closureOk(await desk.closeCommunity(OWNER, 'vic', false)).state).toBe('trash');
  });

  it('is refused with nothing in the trash, once the term has run out, and for those who may not', async () => {
    const { desk } = await scene();
    expect(await desk.restoreCommunity(OWNER, 'vic', false)).toEqual({
      ok: false,
      problems: ['the community has nothing in the trash'],
    });
    await desk.closeCommunity(OWNER, 'vic', false);
    expect(await desk.restoreCommunity(MEMBER, 'vic', false)).toMatchObject({ ok: false });
    clock = new Date(clock.getTime() + TRASH_DAYS * DAY);
    expect(await desk.restoreCommunity(OWNER, 'vic', false)).toEqual({
      ok: false,
      problems: ['the trash has run out: the community is erased'],
    });
  });
});

describe('the closures list', () => {
  it('shows a closure erased when its term has run out, with the books locked six years on', async () => {
    const { desk } = await scene();
    await desk.closeCommunity(OWNER, 'vic', false);
    clock = new Date(clock.getTime() + TRASH_DAYS * DAY);
    const list = (await desk.closures(false)) as { closures: DeskClosure[] };
    expect(list.closures).toHaveLength(1);
    expect(list.closures[0]).toMatchObject({
      state: 'purged',
      booksLockedUntil: '2033-01-08T10:00:00.000Z',
      refunds: [],
    });
  });

  it('asks for the house flag as a boolean', async () => {
    const { desk } = await scene();
    expect(await desk.closures('yes' as never)).toMatchObject({ ok: false });
    expect(await desk.closures(1 as never)).toMatchObject({ ok: false });
  });
});

describe('the fixture-only way to make a closure run out', () => {
  it('makes a closure in the trash run out at once, and only that one', async () => {
    const { desk } = await scene();
    expect(await expireClosureOf(desk, 'vic')).toBe(false);
    await desk.closeCommunity(OWNER, 'vic', false);
    expect(await expireClosureOf(desk, 'vic')).toBe(true);
    expect(await expireClosureOf(desk, 'vic')).toBe(false);
    expect(await expireClosureOf(desk, 'reset')).toBe(false);
    const list = (await desk.closures(true)) as { closures: DeskClosure[] };
    expect(list.closures[0]?.state).toBe('purged');
  });

  it('knows no desk it did not make', async () => {
    expect(await expireClosureOf({} as AccountDesk, 'vic')).toBe(false);
  });

  it('keeps a shorter trash when the walk-through asks for one', async () => {
    const { desk } = await scene(60_000);
    const closed = closureOk(await desk.closeCommunity(OWNER, 'vic', false));
    expect(Date.parse(closed.restoreUntil) - Date.parse(closed.requestedAt)).toBe(60_000);
  });
});

describe('closures kept on disk, taken up again after a restart', () => {
  const DAY_STR = '2026-12-09T09:00:00.000Z';
  const kept = (entries: Record<string, ClosedEntry>) => ({
    trashMs: 30 * DAY,
    closed: vi.fn(async () => entries),
  });
  const restarted = (entries: Record<string, ClosedEntry>) => {
    clock = new Date('2026-12-09T10:00:00.000Z');
    const options = kept(entries);
    return { desk: createAccountsFixtureDesk(seed, () => clock, options), options };
  };

  it('brings back a closure in the trash, which can still be taken back, and reads the file once', async () => {
    const { desk, options } = restarted({
      'active-inference': {
        published: true,
        requestedAt: DAY_STR,
        accountId: 'acc_team_active_inference',
      },
    });
    expect(options.closed).not.toHaveBeenCalled();
    const list = (await desk.closures(true)) as { closures: DeskClosure[] };
    expect(list.closures).toEqual([
      {
        communityId: 'active-inference',
        accountId: 'acc_team_active_inference',
        state: 'trash',
        requestedAt: DAY_STR,
        restoreUntil: new Date(Date.parse(DAY_STR) + 30 * DAY).toISOString(),
        booksLockedUntil: null,
        refunds: [],
      },
    ]);
    // Closing it again is refused, a top-up too; taking it back works; the file was read once.
    expect(await desk.closeCommunity(HOUSE, 'active-inference', true)).toMatchObject({ ok: false });
    expect(
      await desk.startTopup(
        HOUSE,
        'acc_team_active_inference',
        '10',
        'http://localhost:4341/',
        true,
      ),
    ).toEqual({ ok: false, problems: ['a closed community takes no top-ups'] });
    expect(closureOk(await desk.restoreCommunity(HOUSE, 'active-inference', true)).state).toBe(
      'restored',
    );
    expect(options.closed).toHaveBeenCalledTimes(1);
  });

  it('brings back an erased closure with what is due back, and lets it expire only once', async () => {
    const { desk } = restarted({
      vic: {
        published: false,
        requestedAt: DAY_STR,
        accountId: null,
        purgedAt: '2026-12-09T09:30:00.000Z',
        refundCents: 700,
      },
      pending: { published: true, requestedAt: DAY_STR },
      remembered: { published: true },
    });
    expect(await expireClosureOf(desk, 'vic')).toBe(false);
    expect(await expireClosureOf(desk, 'pending')).toBe(true);
    const { closures } = (await desk.closures(false)) as { closures: DeskClosure[] };
    expect(closures.map(({ communityId, state }) => [communityId, state])).toEqual([
      ['vic', 'purged'],
      ['pending', 'purged'],
    ]);
    expect(closures[0]).toMatchObject({
      booksLockedUntil: '2032-12-09T09:30:00.000Z',
      refunds: [{ amountCents: 700, state: 'due' }],
    });
    expect(await desk.restoreCommunity(HOUSE, 'vic', true)).toEqual({
      ok: false,
      problems: ['the trash has run out: the community is erased'],
    });
  });

  it('starts with no closure when nothing is kept, or no way to read it', async () => {
    const { desk } = restarted({});
    expect(await desk.closures(true)).toEqual({ ok: true, closures: [] });
    clock = new Date('2026-12-09T10:00:00.000Z');
    const plain = createAccountsFixtureDesk(seed, () => clock);
    expect(await plain.closures(true)).toEqual({ ok: true, closures: [] });
  });
});

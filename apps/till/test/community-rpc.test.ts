import { expect, it, vi } from 'vitest';
import { RITUAL_PROBLEMS } from '../src/lib/rituals';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const house = `0x${'31'.repeat(20)}`;
const owner = `0x${'32'.repeat(20)}`;
const peer = `0x${'33'.repeat(20)}`;
const author = `0x${'34'.repeat(20)}`;
const words = { en: 'Room', es: 'Sala' };
const hidden = { ok: false, problems: ['not-found'] };

async function open(desk: AccountDesk, communityId: string, wallet: string) {
  const save = (published: boolean) =>
    desk.putCommunityCard(house, true, {
      communityId,
      name: communityId,
      kind: words,
      summary: words,
      places: ['online'],
      links: [],
      published,
    });
  const saved = await save(false);
  expect(saved.ok).toBe(true);
  const invitation = await desk.inviteOwner(house, true, communityId, communityId);
  if (!invitation.ok) throw new Error(invitation.problems.join());
  const accepted = await desk.acceptInvitation(wallet, invitation.token);
  if (!accepted.ok) throw new Error(accepted.problems.join());
  return { saved, save, account: accepted.accountId };
}

it('reads one current draft without listing cards or inheriting a previous owner’s access', async ({
  onTestFinished,
}) => {
  const { db, sqlite } = migratedTill();
  onTestFinished(() => sqlite.close());
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db });
  const amber = await open(desk, 'amber', owner);
  expect((await desk.appointStandIn(house, true, 'jade', owner, 'Jade')).ok).toBe(true);
  const jade = await open(desk, 'jade', peer);
  const list = vi.spyOn(desk, 'communityCards');
  const before = sqlite.prepare('SELECT total_changes() AS n').get();
  expect(await desk.preparedCommunityCard(owner, 'amber')).toEqual(amber.saved);
  expect(await desk.preparedCommunityCard(peer, 'jade')).toEqual(jade.saved);
  expect(await desk.preparedCommunityCard(owner, 'jade')).toEqual(hidden);
  expect(await desk.preparedCommunityCard(peer, 'amber')).toEqual(hidden);
  expect(await desk.preparedCommunityCard(house, 'amber')).toEqual(hidden);
  expect(await desk.preparedCommunityCard(owner, jade.account)).toEqual(hidden);
  expect(await desk.preparedCommunityCard(owner, ['amber', 'jade'])).toEqual(hidden);
  expect(sqlite.prepare('SELECT total_changes() AS n').get()).toEqual(before);
  expect(list).not.toHaveBeenCalled();
  expect(await desk.communityCards(false)).toEqual({ ok: true, cards: [] });
  expect((await jade.save(true)).ok).toBe(true);
  expect(await desk.preparedCommunityCard(peer, 'jade')).toEqual(hidden);
  const withdrawn = await jade.save(false);
  expect(withdrawn.ok).toBe(true);
  expect((await desk.closeCommunity(peer, 'jade', false)).ok).toBe(true);
  expect(await desk.preparedCommunityCard(peer, 'jade')).toEqual(hidden);
  expect(await desk.preparedCommunityCard(owner, 'amber')).toEqual(amber.saved);
  expect((await desk.restoreCommunity(peer, 'jade', false)).ok).toBe(true);
  expect(await desk.preparedCommunityCard(peer, 'jade')).toEqual(withdrawn);
  expect(list).not.toHaveBeenCalledWith(true);
});

it('uses current administration, not authorship or authority in another community, to edit', async ({
  onTestFinished,
}) => {
  const { db, sqlite } = migratedTill();
  onTestFinished(() => sqlite.close());
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db });
  const amber = await open(desk, 'amber', owner);
  const jade = await open(desk, 'jade', peer);
  const role = (level: string) => desk.setMember(owner, amber.account, author, level);
  expect((await role('admin')).ok).toBe(true);
  expect(await desk.preparedCommunityCard(author, 'amber')).toEqual(hidden);
  expect((await amber.save(true)).ok).toBe(true);
  expect((await jade.save(true)).ok).toBe(true);
  const draft = { title: 'First', mode: 'online', start: '2031-02-01', where: 'Lab' };
  const first = await desk.createRitual(author, { ...draft, communityId: 'amber' });
  const second = await desk.createRitual(peer, { ...draft, communityId: 'jade' });
  if (!first.ok || !second.ok) throw new Error('Expected two encounters');
  const edit = {
    ritualId: first.ritual.id,
    communityId: 'amber',
    title: 'Later',
    start: '2031-02-03',
    end: '2031-02-04',
  };
  expect((await role('member')).ok).toBe(true);
  const denied = { ok: false, problems: [RITUAL_PROBLEMS.notAllowed] };
  const missing = { ok: false, problems: [RITUAL_PROBLEMS.noSuchRitual] };
  const before = sqlite.prepare('SELECT total_changes() AS n').get();
  expect(await desk.editRitual(author, edit)).toEqual(denied);
  expect(await desk.editRitual(peer, edit)).toEqual(denied);
  expect(await desk.editRitual(peer, { ...edit, communityId: 'jade' })).toEqual(missing);
  expect(await desk.editRitual(owner, { ...edit, ritualId: second.ritual.id })).toEqual(missing);
  expect(sqlite.prepare('SELECT total_changes() AS n').get()).toEqual(before);
  expect(await desk.ritual(first.ritual.id)).toEqual(first);
  const updated = await desk.editRitual(owner, edit);
  expect(updated).toMatchObject({
    ok: true,
    ritual: { id: edit.ritualId, title: edit.title, createdBy: author, communityId: 'amber' },
  });
  expect(await desk.ritual(first.ritual.id)).toEqual(updated);
  expect(await desk.ritual(second.ritual.id)).toEqual(second);
  expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
});

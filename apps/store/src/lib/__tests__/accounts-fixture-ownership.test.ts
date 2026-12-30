import { expect, it } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';

const staff = `0x${'31'.repeat(20)}`;
const owner = `0x${'32'.repeat(20)}`;
const editor = `0x${'33'.repeat(20)}`;
const other = `0x${'34'.repeat(20)}`;
const communityId = 'quartz-club';
const words = { en: 'Room', es: 'Sala' };
const card = {
  communityId,
  name: 'Quartz',
  kind: words,
  summary: words,
  places: ['online'],
  links: [],
  published: false,
};
const draft = {
  communityId,
  title: 'First',
  mode: 'online' as const,
  start: '2031-02-01',
  where: 'Lab',
  end: null,
  note: null,
  worldId: null,
};

async function scene(standIn = false) {
  const desk = createAccountsFixtureDesk(deskSeed as unknown as AccountsSeed);
  expect((await desk.putCommunityCard(staff, true, card)).ok).toBe(true);
  if (standIn) {
    const saved = await desk.appointStandIn(staff, true, communityId, editor, card.name);
    if (!saved.ok) throw new Error('stand-in');
    expect((await desk.access(editor, saved.accountId)).ok).toBe(true);
  }
  const invite = await desk.inviteOwner(staff, true, communityId, card.name);
  if (!invite.ok) throw new Error('invitation');
  const accepted = await desk.acceptInvitation(owner, invite.token);
  if (!accepted.ok) throw new Error('acceptance');
  const id = accepted.accountId;
  const roster = await desk.roles(owner, id);
  if (!roster.ok) throw new Error('roles');
  const admin = roster.roles.find((role) => role.permissions.includes('administrator'));
  if (!admin) throw new Error('no administrator');
  return { desk, id, admin };
}

const grants = ['setMember', 'giveRole', 'handover'];

it.each(grants)('%s grants administration, not ownership', async (path) => {
  const { desk, id, admin } = await scene(path === 'handover');
  if (path === 'setMember') {
    expect((await desk.setMember(owner, id, editor, 'admin')).ok).toBe(true);
  }
  if (path === 'giveRole') {
    expect((await desk.setMember(owner, id, editor, 'member')).ok).toBe(true);
    expect((await desk.giveRole(owner, id, editor, admin.id)).ok).toBe(true);
  }
  expect.soft(await desk.closeCommunity(editor, communityId, false)).toMatchObject({ ok: false });
  const access = await desk.access(editor, id);
  if (!access.ok) throw new Error('no access');
  expect.soft(access.as).toBe('member');
  expect.soft(access.permissions).toContain('administrator');
  expect.soft(access.permissions).not.toContain('manage-owners');
  const members = await desk.members(owner, id);
  if (!members.ok) throw new Error('members');
  expect(members.members?.find((m) => m.wallet === editor)?.role).toBe('admin');
  const roster = await desk.roles(owner, id);
  if (!roster.ok) throw new Error('no roster');
  expect.soft(roster.members.find((m) => m.wallet === editor)).toMatchObject({
    owner: false,
    roleIds: [admin.id],
  });
  expect((await desk.removeMember(editor, id, owner)).ok).toBe(false);
  expect((await desk.removeMember(owner, id, owner)).ok).toBe(false);
  expect((await desk.closeCommunity(owner, communityId, false)).ok).toBe(true);
  expect((await desk.restoreCommunity(editor, communityId, false)).ok).toBe(false);
  expect((await desk.restoreCommunity(owner, communityId, false)).ok).toBe(true);
});

it('checks current administration, not authorship, and never edits across communities', async () => {
  const { desk, id, admin } = await scene();
  expect((await desk.putCommunityCard(staff, true, { ...card, published: true })).ok).toBe(true);
  expect((await desk.setMember(owner, id, editor, 'admin')).ok).toBe(true);
  const first = await desk.createRitual(editor, draft);
  if (!first.ok) throw new Error('creation');
  const change = {
    communityId,
    ritualId: first.ritual.id,
    title: 'Second',
    start: '2031-02-03',
    end: '2031-02-04',
  };
  expect((await desk.takeRole(owner, id, editor, admin.id)).ok).toBe(true);
  const members = await desk.members(owner, id);
  if (!members.ok) throw new Error('members');
  expect(members.members?.find((m) => m.wallet === editor)?.role).toBe('member');
  expect((await desk.editRitual(editor, change)).ok).toBe(false);
  expect((await desk.giveRole(owner, id, editor, admin.id)).ok).toBe(true);
  expect((await desk.setMember(owner, id, editor, 'member')).ok).toBe(true);
  expect((await desk.editRitual(editor, change)).ok).toBe(false);
  expect((await desk.appointStandIn(staff, true, 'agate', editor, 'Agate')).ok).toBe(true);
  expect((await desk.editRitual(editor, { ...change, communityId: 'agate' })).ok).toBe(false);
  expect(await desk.ritual(change.ritualId)).toEqual(first);
  expect((await desk.setMember(owner, id, other, 'admin')).ok).toBe(true);
  expect(await desk.editRitual(other, change)).toMatchObject({
    ok: true,
    ritual: { createdBy: editor, id: change.ritualId, title: change.title },
  });
  expect((await desk.removeMember(owner, id, other)).ok).toBe(true);
  expect((await desk.setMember(owner, id, other, 'member')).ok).toBe(true);
  expect((await desk.editRitual(other, { ...change, title: 'Denied' })).ok).toBe(false);
});

it('does not partially join, demote or remove a peer through the balance screen', async () => {
  const { desk, id, admin } = await scene();
  expect((await desk.setMember(owner, id, editor, 'admin')).ok).toBe(true);
  expect((await desk.setMember(editor, id, other, 'admin')).ok).toBe(false);
  expect((await desk.access(other, id)).ok).toBe(false);
  expect((await desk.setMember(owner, id, other, 'admin')).ok).toBe(true);
  expect((await desk.setMember(editor, id, other, 'member')).ok).toBe(false);
  expect((await desk.removeMember(editor, id, other)).ok).toBe(false);
  const before = await desk.roles(owner, id);
  if (!before.ok) throw new Error('roles');
  expect(before.members.find((m) => m.wallet === other)?.roleIds).toEqual([admin.id]);
  expect((await desk.editRole(owner, id, admin.id, { permissions: [] })).ok).toBe(true);
  expect((await desk.createRitual(editor, draft)).ok).toBe(false);
  expect(await desk.setMember(owner, id, other, 'admin')).toEqual({
    ok: false,
    problems: ['no role of the organization carries administrator'],
  });
});

it('removes all administrator grants but preserves unrelated roles', async () => {
  const { desk, id, admin } = await scene();
  const created = await desk.createRole(owner, id, {
    name: 'Delegate',
    color: null,
    hoist: false,
    permissions: ['administrator'],
  });
  if (!created.ok) throw new Error('role');
  const delegate = created.roles.find((r) => r.name === 'Delegate');
  const finance = created.roles.find((r) => r.permissions.includes('manage-balance'));
  if (!delegate || !finance) throw new Error('roles');
  expect((await desk.setMember(owner, id, editor, 'admin')).ok).toBe(true);
  expect((await desk.giveRole(owner, id, editor, admin.id)).ok).toBe(true);
  expect((await desk.giveRole(owner, id, editor, finance.id)).ok).toBe(true);
  const before = await desk.roles(owner, id);
  if (!before.ok) throw new Error('roster');
  expect(before.members.find((m) => m.wallet === editor)?.roleIds).toEqual([
    delegate.id,
    admin.id,
    finance.id,
  ]);
  expect((await desk.setMember(owner, id, editor, 'member')).ok).toBe(true);
  const after = await desk.roles(owner, id);
  if (!after.ok) throw new Error('roster');
  expect(after.members.find((m) => m.wallet === editor)?.roleIds).toEqual([finance.id]);
  expect((await desk.createRitual(editor, draft)).ok).toBe(false);
});

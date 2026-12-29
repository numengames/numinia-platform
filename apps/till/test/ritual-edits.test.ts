import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/db/accounts';
import { RITUAL_PROBLEMS } from '../src/lib/rituals';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const house = `0x${'01'.repeat(20)}`;
const author = `0x${'02'.repeat(20)}`;
const communityId = 'amber';
const draft = {
  communityId,
  title: 'Original',
  start: '2031-02-01',
  mode: 'online',
  where: 'Lab',
  note: 'Keep',
  worldId: 'room',
};

async function scene() {
  const { db, sqlite } = migratedTill();
  const desk = new AccountDesk({} as ExecutionContext, { TILL_DB: db });
  const team = await desk.ensureCommunityTeam(house, true, communityId, 'Amber');
  if (!team.ok) throw new Error(team.problems.join());
  const account = team.account.id;
  const role = (level: string) => desk.setMember(house, account, author, level, true);
  expect((await role('admin')).ok).toBe(true);
  const made = await desk.createRitual(author, draft);
  if (!made.ok) throw new Error(made.problems.join());
  const original = made.ritual;
  const edit = {
    communityId,
    ritualId: original.id,
    title: 'Updated',
    start: '2031-03-01T22:00:00.000Z',
    end: '2031-03-02T00:00:00.000Z',
  };
  const logs = () =>
    sqlite
      .prepare('SELECT actor, as_house, detail FROM team_log WHERE subject=? AND act=?')
      .all(original.id, 'settings-changed');
  return { db, sqlite, desk, role, original, edit, logs };
}

describe('changing a published encounter', () => {
  it('updates in place, keeping all other fields and auditing an identical retry only once', async () => {
    const { desk, original, edit, logs } = await scene();
    const { title, start, end } = edit;
    const expected = { ok: true, ritual: { ...original, title, start, end, allDay: false } };
    for (let i = 0; i < 2; i++) {
      expect(await desk.editRitual(house, { ...edit, title: ' Updated ' }, true)).toEqual(expected);
      expect(await desk.ritual(original.id)).toEqual(expected);
    }
    expect(logs()).toEqual([
      {
        actor: house,
        as_house: 1,
        detail: JSON.stringify({ ritual: 'edited', title, start, end }),
      },
    ]);
    expect(
      await desk.editRitual(author, { ...edit, start: draft.start, end: draft.start }),
    ).toMatchObject({ ok: true, ritual: { allDay: true } });
    expect(logs()[1]).toMatchObject({ actor: author, as_house: 0 });
  });

  it('refuses malformed input, immutable fields, a crossed scope and a demoted author', async () => {
    const { desk, role, original, edit, logs } = await scene();
    for (const invalid of [
      null,
      [],
      { ...edit, ritualId: 'bad' },
      { ...edit, title: ' ' },
      { ...edit, communityId: '-' },
      { ...edit, end: '2031-02-30' },
      { ...edit, end: null },
      { ...edit, end: '2031-01-01T00:00:00.000Z' },
      { ...edit, createdBy: author },
    ]) {
      expect((await desk.editRitual(author, invalid)).ok).toBe(false);
    }
    expect((await desk.editRitual('bad', edit)).ok).toBe(false);
    expect((await desk.editRitual(author, edit, 'yes')).ok).toBe(false);
    expect((await desk.ensureCommunityTeam(house, true, 'azure', 'Azure')).ok).toBe(true);
    for (const crossed of [
      { ...edit, communityId: 'azure' },
      { ...edit, ritualId: 'rit_0000000000000000' },
    ]) {
      expect(await desk.editRitual(house, crossed, true)).toEqual({
        ok: false,
        problems: [RITUAL_PROBLEMS.noSuchRitual],
      });
    }
    expect((await role('member')).ok).toBe(true);
    expect(await desk.editRitual(author, edit)).toEqual({
      ok: false,
      problems: [RITUAL_PROBLEMS.notAllowed],
    });
    expect(await desk.ritual(original.id)).toEqual({ ok: true, ritual: original });
    expect(logs()).toEqual([]);
  });

  it('rejects a stale permission at commit, with no change or audit entry', async () => {
    const { db, desk, role, original, edit, logs } = await scene();
    const batch = db.batch;
    db.batch = async (statements) => {
      if (statements.length === 3) {
        db.batch = batch;
        expect((await role('member')).ok).toBe(true);
      }
      return batch(statements);
    };
    expect(await desk.editRitual(author, edit)).toEqual({
      ok: false,
      problems: [PROBLEMS.meanwhile],
    });
    expect(await desk.ritual(original.id)).toEqual({ ok: true, ritual: original });
    expect(logs()).toEqual([]);
  });

  it('cannot overwrite a cancellation committed after the permission check', async () => {
    const { db, desk, original, edit, logs } = await scene();
    const batch = db.batch;
    db.batch = async (statements) => {
      if (statements.length === 3) {
        db.batch = batch;
        expect((await desk.cancelRitual(author, original.id)).ok).toBe(true);
      }
      return batch(statements);
    };
    expect(await desk.editRitual(author, edit)).toEqual({
      ok: false,
      problems: [PROBLEMS.meanwhile],
    });
    expect(await desk.ritual(original.id)).toEqual({
      ok: true,
      ritual: { ...original, cancelledAt: expect.any(String) },
    });
    expect(logs()).toEqual([]);
  });

  it('keeps identity, attribution and cancellation immutable even in SQL', async () => {
    const { sqlite, desk, original, edit, logs } = await scene();
    const write = (fields: string) =>
      sqlite.prepare(`UPDATE rituals SET ${fields} WHERE id=?`).run(original.id);
    for (const fields of [
      "community_id='azure'",
      "id='rit_0000000000000000'",
      `created_by='${house}'`,
      "note='other'",
      "title='other', cancelled_at=created_at",
    ]) {
      expect(() => write(fields)).toThrow();
    }
    const cancelled = await desk.cancelRitual(author, original.id);
    expect(cancelled.ok).toBe(true);
    expect(await desk.editRitual(author, edit)).toEqual({
      ok: false,
      problems: [RITUAL_PROBLEMS.cancelled],
    });
    expect(() => write("title='other'")).toThrow();
    expect(() => write('cancelled_at=NULL')).toThrow();
    expect(await desk.ritual(original.id)).toEqual(cancelled);
    expect(logs()).toEqual([]);
  });
});

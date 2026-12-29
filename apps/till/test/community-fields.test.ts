/** The house's name and summary over a community: the pure rules, migration 0049 and the desk. */

import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/db/accounts';
import { COMMUNITY_FIELDS_PROBLEMS, readCommunityFields } from '../src/lib/community-fields';
import { communityAccountId } from '../src/lib/community-teams';
import { ORG_PROBLEMS } from '../src/lib/organizations';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const HOUSE = `0x${'99'.repeat(20)}`;
const PERSON = `per_${'ab'.repeat(16)}`;
const HOLDER = `0x${'cd'.repeat(20)}`;
const at = '2026-12-28T00:00:00.000Z';

function scene() {
  const { db, sqlite } = migratedTill();
  const rows = () =>
    sqlite
      .prepare('SELECT * FROM community_fields')
      .all()
      .map((row) => ({ ...row }));
  /** An organization with one member, its titular or not. */
  const team = (account: string, owner: 0 | 1) =>
    sqlite.exec(`
      INSERT INTO accounts VALUES ('${account}', 'team', '${at}');
      INSERT INTO team_profiles (account_id, name, created_by, created_at)
        VALUES ('${account}', 'T', '${HOUSE}', '${at}');
      INSERT INTO team_members (account_id, wallet, role, added_by, added_at, owner)
        VALUES ('${account}', '${HOLDER}', 'admin', '${HOUSE}', '${at}', ${owner});`);
  return { sqlite, rows, team, desk: new AccountDesk({} as ExecutionContext, { TILL_DB: db }) };
}

const refusal = (...problems: string[]) => ({ ok: false, problems });

describe('the rules of the fields', () => {
  it('take either piece or both, at the limits of the card', () => {
    expect(readCommunityFields({ name: 'n'.repeat(45) })).toEqual({
      ok: true,
      name: 'n'.repeat(45),
      summary: null,
    });
    expect(readCommunityFields({ summary: 's'.repeat(600) })).toEqual({
      ok: true,
      name: null,
      summary: 's'.repeat(600),
    });
    expect(readCommunityFields({ name: 'A', summary: 'B' })).toEqual({
      ok: true,
      name: 'A',
      summary: 'B',
    });
  });

  it('refuse nothing at all, and each piece out of shape', () => {
    const { name, summary, nothing } = COMMUNITY_FIELDS_PROBLEMS;
    for (const sent of [undefined, null, 'x', {}, { other: 'x' }]) {
      expect(readCommunityFields(sent)).toEqual(refusal(nothing));
    }
    for (const bad of ['', ' a', 'a ', 'a\nb', 7, null]) {
      expect(readCommunityFields({ name: bad })).toEqual(refusal(name));
      expect(readCommunityFields({ name: 'A', summary: bad })).toEqual(refusal(summary));
    }
    expect(readCommunityFields({ name: 'n'.repeat(46), summary: 's'.repeat(601) })).toEqual(
      refusal(name, summary),
    );
  });

  it('are in the words the store reads', () => {
    expect(COMMUNITY_FIELDS_PROBLEMS).toEqual({
      community: 'communityId must be a community id',
      name: 'name must be 1 to 80 characters, with no leading or trailing blank',
      summary: 'summary must be 1 to 600 characters, with no leading or trailing blank',
      nothing: 'body must send name and/or summary',
      notHouse: 'only the house edits a community’s card',
      hasOwner: 'that community has a titular already: ask the community to edit its own page',
    });
  });
});

describe('the account desk: the fields of a community', () => {
  it('keeps the piece an edit leaves out, and answers them to anybody', async () => {
    const { desk, rows } = scene();
    expect(await desk.communityFields('a-house')).toEqual({ ok: true, fields: null });
    expect(await desk.editCommunityFields(HOUSE, true, 'a-house', { name: 'One' })).toEqual({
      ok: true,
      fields: {
        communityId: 'a-house',
        name: 'One',
        summary: null,
        editedBy: HOUSE,
        editedAt: expect.any(String),
      },
    });
    const both = await desk.editCommunityFields(PERSON, true, 'a-house', { summary: 'Two' });
    expect(both).toMatchObject({ fields: { name: 'One', summary: 'Two', editedBy: PERSON } });
    expect(await desk.communityFields('a-house')).toEqual(both);
    expect(await desk.editCommunityFields(HOUSE, true, 'a-house', { name: 'Three' })).toMatchObject(
      { fields: { name: 'Three', summary: 'Two' } },
    );
    expect(rows()).toHaveLength(1);
    expect(await desk.communityFields('another')).toEqual({ ok: true, fields: null });
  });

  it('writes nothing for anybody but the house, nor out of shape', async () => {
    const { desk, rows } = scene();
    const name = { name: 'One' };
    expect(await desk.editCommunityFields(HOLDER, false, 'a-house', name)).toEqual(
      refusal(COMMUNITY_FIELDS_PROBLEMS.notHouse),
    );
    expect(await desk.editCommunityFields('x', 'yes', 'a--b', {})).toEqual(
      refusal(
        PROBLEMS.wallet,
        ORG_PROBLEMS.house,
        COMMUNITY_FIELDS_PROBLEMS.community,
        COMMUNITY_FIELDS_PROBLEMS.nothing,
      ),
    );
    expect(await desk.communityFields('Not An Id')).toEqual(
      refusal(COMMUNITY_FIELDS_PROBLEMS.community),
    );
    expect(rows()).toEqual([]);
  });

  it('refuses once the community has a titular, and not for a member who is none', async () => {
    const { desk, rows, sqlite, team } = scene();
    team(await communityAccountId('a-house'), 0);
    expect(await desk.editCommunityFields(HOUSE, true, 'a-house', { name: 'One' })).toMatchObject({
      ok: true,
    });
    const before = rows();
    sqlite.exec('UPDATE team_members SET owner = 1');
    expect(await desk.editCommunityFields(HOUSE, true, 'a-house', { name: 'Two' })).toEqual(
      refusal(COMMUNITY_FIELDS_PROBLEMS.hasOwner),
    );
    expect(rows()).toEqual(before);
    expect(await desk.editCommunityFields(HOUSE, true, 'another', { name: 'Two' })).toMatchObject({
      ok: true,
    });
  });

  it('finds the titular in the older team the community’s card is bound to', async () => {
    const { desk, rows, sqlite, team } = scene();
    team('older', 1);
    sqlite.exec(`INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es,
        summary_en, places, links, published, edited_by, edited_at, account_id)
      VALUES ('a-house', 'c', 'c', 'c', 'c', 'c', '["madrid"]', '[]', 1, '${HOUSE}', '${at}', 'older')`);
    expect(await desk.editCommunityFields(HOUSE, true, 'a-house', { name: 'One' })).toEqual(
      refusal(COMMUNITY_FIELDS_PROBLEMS.hasOwner),
    );
    expect(rows()).toEqual([]);
  });
});

describe('migration 0049', () => {
  it('refuses at the database an id, a text or an editor out of shape, and an empty row', () => {
    const { sqlite, rows } = scene();
    const insert = sqlite.prepare('INSERT INTO community_fields VALUES (?, ?, ?, ?, ?)');
    for (const row of [
      ['A House', 'n', 's', HOUSE, at],
      ['a--b', 'n', 's', HOUSE, at],
      ['a-house', ' n', 's', HOUSE, at],
      ['a-house', 'n', 's'.repeat(601), HOUSE, at],
      ['a-house', 'n', 's', 'nobody', at],
      ['a-house', 'n', 's', HOUSE, 'today'],
      ['a-house', null, null, HOUSE, at],
    ] as const) {
      expect(() => insert.run(...row), row.join()).toThrow('CHECK constraint failed');
    }
    expect(rows()).toEqual([]);
  });
});

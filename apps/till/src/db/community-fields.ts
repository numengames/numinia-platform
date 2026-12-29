/**
 * A community's name and summary as the house writes them over the register,
 * in migration 0049's `community_fields`: one row per community, until it has
 * a titular, who edits its own page. Every argument comes from numinia.com and
 * is read as untrusted.
 */

import { readWallet } from '../lib/accounts';
import { readCardCommunityId } from '../lib/community-cards';
import { COMMUNITY_FIELDS_PROBLEMS, readCommunityFields } from '../lib/community-fields';
import { communityAccountId } from '../lib/community-teams';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { PROBLEMS, refuse, type Refusal } from './accounts';
import { column, instant, text, type Row, type TillDatabase } from './repository';

interface CommunityFields {
  readonly communityId: string;
  /** Null: the register's own stands. */
  readonly name: string | null;
  readonly summary: string | null;
  readonly editedBy: string;
  readonly editedAt: string;
}

export type CommunityFieldsAnswer =
  { readonly ok: true; readonly fields: CommunityFields | null } | Refusal;

// The titular is looked for in the write itself: they may arrive between a check and it. The
// community's account is the derived one, or the older team its card is bound to (0036).
const UPSERT = `
  INSERT INTO community_fields (community_id, name, summary, edited_by, edited_at)
  SELECT ?1, ?2, ?3, ?4, ?5
   WHERE NOT EXISTS (
     SELECT 1 FROM team_members WHERE owner = 1 AND account_id IN (
       SELECT ?6 UNION ALL SELECT account_id FROM community_cards WHERE community_id = ?1))
  ON CONFLICT (community_id) DO UPDATE
     SET name = coalesce(excluded.name, name), summary = coalesce(excluded.summary, summary),
         edited_by = excluded.edited_by, edited_at = excluded.edited_at
  RETURNING *`;

const SELECT_ONE = 'SELECT * FROM community_fields WHERE community_id = ?1';

const nullableText = (row: Row, name: string): string | null =>
  column(row, name) === null ? null : text(row, name);

const fieldsOf = (row: Row): CommunityFields => ({
  communityId: text(row, 'community_id'),
  name: nullableText(row, 'name'),
  summary: nullableText(row, 'summary'),
  editedBy: text(row, 'edited_by'),
  editedAt: instant(row, 'edited_at'),
});

/** `AccountDesk.editCommunityFields`: the house alone, while the community has no titular. */
export async function editCommunityFields(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentCommunity: unknown,
  sentFields: unknown,
  now: Date,
): Promise<CommunityFieldsAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const community = readCardCommunityId(sentCommunity);
  const read = readCommunityFields(sentFields);
  if (wallet === undefined || house === undefined || community === undefined || !read.ok) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(community === undefined ? [COMMUNITY_FIELDS_PROBLEMS.community] : []),
      ...(read.ok ? [] : read.problems),
    );
  }
  if (!house) return refuse(COMMUNITY_FIELDS_PROBLEMS.notHouse);
  const saved = await db
    .prepare(UPSERT)
    .bind(
      community,
      read.name,
      read.summary,
      wallet,
      now.toISOString(),
      await communityAccountId(community),
    )
    .first<Row>();
  return saved === null
    ? refuse(COMMUNITY_FIELDS_PROBLEMS.hasOwner)
    : { ok: true, fields: fieldsOf(saved) };
}

/** `AccountDesk.communityFields`: public; null while the house has written nothing. */
export async function communityFields(
  db: TillDatabase,
  sentCommunity: unknown,
): Promise<CommunityFieldsAnswer> {
  const community = readCardCommunityId(sentCommunity);
  if (community === undefined) return refuse(COMMUNITY_FIELDS_PROBLEMS.community);
  const row = await db.prepare(SELECT_ONE).bind(community).first<Row>();
  return { ok: true, fields: row === null ? null : fieldsOf(row) };
}

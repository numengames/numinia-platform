/**
 * A community's card, kept in the till (house community cards, 2026-12-01):
 * the house creates and edits a community from numinia.com, in migration
 * 0028's `community_cards` — one row per community, replaced on a later
 * save. The register stays the base; the store lays these cards over it.
 * Every argument comes from numinia.com and is read as untrusted.
 */

import { readAccountId, readWallet } from '../lib/accounts';
import {
  COMMUNITY_CARD_PROBLEMS,
  COMMUNITY_LOGO_TYPES,
  joinedDay,
  readCardCommunityId,
  readCardDoes,
  readCardLinks,
  readCardPlaces,
  readCommunityCard,
  readCommunityFace,
  readLogoKey,
  readLogoUpload,
  type CommunityCard,
  type CommunityLogoType,
} from '../lib/community-cards';
import { communityAccountId } from '../lib/community-teams';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { enter, lacking, refuse, type Refusal } from './accounts';
import { column, instant, text, type Row, type TillDatabase } from './repository';

export type CommunityCardsAnswer = { readonly ok: true; readonly cards: CommunityCard[] };

export type CommunityCardAnswer = { readonly ok: true; readonly card: CommunityCard } | Refusal;

const UPSERT_CARD = `
  INSERT INTO community_cards (
    community_id, name, kind_es, kind_en, summary_es, summary_en,
    places, links, published, edited_by, edited_at, created_at
  ) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11
    WHERE ?9 = 0 OR EXISTS (SELECT 1 FROM team_members WHERE account_id = ?12 AND owner = 1)
       OR EXISTS (SELECT 1 FROM community_cards WHERE community_id = ?1 AND published = 1)
  ON CONFLICT (community_id) DO UPDATE
     SET name = excluded.name, kind_es = excluded.kind_es, kind_en = excluded.kind_en,
         summary_es = excluded.summary_es, summary_en = excluded.summary_en,
         places = excluded.places, links = excluded.links, published = excluded.published,
         edited_by = excluded.edited_by, edited_at = excluded.edited_at
  RETURNING *`;

const COLUMNS = `community_id, name, kind_es, kind_en, summary_es, summary_en,
  places, links, published, does_es, does_en, logo, edited_by, edited_at, created_at`;
const SELECT_ALL = `SELECT ${COLUMNS} FROM community_cards ORDER BY community_id`;
const OPEN = `NOT EXISTS (SELECT 1 FROM community_closures AS c
  WHERE c.community_id = community_cards.community_id AND c.restored_at IS NULL)`;
const SELECT_PUBLISHED = `SELECT ${COLUMNS} FROM community_cards WHERE published = 1 AND ${OPEN} ORDER BY community_id`;
const SELECT_PREPARED = `SELECT ${COLUMNS} FROM community_cards
  WHERE community_id = ?1 AND published = 0 AND ${OPEN}
    AND EXISTS (SELECT 1 FROM team_members WHERE account_id = ?2 AND wallet = ?3 AND owner = 1)`;

function parsed(row: Row, name: string): unknown {
  const value: unknown = JSON.parse(text(row, name));
  return value;
}

/** A card from its row, or a throw: the till fails closed on a row the schema does not promise. */
function cardOf(row: Row): CommunityCard {
  const places = readCardPlaces(parsed(row, 'places'));
  const links = readCardLinks(parsed(row, 'links'));
  const published = column(row, 'published');
  const does = readCardDoes({ es: column(row, 'does_es'), en: column(row, 'does_en') });
  const stored = column(row, 'logo');
  const logo = stored === null ? null : readLogoKey(stored);
  if (
    places === undefined ||
    links === undefined ||
    does === undefined ||
    (published !== 0 && published !== 1) ||
    logo === undefined
  ) {
    throw new TypeError('till database: community card is not what the schema promises');
  }
  return {
    communityId: text(row, 'community_id'),
    name: text(row, 'name'),
    kind: { es: text(row, 'kind_es'), en: text(row, 'kind_en') },
    summary: { es: text(row, 'summary_es'), en: text(row, 'summary_en') },
    places,
    links,
    published: published === 1,
    does,
    logo,
    editedBy: text(row, 'edited_by'),
    editedAt: instant(row, 'edited_at'),
    // Migration 0041: a card saved before it, or by the Worker of the deploy window, has none.
    joined: joinedDay(
      column(row, 'created_at') === null ? instant(row, 'edited_at') : instant(row, 'created_at'),
    ),
  };
}

/**
 * `AccountDesk.communityCards`: every card to the house (`house` true), only the
 * published ones to anyone else — anything but `true` is anyone else. By id.
 */
export async function communityCards(
  db: TillDatabase,
  sentHouse: unknown,
): Promise<CommunityCardsAnswer> {
  const { results } = await db
    .prepare(sentHouse === true ? SELECT_ALL : SELECT_PUBLISHED)
    .all<Row>();
  return { ok: true, cards: results.map(cardOf) };
}

/** Use one snapshot for the card, ownership and closure. Never accept a team or a house flag. */
export async function preparedCommunityCard(
  db: TillDatabase,
  sentWallet: unknown,
  sentCommunity: unknown,
): Promise<CommunityCardAnswer> {
  const wallet = readWallet(sentWallet);
  const id = readCardCommunityId(sentCommunity);
  if (wallet === undefined || id === undefined) return refuse('not-found');
  const row = await db
    .prepare(SELECT_PREPARED)
    .bind(id, await communityAccountId(id), wallet)
    .first<Row>();
  return row === null ? refuse('not-found') : { ok: true, card: cardOf(row) };
}

/**
 * `AccountDesk.putCommunityCard`: the house saves one card, creating it or
 * replacing it. Publishing needs an owner (`owner`); a card already published
 * stays published through a save, whoever runs the community.
 */
export async function putCommunityCard(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentCard: unknown,
  now: Date,
): Promise<CommunityCardAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const read = readCommunityCard(sentCard);
  if (wallet === undefined || house === undefined || !read.ok) {
    return refuse(
      ...(wallet === undefined ? [COMMUNITY_CARD_PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(read.ok ? [] : read.problems),
    );
  }
  if (!house) return refuse(COMMUNITY_CARD_PROBLEMS.notHouse);
  const { card } = read;
  const editedAt = now.toISOString();
  // Check ownership in the write itself, even if the caller checked earlier.
  const saved = await db
    .prepare(UPSERT_CARD)
    .bind(
      card.communityId,
      card.name,
      card.kind.es,
      card.kind.en,
      card.summary.es,
      card.summary.en,
      JSON.stringify(card.places),
      JSON.stringify(card.links),
      card.published,
      wallet,
      editedAt,
      await communityAccountId(card.communityId),
    )
    .first<Row>();
  return saved === null ? refuse('owner') : { ok: true, card: cardOf(saved) };
}

const SELECT_ONE = `SELECT ${COLUMNS} FROM community_cards WHERE community_id = ?1`;

/** The card just written, as the schema keeps it, or null when the write was refused. */
async function cardWritten(db: TillDatabase, communityId: string): Promise<CommunityCard | null> {
  const row = await db.prepare(SELECT_ONE).bind(communityId).first<Row>();
  return row === null ? null : cardOf(row);
}

// ---- The face, written by whoever runs the community (migration 0030) -------------------------

const UPSERT_FACE = `
  INSERT INTO community_cards (
    community_id, name, kind_es, kind_en, summary_es, summary_en,
    places, links, published, does_es, does_en, logo, edited_by, edited_at, created_at
  ) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14
    WHERE ?9 = 0 OR EXISTS (SELECT 1 FROM team_members WHERE account_id = ?15 AND owner = 1)
       OR EXISTS (SELECT 1 FROM community_cards WHERE community_id = ?1)
  ON CONFLICT (community_id) DO UPDATE
     SET name = excluded.name, places = excluded.places,
         kind_es = excluded.kind_es, kind_en = excluded.kind_en,
         summary_es = excluded.summary_es, summary_en = excluded.summary_en,
         links = excluded.links, does_es = excluded.does_es, does_en = excluded.does_en,
         logo = excluded.logo, edited_by = excluded.edited_by, edited_at = excluded.edited_at`;

/** Every picture of the community but the one the saved face names; a face refused drops none. */
const DROP_OTHER_LOGOS = `DELETE FROM community_logos WHERE community_id = ?1 AND key IS NOT ?2
  AND EXISTS (SELECT 1 FROM community_cards WHERE community_id = ?1)`;

const HAS_LOGO = `SELECT 1 AS found FROM community_logos WHERE community_id = ?1 AND key = ?2`;

const UPSERT_LOGO = `
  INSERT INTO community_logos (community_id, key, content_type, size_bytes, data, uploaded_by, uploaded_at)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
  ON CONFLICT (community_id, key) DO UPDATE SET uploaded_by = excluded.uploaded_by, uploaded_at = excluded.uploaded_at`;

/** At most three pictures kept per community besides the one its card names: the latest uploads. */
const PRUNE_LOGOS = `
  DELETE FROM community_logos
   WHERE community_id = ?1
     AND key IS NOT (SELECT logo FROM community_cards WHERE community_id = ?1)
     AND key NOT IN (
       SELECT key FROM community_logos WHERE community_id = ?1
        ORDER BY uploaded_at DESC, key LIMIT 3)`;

const SELECT_LOGO = `SELECT content_type, data FROM community_logos WHERE community_id = ?1 AND key = ?2`;

const SELECT_BOUND = `SELECT account_id FROM community_cards WHERE community_id = ?1`;

/** Records the older team the house wrote a community's face through, when it is not the derived one. */
const BIND_ACCOUNT = `UPDATE community_cards SET account_id = ?2 WHERE community_id = ?1`;

/**
 * Whether `accountId` is the community's own account: the one derived from
 * its id, or the older team the till has bound to it (see `BIND_ACCOUNT`).
 */
async function isCommunityAccount(
  db: TillDatabase,
  communityId: string,
  accountId: string,
): Promise<boolean> {
  if (accountId === (await communityAccountId(communityId))) return true;
  const row = await db.prepare(SELECT_BOUND).bind(communityId).first<Row>();
  return row !== null && row['account_id'] === accountId;
}

/** The statements that bind an older team to the community, when the house writes through one. */
async function bindings(
  db: TillDatabase,
  communityId: string,
  accountId: string,
  house: boolean,
): Promise<ReturnType<TillDatabase['prepare']>[]> {
  if (!house || accountId === (await communityAccountId(communityId))) return [];
  return [db.prepare(BIND_ACCOUNT).bind(communityId, accountId)];
}

/**
 * Who may write a community's face: the house — which writes any card, with
 * or without a team behind the community — or whoever holds
 * `manage-organization` in the community's own team, `accountId`, which the
 * store derives from the register, never from the browser. `accountId` must
 * be the community's: the till does not trust the account it is handed to
 * belong to the community it writes. The same entrance as the panel's
 * settings: `enter` knows the team, its roles and who holds them, and a
 * wallet that is nobody there gets «not a member».
 */
async function mayManage(
  db: TillDatabase,
  wallet: string,
  accountId: string,
  communityId: string,
  house: boolean,
): Promise<Refusal | null> {
  if (house) return null;
  if (!(await isCommunityAccount(db, communityId, accountId))) {
    return refuse(COMMUNITY_CARD_PROBLEMS.notYours);
  }
  const entered = await enter(db, wallet, accountId, false);
  return 'problems' in entered ? entered : lacking(entered, 'manage-organization');
}

/**
 * `AccountDesk.editCommunityFace`: whoever runs the community (the house, or
 * a holder of `manage-organization` in `accountId`) writes what its public
 * face says — its name, its cities, the sentence on what it does, its kind,
 * its summary, its links and its logo — and not whether it is published. A
 * card that exists keeps its publication; a community with no card yet gets
 * one from the `base` the store read in the register. A first card that would
 * be public needs an owner, as in `putCommunityCard`: without one nothing is
 * written and the answer is `owner`, never a save nobody sees. Saving drops
 * the community's other pictures.
 */
export async function editCommunityFace(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentAccount: unknown,
  sentFace: unknown,
  now: Date,
): Promise<CommunityCardAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const accountId = readAccountId(sentAccount);
  const read = readCommunityFace(sentFace);
  if (wallet === undefined || house === undefined || accountId === undefined || !read.ok) {
    return refuse(
      ...(wallet === undefined ? [COMMUNITY_CARD_PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(accountId === undefined ? [COMMUNITY_CARD_PROBLEMS.account] : []),
      ...(read.ok ? [] : read.problems),
    );
  }
  const refused = await mayManage(db, wallet, accountId, read.face.communityId, house);
  if (refused !== null) return refused;
  const { face } = read;
  if (face.logo !== null) {
    const found = await db.prepare(HAS_LOGO).bind(face.communityId, face.logo).first<Row>();
    if (found === null) return refuse(COMMUNITY_CARD_PROBLEMS.noLogo);
  }
  await db.batch([
    db
      .prepare(UPSERT_FACE)
      .bind(
        face.communityId,
        face.name,
        face.kind.es,
        face.kind.en,
        face.summary.es,
        face.summary.en,
        JSON.stringify(face.places),
        JSON.stringify(face.links),
        face.base.published,
        face.does.es,
        face.does.en,
        face.logo,
        wallet,
        now.toISOString(),
        await communityAccountId(face.communityId),
      ),
    ...(await bindings(db, face.communityId, accountId, house)),
    db.prepare(DROP_OTHER_LOGOS).bind(face.communityId, face.logo),
  ]);
  const card = await cardWritten(db, face.communityId);
  return card === null ? refuse('owner') : { ok: true, card };
}

export type CommunityLogoPutAnswer =
  { readonly ok: true; readonly key: string; readonly size: number } | Refusal;

/**
 * `AccountDesk.putCommunityLogo`: whoever may manage the community (as in
 * `editCommunityFace`) uploads a picture for it — a type and base64 of at
 * most 200 KB, PNG, JPEG or WebP by its own signature. It is kept under its
 * content's key and shown only once a saved face names it.
 */
export async function putCommunityLogo(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentAccount: unknown,
  sentCommunity: unknown,
  sentType: unknown,
  sentData: unknown,
  now: Date,
): Promise<CommunityLogoPutAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const accountId = readAccountId(sentAccount);
  const communityId = readCardCommunityId(sentCommunity);
  const upload = await readLogoUpload(sentType, sentData);
  if (
    wallet === undefined ||
    house === undefined ||
    accountId === undefined ||
    communityId === undefined ||
    upload === undefined
  ) {
    return refuse(
      ...(wallet === undefined ? [COMMUNITY_CARD_PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(accountId === undefined ? [COMMUNITY_CARD_PROBLEMS.account] : []),
      ...(communityId === undefined ? [COMMUNITY_CARD_PROBLEMS.community] : []),
      ...(upload === undefined ? [COMMUNITY_CARD_PROBLEMS.upload] : []),
    );
  }
  const refused = await mayManage(db, wallet, accountId, communityId, house);
  if (refused !== null) return refused;
  await db.batch([
    db
      .prepare(UPSERT_LOGO)
      .bind(
        communityId,
        upload.key,
        upload.contentType,
        upload.size,
        upload.data,
        wallet,
        now.toISOString(),
      ),
    db.prepare(PRUNE_LOGOS).bind(communityId),
    ...(await bindings(db, communityId, accountId, house)),
  ]);
  return { ok: true, key: upload.key, size: upload.size };
}

export type CommunityLogoAnswer =
  | {
      readonly ok: true;
      readonly contentType: CommunityLogoType;
      readonly data: string;
    }
  | Refusal;

/** `AccountDesk.communityLogo`: public — one picture of a community, by its key, as base64. */
export async function communityLogo(
  db: TillDatabase,
  sentCommunity: unknown,
  sentKey: unknown,
): Promise<CommunityLogoAnswer> {
  const communityId = readCardCommunityId(sentCommunity);
  const key = readLogoKey(sentKey);
  if (communityId === undefined || key === undefined) {
    return refuse(
      ...(communityId === undefined ? [COMMUNITY_CARD_PROBLEMS.community] : []),
      ...(key === undefined ? [COMMUNITY_CARD_PROBLEMS.logoKey] : []),
    );
  }
  const row = await db.prepare(SELECT_LOGO).bind(communityId, key).first<Row>();
  if (row === null) return refuse(COMMUNITY_CARD_PROBLEMS.noLogo);
  const contentType = text(row, 'content_type');
  const known = COMMUNITY_LOGO_TYPES.find((type) => type === contentType);
  if (known === undefined)
    throw new TypeError('till database: logo type is not what the schema promises');
  return { ok: true, contentType: known, data: text(row, 'data') };
}

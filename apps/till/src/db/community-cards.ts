/**
 * A community's card, kept in the till (house community cards, 2026-12-01):
 * the house creates and edits a community from numinia.com, in migration
 * 0028's `community_cards` — one row per community, replaced on a later
 * save. The register stays the base; the store lays these cards over it.
 * Every argument comes from numinia.com and is read as untrusted.
 */

import { readWallet } from '../lib/accounts';
import {
  COMMUNITY_CARD_PROBLEMS,
  readCardLinks,
  readCardPlaces,
  readCommunityCard,
  type CommunityCard,
} from '../lib/community-cards';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { refuse, type Refusal } from './accounts';
import { column, instant, text, type Row, type TillDatabase } from './repository';

export type CommunityCardsAnswer = { readonly ok: true; readonly cards: CommunityCard[] };

export type CommunityCardAnswer = { readonly ok: true; readonly card: CommunityCard } | Refusal;

const UPSERT_CARD = `
  INSERT INTO community_cards (
    community_id, name, kind_es, kind_en, summary_es, summary_en,
    places, links, published, edited_by, edited_at
  ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
  ON CONFLICT (community_id) DO UPDATE
     SET name = excluded.name, kind_es = excluded.kind_es, kind_en = excluded.kind_en,
         summary_es = excluded.summary_es, summary_en = excluded.summary_en,
         places = excluded.places, links = excluded.links, published = excluded.published,
         edited_by = excluded.edited_by, edited_at = excluded.edited_at`;

const COLUMNS = `community_id, name, kind_es, kind_en, summary_es, summary_en,
  places, links, published, edited_by, edited_at`;
const SELECT_ALL = `SELECT ${COLUMNS} FROM community_cards ORDER BY community_id`;
const SELECT_PUBLISHED = `SELECT ${COLUMNS} FROM community_cards WHERE published = 1 ORDER BY community_id`;

function parsed(row: Row, name: string): unknown {
  const value: unknown = JSON.parse(text(row, name));
  return value;
}

/** A card from its row, or a throw: the till fails closed on a row the schema does not promise. */
function cardOf(row: Row): CommunityCard {
  const places = readCardPlaces(parsed(row, 'places'));
  const links = readCardLinks(parsed(row, 'links'));
  const published = column(row, 'published');
  if (places === undefined || links === undefined || (published !== 0 && published !== 1)) {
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
    editedBy: text(row, 'edited_by'),
    editedAt: instant(row, 'edited_at'),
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

/** `AccountDesk.putCommunityCard`: the house saves one card, creating it or replacing it. */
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
  await db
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
    )
    .run();
  return {
    ok: true,
    card: {
      ...card,
      places: [...card.places],
      links: card.links.map((link) => ({ ...link })),
      editedBy: wallet,
      editedAt,
    },
  };
}

/**
 * House community cards (2026-12-01): in production the house (an Oracle)
 * creates and edits communities from numinia.com itself. The cards live in
 * the till and show at once, without waiting for a new build; the register
 * (`src/content/communities/*.md`) stays the base, and a till card overrides
 * a register community field by field, or adds a community the register does
 * not have.
 *
 * This file is the store's half: the pure merge (`withCard`,
 * `communityFromCard`, `mergeRegister`), the readers of what a browser sends
 * (untrusted input → problems in words, never a throw), and the answerers of
 * the three routes. The dev-only file writer (pages/api/admin/community-file.ts)
 * stays for the local site.
 *
 * Who asks is the session's, read from our own signed cookie
 * (lib/auth/session-wallet.ts `sessionAsker`), never from a body. The trust
 * model is lib/accounts-source.ts's. A card is not money: no log in the till.
 */

import { z } from 'zod';
import type { AccountDesk, Asker, DeskCommunityCard, DeskCommunityCardInput } from './accounts';
import {
  byName,
  PLACE_IDS,
  PLACES,
  type Community,
  type Localized,
  type PlaceId,
} from './communities';
import { COMMUNITY_LIMITS } from './community-limits';
import { logoUrl } from './community-overlay';
import { answerCommunities, readCommunityId } from './community-teams';
import { logEvent } from './telemetry';
import { answer, ask, bodyOf, forbidden, lowercase, notBound, type Log } from './worlds-homes';

const NAME_MAX = COMMUNITY_LIMITS.name;
const KIND_MAX = COMMUNITY_LIMITS.kind;
const SUMMARY_MAX = COMMUNITY_LIMITS.summary;
const PLACES_MAX = COMMUNITY_LIMITS.places;
const LINKS_MAX = COMMUNITY_LIMITS.links;
const LABEL_MAX = COMMUNITY_LIMITS.linkLabel;
const HREF_MAX = COMMUNITY_LIMITS.linkHref;

/** The till's own words (apps/till src/lib/community-cards.ts), which the route reads. */
export const COMMUNITY_CARD_PROBLEMS = {
  notHouse: 'only the house edits a community card',
  community: 'communityId must be a community id: lowercase letters, digits and single hyphens',
  name: `name must be 1 to ${NAME_MAX} characters, with no leading or trailing blank`,
  kind: `kind must be { es, en }, each 1 to ${KIND_MAX} characters, with no leading or trailing blank`,
  summary: `summary must be { es, en }, each 1 to ${SUMMARY_MAX} characters, with no leading or trailing blank`,
  places: `places must be 1 to ${PLACES_MAX} different places: ${PLACE_IDS.join(', ')}`,
  links: `links must be 0 to ${LINKS_MAX} { label, href }: a label of 1 to ${LABEL_MAX} characters and an https:// address of up to ${HREF_MAX}`,
  published: 'published must be true or false',
  wallet: 'wallet must be a lowercase 0x wallet',
} as const;

// eslint-disable-next-line no-control-regex -- deliberately matches control characters to reject them
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex -- the same, with the line breaks a summary may keep
const CONTROL_CHAR_BUT_BREAKS = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/;
const HTTPS = /^https:\/\/[^\s]+$/;

type Rec = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A text of 1 to `max` characters, trimmed, without control characters; or undefined. */
export function cleanText(value: unknown, max: number, multiline = false): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > max) return undefined;
  return (multiline ? CONTROL_CHAR_BUT_BREAKS : CONTROL_CHAR).test(trimmed) ? undefined : trimmed;
}

export function cleanPair(
  value: unknown,
  max: number,
  multiline: boolean,
): { readonly es: string; readonly en: string } | undefined {
  if (!isRecord(value)) return undefined;
  const es = cleanText(value['es'], max, multiline);
  const en = cleanText(value['en'], max, multiline);
  return es === undefined || en === undefined ? undefined : { es, en };
}

export function cleanPlaces(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > PLACES_MAX) return undefined;
  const known = PLACE_IDS as readonly unknown[];
  if (!value.every((place) => known.includes(place))) return undefined;
  return new Set<unknown>(value).size === value.length ? (value as readonly string[]) : undefined;
}

export function cleanLinks(
  value: unknown,
): readonly { readonly label: string; readonly href: string }[] | undefined {
  if (!Array.isArray(value) || value.length > LINKS_MAX) return undefined;
  const links: { label: string; href: string }[] = [];
  for (const item of value as readonly unknown[]) {
    const label = isRecord(item) ? cleanText(item['label'], LABEL_MAX) : undefined;
    const href = isRecord(item) ? cleanText(item['href'], HREF_MAX) : undefined;
    if (label === undefined || href === undefined || !HTTPS.test(href)) return undefined;
    links.push({ label, href });
  }
  return links;
}

/**
 * A card as the house sends it to the till — `{ communityId, name, kind,
 * summary, places, links, published }` — read in words: the card, or every
 * problem. Text is trimmed; anything else out of shape is a problem.
 */
export function readCardInput(value: unknown):
  | { readonly ok: true; readonly card: DeskCommunityCardInput }
  | {
      readonly ok: false;
      readonly problems: readonly string[];
    } {
  const raw = isRecord(value) ? value : {};
  const communityId = readCommunityId(raw['communityId']);
  const name = cleanText(raw['name'], NAME_MAX);
  const kind = cleanPair(raw['kind'], KIND_MAX, false);
  const summary = cleanPair(raw['summary'], SUMMARY_MAX, true);
  const places = cleanPlaces(raw['places']);
  const links = cleanLinks(raw['links']);
  const published = raw['published'];
  if (
    communityId === undefined ||
    name === undefined ||
    kind === undefined ||
    summary === undefined ||
    places === undefined ||
    links === undefined ||
    typeof published !== 'boolean'
  ) {
    return {
      ok: false,
      problems: [
        ...(communityId === undefined ? [COMMUNITY_CARD_PROBLEMS.community] : []),
        ...(name === undefined ? [COMMUNITY_CARD_PROBLEMS.name] : []),
        ...(kind === undefined ? [COMMUNITY_CARD_PROBLEMS.kind] : []),
        ...(summary === undefined ? [COMMUNITY_CARD_PROBLEMS.summary] : []),
        ...(places === undefined ? [COMMUNITY_CARD_PROBLEMS.places] : []),
        ...(links === undefined ? [COMMUNITY_CARD_PROBLEMS.links] : []),
        ...(typeof published === 'boolean' ? [] : [COMMUNITY_CARD_PROBLEMS.published]),
      ],
    };
  }
  return { ok: true, card: { communityId, name, kind, summary, places, links, published } };
}

/**
 * The body of the house's POST — `{ id, create, name, kind, places, summary,
 * links, published }`, what the room sends — as a card and whether it is a
 * new one; or the problems in words.
 */
export function readCardBody(
  json: unknown,
):
  | { readonly ok: true; readonly create: boolean; readonly card: DeskCommunityCardInput }
  | { readonly ok: false; readonly problems: readonly string[] } {
  const raw = isRecord(json) ? json : {};
  const read = readCardInput({ ...raw, communityId: raw['id'] });
  if (!read.ok) return read;
  return { ok: true, create: raw['create'] === true, card: read.card };
}

// ---- The merge --------------------------------------------------------------

export { logoUrl };

/** What the community does: the card's sentence over the register's, language by language. */
function doesWith(shown: Localized | undefined, card: DeskCommunityCard): Localized | undefined {
  const es = card.does?.es ?? shown?.es ?? card.does?.en ?? undefined;
  const en = card.does?.en ?? shown?.en ?? card.does?.es ?? undefined;
  return es === undefined || en === undefined ? shown : { ...shown, es, en };
}

/** The logo: the one the community uploaded, else the register's. */
function logoWith(shown: string | undefined, card: DeskCommunityCard): string | undefined {
  return card.logo === undefined || card.logo === null
    ? shown
    : logoUrl(card.communityId, card.logo);
}

/**
 * The register's community with the card's fields over it: name, kind and
 * summary in Spanish and English (any other language the file carries stays
 * as it was), places, links and whether it is published. Everything else —
 * state, image, sede, rituals' home — is the register's.
 */
export function withCard(community: Community, card: DeskCommunityCard): Community {
  return {
    ...community,
    does: doesWith(community.does, card),
    logo: logoWith(community.logo, card),
    // An uploaded logo sits on the dark ground the sphere gives it: it is drawn light.
    ...(typeof card.logo === 'string' ? { logoGround: 'dark' as const } : {}),
    name: card.name,
    kind: { ...community.kind, ...card.kind },
    summary: { ...community.summary, ...card.summary },
    places: card.places as readonly PlaceId[],
    links: card.links.map(({ label, href }) => ({ label, href })),
    visibility: card.published ? 'public' : 'house',
  };
}

/**
 * The day a card joined, when the till sends a real one: never a 29 February,
 * which would leave its anniversary without a day most years (D-142).
 */
function joinedOf(card: DeskCommunityCard): string | undefined {
  const { joined } = card;
  if (joined === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(joined)) return undefined;
  const day = new Date(`${joined}T00:00:00.000Z`);
  return !Number.isNaN(day.getTime()) &&
    day.toISOString().slice(0, 10) === joined &&
    !joined.endsWith('-02-29')
    ? joined
    : undefined;
}

/** A community for a card the register lacks: opened by the house, with nothing else yet. */
export function communityFromCard(card: DeskCommunityCard): Community {
  const joined = joinedOf(card);
  return {
    id: card.communityId,
    name: card.name,
    kind: { ...card.kind },
    places: card.places as readonly PlaceId[],
    summary: { ...card.summary },
    links: card.links.map(({ label, href }) => ({ label, href })),
    state: 'opened',
    does: doesWith(undefined, card),
    logo: logoWith(undefined, card),
    ...(typeof card.logo === 'string' ? { logoGround: 'dark' as const } : {}),
    visibility: card.published ? 'public' : 'house',
    operator: undefined,
    image: undefined,
    model: undefined,
    weekly: [],
    sede: undefined,
    worlds: [],
    homeInProgress: false,
    home: undefined,
    archive: undefined,
    archiveItems: [],
    people: undefined,
    team: undefined,
    ...(joined === undefined ? {} : { joined }),
  };
}

/**
 * The register with the till's cards over it, in the index order (the
 * founder, then by name): a card overrides the register community of its id,
 * or adds one the register does not have.
 */
export function mergeRegister(
  register: readonly Community[],
  cards: readonly DeskCommunityCard[],
): readonly Community[] {
  const byId = new Map(cards.map((card) => [card.communityId, card]));
  const known = new Set(register.map((community) => community.id));
  const over = register.map((community) => {
    const card = byId.get(community.id);
    return card === undefined ? community : withCard(community, card);
  });
  const born = cards.filter((card) => !known.has(card.communityId)).map(communityFromCard);
  return [...over, ...born].sort(byName);
}

// ---- The routes' answers ----------------------------------------------------

const refusal = z.object({ ok: z.literal(false), problems: z.array(z.string()) });
const pair = z.object({ es: z.string(), en: z.string() });
const maybePair = z.object({ es: z.string().nullable(), en: z.string().nullable() });
const card = z.object({
  communityId: z.string(),
  name: z.string(),
  kind: pair,
  summary: pair,
  places: z.array(z.string()),
  links: z.array(z.object({ label: z.string(), href: z.string() })),
  published: z.boolean(),
  // Migration 0030: a till older than that sends neither.
  does: maybePair.optional(),
  logo: z.string().nullable().optional(),
  editedBy: z.string(),
  editedAt: z.string(),
  // Migration 0041: a till older than that sends none.
  joined: z.string().optional(),
});
const SHAPES = {
  cards: z.union([z.object({ ok: z.literal(true), cards: z.array(card) }), refusal]),
  card: z.union([z.object({ ok: z.literal(true), card }), refusal]),
} as const;

/** The till's refusal as the browser gets it: 403 when it is about the house, else 400; the first problem in words too, which the room shows. */
function refused(problems: readonly string[]): Response {
  const status = problems.includes(COMMUNITY_CARD_PROBLEMS.notHouse) ? 403 : 400;
  return answer(
    { ok: false, error: 'refused', problem: problems[0] ?? 'refused', problems },
    status,
  );
}

/** The cards of the till as the pages read them, or the response to send instead. */
export async function cardsOf(
  desk: AccountDesk,
  house: boolean,
  log: Log,
): Promise<
  | { readonly ok: true; readonly cards: readonly DeskCommunityCard[] }
  | {
      readonly ok: false;
      readonly response: Response;
    }
> {
  const asked = await ask(log, 'communityCards', () => desk.communityCards(house), SHAPES.cards);
  if (!asked.ok) return asked;
  if ('problems' in asked.value) return { ok: false, response: refused(asked.value.problems) };
  return { ok: true, cards: asked.value.cards };
}

/**
 * GET /api/community-cards, public: the published cards of the till —
 * `{ ok: true, cards }` — for the pages to overlay on load. Cached for a
 * minute; no till, or an older one, → 503; a till that fails → 502.
 */
export async function answerCommunityCards(
  desk: AccountDesk | null,
  log: Log = logEvent,
): Promise<Response> {
  if (desk === null) return notBound();
  const read = await cardsOf(desk, false, log);
  if (!read.ok) return read.response;
  return Response.json(
    // Public: a card goes out without the wallet of whoever edited it.
    { ok: true, cards: read.cards.map(({ editedBy: _by, ...card }) => card) },
    { headers: { 'cache-control': 'public, max-age=60' } },
  );
}

/** One community as the house room lists it, in the shape of /api/admin/community-file. */
function entryOf(community: Community) {
  return {
    id: community.id,
    name: community.name,
    kind: community.kind,
    places: community.places,
    summary: community.summary,
    links: community.links,
    published: community.visibility === 'public',
    founder: community.state === 'founder',
    image: community.image?.src ?? null,
  };
}

/**
 * GET /api/admin/community-cards: the register with the till's cards over it
 * — every community, published or not — as `{ places, communities }`, the
 * shape the house room reads from the dev file writer. The house alone: 403
 * for any other session or none; 503 without a till (or an older one).
 */
export async function answerAdminCommunityCards(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  if (desk === null) return notBound();
  const read = await cardsOf(desk, true, log);
  if (!read.ok) return read.response;
  const communities = mergeRegister(register, read.cards).map(entryOf);
  const places = PLACE_IDS.map((id) => ({ id, label: PLACES[id].es }));
  return answer({ places, communities });
}

/**
 * POST /api/admin/community-card, JSON `{ id, create, name, kind, places,
 * summary, links, published }`: the house writes one card to the till.
 * Creating refuses an id the register or the till already has (409,
 * `taken`); editing refuses an id neither has (409, `unknown`). 403 for any
 * other session before the body is read, 400 for a body out of shape or a
 * till's refusal, 503 without a till (or an older one), 502 when it fails.
 * The room reads `problem`.
 */
export async function answerPutCommunityCard(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const read = readCardBody(body.json);
  if (!read.ok) return refused(read.problems);
  if (desk === null) return notBound();
  const filed = await cardsOf(desk, true, log);
  if (!filed.ok) return filed.response;
  const { communityId } = read.card;
  const exists =
    register.some((community) => community.id === communityId) ||
    filed.cards.some((filedCard) => filedCard.communityId === communityId);
  if (read.create === exists) {
    return answer({ ok: false, problem: read.create ? 'taken' : 'unknown' }, 409);
  }
  const asked = await ask(
    log,
    'putCommunityCard',
    () => desk.putCommunityCard(lowercase(asker), true, read.card),
    SHAPES.card,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({ level: 'info', kind: 'community-cards', action: 'put', community: communityId });
  return answer({ ok: true, id: asked.value.card.communityId });
}

/**
 * GET /api/admin/communities with the till's cards over the register: the
 * strip and the house's dialogs list the communities the house opened from
 * the site too (those the register lacks), under the name the card gives.
 * The house alone (403 for any other session or none). A till that cannot be
 * read — none, an older one, one that fails — leaves the register's list
 * alone: the strip must not break for a card.
 */
export async function answerHouseCommunities(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null || !asker.house) return forbidden();
  const read = desk === null ? null : await cardsOf(desk, true, log);
  const communities = read !== null && read.ok ? mergeRegister(register, read.cards) : register;
  return answerCommunities(communities, asker);
}

/** A community served from a published card: what the on-demand page reads. */
export type BornRead =
  { readonly status: 200; readonly community: Community } | { readonly status: 404 | 502 | 503 };

/**
 * The community of a published card, for the page served on demand: a
 * community the register lacks (or one it has only prepared) that the house
 * published from the site. 404 when the till has no published card of that
 * id (or the id is not an id), 503 without a till (or an older one), 502 when
 * it fails — the page says so instead of «not found».
 */
export async function readBornCommunity(
  desk: AccountDesk | null,
  register: readonly Community[],
  id: string | undefined,
  log: Log = logEvent,
): Promise<BornRead> {
  const communityId = readCommunityId(id);
  if (communityId === undefined) return { status: 404 };
  if (desk === null) return { status: 503 };
  const read = await cardsOf(desk, false, log);
  if (!read.ok) return { status: read.response.status === 503 ? 503 : 502 };
  const filed = read.cards.find((entry) => entry.communityId === communityId);
  if (filed === undefined) return { status: 404 };
  const base = register.find((community) => community.id === communityId);
  return {
    status: 200,
    community: base === undefined ? communityFromCard(filed) : withCard(base, filed),
  };
}

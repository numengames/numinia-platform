/**
 * The face of a community, edited by whoever runs it (2026-12-04): its name
 * and its cities, the sentence on what it does, its kind, its summary, its
 * links and its logo.
 * Until now only the house wrote a community's card (lib/community-cards.ts);
 * from here the one who holds `manage-organization` in the community's own
 * team may write these fields too — from the community's Ajustes and from its
 * cover — and they show at once, without a new build (the cards' overlay).
 *
 * Who may is decided HERE and again in the till, never in the browser: the
 * session's wallet is read from our own signed cookie (`sessionAsker`), the
 * community's account is derived from the register (never sent), and the
 * till's `access` says what that wallet holds in it. The browser's own idea
 * of «may edit» only decides whether a button is drawn.
 *
 * Nothing is written over what cannot be read: when the till's cards or
 * closures fail, every door answers the failure. Whoever may edit works on
 * the current card, hidden or not; a closed community is edited by nobody.
 *
 * Routes (pages/api/community-face.ts, community-logo.ts):
 *   GET  /api/community-face?community=id  → `{ ok, may, face }`, the face only when `may`
 *   POST /api/community-face               → save a face
 *   POST /api/community-logo               → upload a logo (base64, ≤ 200 KB)
 *   GET  /api/community-logo?c=id&k=key    → the picture, public, immutable
 * A logo is never SVG: an image served from our own origin must not carry script.
 */

import { z } from 'zod';
import type { AccountDesk, Asker, DeskCommunityCard, DeskCommunityFaceInput } from './accounts';
import type { Community } from './communities';
import {
  cleanLinks,
  cleanPair,
  cleanPlaces,
  cleanText,
  logoUrl,
  withCard,
  COMMUNITY_CARD_PROBLEMS,
} from './community-cards';
import { liveClosureOf } from './community-closure';
import { readClosures } from './community-closure-door';
import { COMMUNITY_LIMITS } from './community-limits';
import { communityAccountId, readCommunityId } from './community-teams';
import { logEvent } from './telemetry';
import { answer, ask, forbidden, lowercase, notBound, type Log } from './worlds-homes';

export const DOES_MAX = COMMUNITY_LIMITS.does;
const KIND_MAX = COMMUNITY_LIMITS.kind;
const SUMMARY_MAX = COMMUNITY_LIMITS.summary;
/** A logo's weight, as the till holds it. */
export const LOGO_MAX_BYTES = 204_800;
const FACE_BODY_MAX = 32_768;
const LOGO_BODY_MAX = Math.ceil(LOGO_MAX_BYTES / 3) * 4 + 1_024;
const LOGO_KEY = /^[0-9a-f]{32}$/;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

/** The words the routes answer with, `problem` being what the screens show. */
export const FACE_PROBLEMS = {
  community: 'community must be a community id: lowercase letters, digits and single hyphens',
  name: COMMUNITY_CARD_PROBLEMS.name,
  places: COMMUNITY_CARD_PROBLEMS.places,
  does: `does must be { es, en }, each a sentence of 1 to ${DOES_MAX} characters or empty`,
  kind: `kind must be { es, en }, each 1 to ${KIND_MAX} characters`,
  summary: `summary must be { es, en }, each 1 to ${SUMMARY_MAX} characters`,
  links: COMMUNITY_CARD_PROBLEMS.links,
  logo: 'logo must be the key of a picture uploaded for this community, or null',
  upload: `a logo must be a PNG, JPEG or WebP picture of at most ${LOGO_MAX_BYTES / 1024} KB, sent as base64`,
  notYours: 'only whoever runs a community edits its face',
  unknown: 'no such community',
  closed: 'a closed community cannot be edited',
} as const;

type Rec = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A sentence for the card, `null` for blank, or undefined for anything that is not text up to `max`. */
function cleanSentence(value: unknown, max: number): string | null | undefined {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  return cleanText(value, max);
}

export interface FaceBody {
  readonly community: string;
  readonly name: string;
  readonly places: readonly string[];
  readonly does: { readonly es: string | null; readonly en: string | null };
  readonly kind: { readonly es: string; readonly en: string };
  readonly summary: { readonly es: string; readonly en: string };
  readonly links: readonly { readonly label: string; readonly href: string }[];
  readonly logo: string | null;
}

/** The body of a save, read in words: the face, or every problem. */
export function readFaceBody(
  json: unknown,
):
  | { readonly ok: true; readonly face: FaceBody }
  | { readonly ok: false; readonly problems: readonly string[] } {
  const raw = isRecord(json) ? json : {};
  const community = readCommunityId(raw['community']);
  const name = cleanText(raw['name'], COMMUNITY_LIMITS.name);
  const places = cleanPlaces(raw['places']);
  const spoken = isRecord(raw['does']) ? raw['does'] : undefined;
  const es = spoken === undefined ? undefined : cleanSentence(spoken['es'], DOES_MAX);
  const en = spoken === undefined ? undefined : cleanSentence(spoken['en'], DOES_MAX);
  const kind = cleanPair(raw['kind'], KIND_MAX, false);
  const summary = cleanPair(raw['summary'], SUMMARY_MAX, true);
  const links = cleanLinks(raw['links']);
  const logo =
    raw['logo'] === null
      ? null
      : typeof raw['logo'] === 'string' && LOGO_KEY.test(raw['logo'])
        ? raw['logo']
        : undefined;
  if (
    community === undefined ||
    name === undefined ||
    places === undefined ||
    es === undefined ||
    en === undefined ||
    kind === undefined ||
    summary === undefined ||
    links === undefined ||
    logo === undefined
  ) {
    return {
      ok: false,
      problems: [
        ...(community === undefined ? [FACE_PROBLEMS.community] : []),
        ...(name === undefined ? [FACE_PROBLEMS.name] : []),
        ...(places === undefined ? [FACE_PROBLEMS.places] : []),
        ...(es === undefined || en === undefined ? [FACE_PROBLEMS.does] : []),
        ...(kind === undefined ? [FACE_PROBLEMS.kind] : []),
        ...(summary === undefined ? [FACE_PROBLEMS.summary] : []),
        ...(links === undefined ? [FACE_PROBLEMS.links] : []),
        ...(logo === undefined ? [FACE_PROBLEMS.logo] : []),
      ],
    };
  }
  return {
    ok: true,
    face: { community, name, places, does: { es, en }, kind, summary, links, logo },
  };
}

/** The body of a logo upload — `{ community, contentType, data }` — or the problems. */
export function readLogoBody(json: unknown):
  | {
      readonly ok: true;
      readonly community: string;
      readonly contentType: string;
      readonly data: string;
    }
  | { readonly ok: false; readonly problems: readonly string[] } {
  const raw = isRecord(json) ? json : {};
  const community = readCommunityId(raw['community']);
  const contentType = raw['contentType'];
  const data = raw['data'];
  const known: readonly unknown[] = LOGO_TYPES;
  if (community === undefined || typeof data !== 'string' || !known.includes(contentType)) {
    return {
      ok: false,
      problems: [
        ...(community === undefined ? [FACE_PROBLEMS.community] : []),
        ...(typeof data === 'string' && known.includes(contentType) ? [] : [FACE_PROBLEMS.upload]),
      ],
    };
  }
  return { ok: true, community, contentType: contentType as string, data };
}

/** The JSON body of a request, at most `max` bytes, or the response that refuses it. */
export async function jsonBody(
  request: Request,
  max: number,
): Promise<{ ok: true; json: unknown } | { ok: false; response: Response }> {
  const type = (request.headers.get('content-type') ?? '').trim().toLowerCase();
  if (!/^application\/json\s*(;|$)/.test(type)) {
    return { ok: false, response: answer({ error: 'content-type must be application/json' }, 415) };
  }
  if (Number(request.headers.get('content-length') ?? '0') > max) {
    return { ok: false, response: answer({ error: 'body too large' }, 413) };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > max) {
    return { ok: false, response: answer({ error: 'body too large' }, 413) };
  }
  try {
    return { ok: true, json: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: answer({ error: 'body must be JSON' }, 400) };
  }
}

// ---- Who may ----------------------------------------------------------------

const access = z.union([
  z.object({ ok: z.literal(true), permissions: z.array(z.string()) }),
  z.object({ ok: z.literal(false), problems: z.array(z.string()) }),
]);

/** The accounts a community's people may hold `manage-organization` in: the one the till derives from its id, and the older one its file may name. */
export async function faceAccounts(community: Community): Promise<readonly string[]> {
  const derived = await communityAccountId(community.id);
  return community.team === undefined || community.team === derived
    ? [derived]
    : [derived, community.team];
}

/**
 * The account of the community in which the session holds
 * `manage-organization`, or null: the house needs none (it writes any card),
 * and anyone else must hold the act in the community's own team. The house
 * names the older team its file links, when it has one, so the till binds that
 * team to the community: the till only lets a team write the face it is bound to.
 */
export async function managedAccount(
  desk: AccountDesk,
  asker: Asker,
  community: Community,
  log: Log,
): Promise<{ readonly accountId: string } | null> {
  const accounts = await faceAccounts(community);
  if (asker.house) return { accountId: accounts[accounts.length - 1] as string };
  for (const accountId of accounts) {
    const asked = await ask(
      log,
      'access',
      () => desk.access(lowercase(asker), accountId, false),
      access,
    );
    if (asked.ok && asked.value.ok && asked.value.permissions.includes('manage-organization')) {
      return { accountId };
    }
  }
  return null;
}

// ---- The face as it stands --------------------------------------------------

/** What the editors read: the community as it shows now (register under the published card), in both languages. */
export interface FaceView {
  readonly communityId: string;
  readonly name: string;
  readonly places: readonly string[];
  readonly does: { readonly es: string; readonly en: string };
  readonly kind: { readonly es: string; readonly en: string };
  readonly summary: { readonly es: string; readonly en: string };
  readonly links: readonly { readonly label: string; readonly href: string }[];
  readonly logo: string | null;
  /** True when the logo is one this community uploaded (so «remove» goes back to the register's). */
  readonly uploaded: boolean;
  /** The key of that uploaded logo, which a saved face names to keep it; else null. */
  readonly logoKey: string | null;
}

/** The face of a community as it shows now, with the register's logo given as its own file. */
export function faceView(register: Community, cards: readonly DeskCommunityCard[]): FaceView {
  const card = cards.find((entry) => entry.communityId === register.id);
  const shown = card === undefined ? register : withCard(register, card);
  const spoken = (text: { readonly es: string; readonly en: string } | undefined) => ({
    es: text?.es ?? '',
    en: text?.en ?? '',
  });
  return {
    communityId: shown.id,
    name: shown.name,
    places: [...shown.places],
    does: spoken(shown.does),
    kind: spoken(shown.kind),
    summary: spoken(shown.summary),
    links: shown.links.map(({ label, href }) => ({ label, href })),
    logo: shown.logo ?? null,
    uploaded: typeof card?.logo === 'string',
    logoKey: typeof card?.logo === 'string' ? card.logo : null,
  };
}

const cardShape = z.object({
  communityId: z.string(),
  name: z.string(),
  kind: z.object({ es: z.string(), en: z.string() }),
  summary: z.object({ es: z.string(), en: z.string() }),
  places: z.array(z.string()),
  links: z.array(z.object({ label: z.string(), href: z.string() })),
  published: z.boolean(),
  does: z.object({ es: z.string().nullable(), en: z.string().nullable() }).optional(),
  logo: z.string().nullable().optional(),
  editedBy: z.string(),
  editedAt: z.string(),
});
const cardsShape = z.union([
  z.object({ ok: z.literal(true), cards: z.array(cardShape) }),
  z.object({ ok: z.literal(false), problems: z.array(z.string()) }),
]);

/** The community the face is about: the register's, else the one a published card opened; or undefined. */
function communityOf(
  register: readonly Community[],
  published: readonly DeskCommunityCard[],
  id: string,
): Community | undefined {
  const base = register.find((entry) => entry.id === id);
  if (base !== undefined) return base;
  const filed = published.find((entry) => entry.communityId === id);
  return filed === undefined ? undefined : withCard(emptyBase(filed), filed);
}

/** A community only a card knows, as the register would have it before the card: nothing but its id. */
function emptyBase(card: DeskCommunityCard): Community {
  return {
    id: card.communityId,
    name: card.name,
    kind: { ...card.kind },
    places: [],
    summary: { ...card.summary },
    links: [],
    state: 'opened',
    // Only the published read opens one, so only a published card reaches this.
    visibility: 'public',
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
  };
}

type CardsRead =
  | { readonly ok: true; readonly cards: readonly DeskCommunityCard[] }
  | { readonly ok: false; readonly response: Response };

const tillFailed = (): Response => answer({ error: 'till-failed' }, 502);

/** The till's cards, the published ones or `all`. A read that fails is never «no cards». */
async function readCards(desk: AccountDesk, all: boolean, log: Log): Promise<CardsRead> {
  if (typeof desk.communityCards !== 'function') return { ok: false, response: notBound() };
  const asked = await ask(log, 'communityCards', () => desk.communityCards(all), cardsShape);
  if (!asked.ok) return asked;
  if ('problems' in asked.value) return { ok: false, response: tillFailed() };
  return { ok: true, cards: asked.value.cards };
}

type Door =
  | { readonly ok: true; readonly community: Community; readonly accountId: string }
  | { readonly ok: false; readonly why: 'unknown' | 'not-yours' | 'closed' }
  | { readonly ok: false; readonly why: 'failed'; readonly response: Response };

/**
 * Whether this session may edit that community. Only the published cards are
 * read here, so a hidden community answers a stranger as before; the closures
 * are asked only for whoever would otherwise be let in.
 */
async function editDoor(
  desk: AccountDesk,
  asker: Asker,
  register: readonly Community[],
  id: string,
  log: Log,
): Promise<Door> {
  const shown = await readCards(desk, false, log);
  if (!shown.ok) return { ok: false, why: 'failed', response: shown.response };
  const community = communityOf(register, shown.cards, id);
  if (community === undefined) return { ok: false, why: 'unknown' };
  const managed = await managedAccount(desk, asker, community, log);
  if (managed === null) return { ok: false, why: 'not-yours' };
  const closures = await readClosures(desk, false, log);
  // A till older than closing (503) has closed nothing, as in community-resolve.ts.
  if (!closures.ok && closures.status !== 503) {
    return { ok: false, why: 'failed', response: tillFailed() };
  }
  if (closures.ok && liveClosureOf(closures.value, id) !== null) {
    return { ok: false, why: 'closed' };
  }
  return { ok: true, community, accountId: managed.accountId };
}

/**
 * GET /api/community-face?community=id: whether the session may write that
 * community's face — `{ ok: true, may }` — and, only when it may, the face of
 * its current card, hidden or not. Private (never cached). No session, a
 * stranger, a closed community, one that does not exist: `may: false`,
 * nothing else. No till: 503; one whose cards or closures fail: 502.
 */
export async function answerFace(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  community: string | null,
  log: Log = logEvent,
): Promise<Response> {
  const id = readCommunityId(community ?? undefined);
  if (asker === null || id === undefined) return answer({ ok: true, may: false });
  if (desk === null || typeof desk.editCommunityFace !== 'function') return notBound();
  const door = await editDoor(desk, asker, register, id, log);
  if (!door.ok) return door.why === 'failed' ? door.response : answer({ ok: true, may: false });
  // The hidden card too, now that this session may edit the community.
  const all = await readCards(desk, true, log);
  if (!all.ok) return all.response;
  return answer({ ok: true, may: true, face: faceView(door.community, all.cards) });
}

/** The till's refusal as the browser gets it: the first problem in words, which the screens show. */
function refused(problems: readonly string[], status = 400): Response {
  return answer(
    { ok: false, error: 'refused', problem: problems[0] ?? 'refused', problems },
    status,
  );
}

const refusal = z.object({ ok: z.literal(false), problems: z.array(z.string()) });
const SHAPES = {
  card: z.union([z.object({ ok: z.literal(true), card: cardShape }), refusal]),
  put: z.union([z.object({ ok: z.literal(true), key: z.string(), size: z.number() }), refusal]),
  logo: z.union([
    z.object({ ok: z.literal(true), contentType: z.enum(LOGO_TYPES), data: z.string() }),
    refusal,
  ]),
} as const;

/**
 * POST /api/community-face, JSON `{ community, name, places, does: { es, en },
 * kind, summary, links, logo }`: whoever runs the community writes its face. 403 for no
 * session, or one that holds nothing in the community, before the body is
 * read; 400 for a body out of shape; 404 for a community nobody knows; 409 for
 * a closed one; 503 without a till (or an older one); 502 when it fails, its
 * cards or closures included, and then nothing is written. The answer is the
 * face that was saved, also when the card is hidden.
 */
export async function answerPutFace(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return forbidden();
  const body = await jsonBody(request, FACE_BODY_MAX);
  if (!body.ok) return body.response;
  const read = readFaceBody(body.json);
  if (!read.ok) return refused(read.problems);
  if (desk === null || typeof desk.editCommunityFace !== 'function') return notBound();
  const { face } = read;
  const door = await editDoor(desk, asker, register, face.community, log);
  if (!door.ok) return shut(door);
  const all = await readCards(desk, true, log);
  if (!all.ok) return all.response;
  const current = all.cards.find((card) => card.communityId === face.community);
  const sent: DeskCommunityFaceInput = {
    communityId: face.community,
    name: face.name,
    places: [...face.places],
    does: face.does,
    kind: face.kind,
    summary: face.summary,
    links: face.links,
    logo: face.logo,
    // Only a first card reads it: the till keeps the publication an existing card has.
    base: { published: current?.published ?? door.community.visibility === 'public' },
  };
  const asked = await ask(
    log,
    'editCommunityFace',
    () => desk.editCommunityFace(lowercase(asker), asker.house, door.accountId, sent),
    SHAPES.card,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) {
    const { problems } = asked.value;
    // `owner`: the first card of a public community nobody runs is not written (D-133).
    return refused(problems, problems.some(isLack) ? 403 : problems.includes('owner') ? 409 : 400);
  }
  log({ level: 'info', kind: 'community-face', action: 'put', community: face.community });
  return answer({ ok: true, face: faceView(door.community, [asked.value.card]) });
}

/** What a write answers when the door stays shut. */
function shut(door: Extract<Door, { readonly ok: false }>): Response {
  if (door.why === 'failed') return door.response;
  if (door.why === 'unknown') return refused([FACE_PROBLEMS.unknown], 404);
  if (door.why === 'closed') return refused([FACE_PROBLEMS.closed], 409);
  return refused([FACE_PROBLEMS.notYours], 403);
}

/** A till's refusal that is about who asks, not about the body. */
const isLack = (problem: string): boolean => /not a member|needs|only the house/i.test(problem);

/**
 * POST /api/community-logo, JSON `{ community, contentType, data }`: whoever
 * runs the community uploads a picture — PNG, JPEG or WebP, base64, at most
 * 200 KB, judged by its own bytes in the till — and gets its `key` and `src`
 * back; it shows once a saved face names it. Same doors as the face.
 */
export async function answerPutLogo(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return forbidden();
  const body = await jsonBody(request, LOGO_BODY_MAX);
  if (!body.ok) return body.response;
  const read = readLogoBody(body.json);
  if (!read.ok) return refused(read.problems);
  if (desk === null || typeof desk.putCommunityLogo !== 'function') return notBound();
  const door = await editDoor(desk, asker, register, read.community, log);
  if (!door.ok) return shut(door);
  const asked = await ask(
    log,
    'putCommunityLogo',
    () =>
      desk.putCommunityLogo(
        lowercase(asker),
        asker.house,
        door.accountId,
        read.community,
        read.contentType,
        read.data,
      ),
    SHAPES.put,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) {
    return refused(asked.value.problems, asked.value.problems.some(isLack) ? 403 : 400);
  }
  log({ level: 'info', kind: 'community-face', action: 'logo', community: read.community });
  return answer({
    ok: true,
    key: asked.value.key,
    size: asked.value.size,
    src: logoUrl(read.community, asked.value.key),
  });
}

/** The bytes of a base64 string. */
function bytesOf(data: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
}

/**
 * GET /api/community-logo?c=id&k=key, public: one picture of a community. Its
 * type is fixed by the till's own record, never sniffed (`nosniff`), the
 * page it would open in is sandboxed and empty, and the key being the
 * picture's own hash, it never changes: cached for a year.
 */
export async function answerLogo(
  desk: AccountDesk | null,
  community: string | null,
  key: string | null,
  log: Log = logEvent,
): Promise<Response> {
  const id = readCommunityId(community ?? undefined);
  if (id === undefined || key === null || !LOGO_KEY.test(key)) {
    return answer({ error: 'not-found' }, 404);
  }
  if (desk === null || typeof desk.communityLogo !== 'function') return notBound();
  const asked = await ask(log, 'communityLogo', () => desk.communityLogo(id, key), SHAPES.logo);
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return answer({ error: 'not-found' }, 404);
  return new Response(bytesOf(asked.value.data), {
    headers: {
      'content-type': asked.value.contentType,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cross-origin-resource-policy': 'same-origin',
    },
  });
}

/**
 * A community's card, kept in the till (house community cards, 2026-12-01):
 * the pure part. The card the house sends is read as untrusted; a malformed
 * field is a problem in words, never a throw. Pure — no database.
 */

/** A community id as the register writes it: migration 0028's own shape. */
const COMMUNITY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COMMUNITY_ID_MAX = 63;

/*
 * What the layout of the cover and of the cards holds (2026-12-04), measured
 * on the site; the store's `COMMUNITY_LIMITS` (apps/store src/lib/community-limits.ts)
 * and every input's `maxLength` carry the same numbers. The longest value in
 * the register today: name 36, kind 37, does 108, summary 318, link label 29.
 * The columns' CHECKs (migrations 0028, 0030) stay wider: a number here
 * changes with no migration.
 */
export const COMMUNITY_NAME_MAX = 45;
export const COMMUNITY_KIND_MAX = 40;
export const COMMUNITY_SUMMARY_MAX = 600;
export const COMMUNITY_PLACES_MAX = 8;
export const COMMUNITY_LINKS_MAX = 8;
export const COMMUNITY_LINK_LABEL_MAX = 30;
export const COMMUNITY_LINK_HREF_MAX = 300;
/** The one sentence on what a community does (migration 0030). */
export const COMMUNITY_DOES_MAX = 110;
/** A logo's weight: 200 KB of picture. */
export const COMMUNITY_LOGO_MAX_BYTES = 204_800;
/** What a logo may be: never SVG, which is a document and may carry script. */
export const COMMUNITY_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type CommunityLogoType = (typeof COMMUNITY_LOGO_TYPES)[number];

/** The places a community can be in, as the register's strip knows them. */
export const COMMUNITY_PLACES = [
  'madrid',
  'valencia',
  'alicante',
  'buenos-aires',
  'honduras',
  'mesa',
  'online',
  'tba',
  'home',
] as const;

export const COMMUNITY_CARD_PROBLEMS = {
  notHouse: 'only the house edits a community card',
  community: 'communityId must be a community id: lowercase letters, digits and single hyphens',
  name: `name must be 1 to ${COMMUNITY_NAME_MAX} characters, with no leading or trailing blank`,
  kind: `kind must be { es, en }, each 1 to ${COMMUNITY_KIND_MAX} characters, with no leading or trailing blank`,
  summary: `summary must be { es, en }, each 1 to ${COMMUNITY_SUMMARY_MAX} characters, with no leading or trailing blank`,
  places: `places must be 1 to ${COMMUNITY_PLACES_MAX} different places: ${COMMUNITY_PLACES.join(', ')}`,
  links: `links must be 0 to ${COMMUNITY_LINKS_MAX} { label, href }: a label of 1 to ${COMMUNITY_LINK_LABEL_MAX} characters and an https:// address of up to ${COMMUNITY_LINK_HREF_MAX}`,
  published: 'published must be true or false',
  wallet: 'wallet must be a lowercase 0x wallet',
  account: 'account must be a community account id',
  does: `does must be { es, en }, each a sentence of 1 to ${COMMUNITY_DOES_MAX} characters or null`,
  logoKey: 'logo must be the key of a picture uploaded for this community, or null',
  base: 'base must be { published }, as the register has it',
  upload: `a logo must be a PNG, JPEG or WebP picture of at most ${COMMUNITY_LOGO_MAX_BYTES / 1024} KB, sent as base64`,
  noLogo: 'this community has no such logo',
  notYours: 'not a member: that account is not the organization of this community',
} as const;

/** One of the two locales' words. */
export interface Localized {
  readonly es: string;
  readonly en: string;
}

export interface CommunityLink {
  readonly label: string;
  readonly href: string;
}

/** What the house sends: a card as it is to be kept, before the wallet and the instant. */
export interface CommunityCardInput {
  readonly communityId: string;
  readonly name: string;
  readonly kind: Localized;
  readonly summary: Localized;
  readonly places: readonly string[];
  readonly links: readonly CommunityLink[];
  readonly published: boolean;
}

/** What a community does, in each of the card's two languages; `null` where nobody wrote it. */
export interface MaybeLocalized {
  readonly es: string | null;
  readonly en: string | null;
}

/** A card as the till keeps it: the input, and who wrote it last, and when. */
export interface CommunityCard {
  readonly communityId: string;
  readonly name: string;
  readonly kind: Localized;
  readonly summary: Localized;
  readonly places: string[];
  readonly links: CommunityLink[];
  readonly published: boolean;
  /** The sentence on what it does (migration 0030). */
  readonly does: MaybeLocalized;
  /** The key of its uploaded logo, or null: the register's own logo stands. */
  readonly logo: string | null;
  readonly editedBy: string;
  readonly editedAt: string;
  /** The day it joined, YYYY-MM-DD: the first save's day, never moved by a later one (D-142). */
  readonly joined: string;
}

/**
 * The UTC day of an instant, as the day a community joined: a 29 February
 * joins on 1 March, since its anniversary needs a day every year has (the
 * store's `joinedToday` keeps the same rule for the register).
 */
export function joinedDay(instant: string): string {
  const day = instant.slice(0, 10);
  return day.endsWith('-02-29') ? `${day.slice(0, 4)}-03-01` : day;
}

// eslint-disable-next-line no-control-regex -- deliberately matches control characters to reject them
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex -- the same, but a summary may hold line breaks
const CONTROL_CHAR_NOT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/;

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Text of 1 to `max` characters once trimmed; `lines` lets it hold line breaks. */
function readText(value: unknown, max: number, lines: boolean): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > max) return undefined;
  return (lines ? CONTROL_CHAR_NOT_NEWLINE : CONTROL_CHAR).test(trimmed) ? undefined : trimmed;
}

function readLocalized(value: unknown, max: number, lines: boolean): Localized | undefined {
  if (!isRecord(value)) return undefined;
  const es = readText(value['es'], max, lines);
  const en = readText(value['en'], max, lines);
  return es === undefined || en === undefined ? undefined : { es, en };
}

/** A community id as the register writes it, or undefined. */
export function readCardCommunityId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= COMMUNITY_ID_MAX && COMMUNITY_ID.test(value)
    ? value
    : undefined;
}

/** A community's name, trimmed, 1 to 45 characters with no control character; or undefined. */
export function readCardName(value: unknown): string | undefined {
  return readText(value, COMMUNITY_NAME_MAX, false);
}

/** `{ es, en }` of what the community is, each 1 to 40 characters, trimmed; or undefined. */
export function readCardKind(value: unknown): Localized | undefined {
  return readLocalized(value, COMMUNITY_KIND_MAX, false);
}

/** `{ es, en }` of the community's summary, each 1 to 600 characters, trimmed; or undefined. */
export function readCardSummary(value: unknown): Localized | undefined {
  return readLocalized(value, COMMUNITY_SUMMARY_MAX, true);
}

/** 1 to 8 different places, each one the strip knows, in the order sent; or undefined. */
export function readCardPlaces(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > COMMUNITY_PLACES_MAX) {
    return undefined;
  }
  const known: readonly unknown[] = COMMUNITY_PLACES;
  const places: unknown[] = value;
  if (!places.every((place) => known.includes(place))) return undefined;
  return new Set(places).size === places.length ? places.map(String) : undefined;
}

/** `https://`, then a host with no user, port-less or not, then anything but blanks and backslashes. */
const HREF = /^https:\/\/[^\s/?#@\\]+(?:[/?#]\S*)?$/;

/** An https:// address with a host, no user, and no blank or backslash; or undefined. */
function readHref(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > COMMUNITY_LINK_HREF_MAX) return undefined;
  if (!HREF.test(value) || value.includes('\\') || CONTROL_CHAR.test(value)) return undefined;
  try {
    return new URL(value).hostname === '' ? undefined : value;
  } catch {
    return undefined;
  }
}

/** 0 to 8 links, each a label and an https:// address; any other key is dropped. */
export function readCardLinks(value: unknown): CommunityLink[] | undefined {
  if (!Array.isArray(value) || value.length > COMMUNITY_LINKS_MAX) return undefined;
  const links: CommunityLink[] = [];
  for (const item of value as readonly unknown[]) {
    if (!isRecord(item)) return undefined;
    const label = readText(item['label'], COMMUNITY_LINK_LABEL_MAX, false);
    const href = readHref(item['href']);
    if (label === undefined || href === undefined) return undefined;
    links.push({ label, href });
  }
  return links;
}

/** What `readCommunityCard` makes of a card: it is read, or it is problems in words. */
export type CardRead =
  | { readonly ok: true; readonly card: CommunityCardInput }
  | { readonly ok: false; readonly problems: string[] };

/** A card as the house sends it; each field that is not what it should be is named. */
export function readCommunityCard(value: unknown): CardRead {
  const sent = isRecord(value) ? value : {};
  const communityId = readCardCommunityId(sent['communityId']);
  const name = readCardName(sent['name']);
  const kind = readCardKind(sent['kind']);
  const summary = readCardSummary(sent['summary']);
  const places = readCardPlaces(sent['places']);
  const links = readCardLinks(sent['links']);
  const published = typeof sent['published'] === 'boolean' ? sent['published'] : undefined;
  if (
    communityId === undefined ||
    name === undefined ||
    kind === undefined ||
    summary === undefined ||
    places === undefined ||
    links === undefined ||
    published === undefined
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
        ...(published === undefined ? [COMMUNITY_CARD_PROBLEMS.published] : []),
      ],
    };
  }
  return { ok: true, card: { communityId, name, kind, summary, places, links, published } };
}

// ---- The face of a community (migration 0030) --------------------------------

/** A logo's key: the first 32 hex digits of the SHA-256 of its bytes. */
const LOGO_KEY = /^[0-9a-f]{32}$/;

/** A logo's key as the till makes it, or undefined. */
export function readLogoKey(value: unknown): string | undefined {
  return typeof value === 'string' && LOGO_KEY.test(value) ? value : undefined;
}

/** A sentence of 1 to 110 characters once trimmed, or null for blank or null; undefined for anything else. */
function readDoesPart(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  return value.trim() === '' ? null : readText(value, COMMUNITY_DOES_MAX, false);
}

/** `{ es, en }` of what the community does, each a sentence or null; or undefined. */
export function readCardDoes(value: unknown): MaybeLocalized | undefined {
  if (!isRecord(value)) return undefined;
  const es = readDoesPart(value['es']);
  const en = readDoesPart(value['en']);
  return es === undefined || en === undefined ? undefined : { es, en };
}

/** What the register already says of the community: the part of a new card its face does not write. */
export interface CommunityCardBase {
  readonly published: boolean;
}

/** The face as whoever runs the community sends it: what it may write, and the base a first save starts from. */
export interface CommunityFaceInput {
  readonly communityId: string;
  /** The community's name and its cities (2026-12-04): written by whoever runs it, with the face. */
  readonly name: string;
  readonly places: string[];
  readonly does: MaybeLocalized;
  readonly kind: Localized;
  readonly summary: Localized;
  readonly links: CommunityLink[];
  readonly logo: string | null;
  /** Used only when the community has no card yet; a card that exists keeps its own. */
  readonly base: CommunityCardBase;
}

export type FaceRead =
  | { readonly ok: true; readonly face: CommunityFaceInput }
  | { readonly ok: false; readonly problems: string[] };

function readBase(value: unknown): CommunityCardBase | undefined {
  if (!isRecord(value)) return undefined;
  const published = value['published'];
  return typeof published === 'boolean' ? { published } : undefined;
}

/** A face as the store sends it; each field that is not what it should be is named. */
export function readCommunityFace(value: unknown): FaceRead {
  const sent = isRecord(value) ? value : {};
  const communityId = readCardCommunityId(sent['communityId']);
  const name = readCardName(sent['name']);
  const places = readCardPlaces(sent['places']);
  const does = readCardDoes(sent['does']);
  const kind = readCardKind(sent['kind']);
  const summary = readCardSummary(sent['summary']);
  const links = readCardLinks(sent['links']);
  const logo = sent['logo'] === null ? null : readLogoKey(sent['logo']);
  const base = readBase(sent['base']);
  if (
    communityId === undefined ||
    name === undefined ||
    places === undefined ||
    does === undefined ||
    kind === undefined ||
    summary === undefined ||
    links === undefined ||
    logo === undefined ||
    base === undefined
  ) {
    return {
      ok: false,
      problems: [
        ...(communityId === undefined ? [COMMUNITY_CARD_PROBLEMS.community] : []),
        ...(name === undefined ? [COMMUNITY_CARD_PROBLEMS.name] : []),
        ...(places === undefined ? [COMMUNITY_CARD_PROBLEMS.places] : []),
        ...(does === undefined ? [COMMUNITY_CARD_PROBLEMS.does] : []),
        ...(kind === undefined ? [COMMUNITY_CARD_PROBLEMS.kind] : []),
        ...(summary === undefined ? [COMMUNITY_CARD_PROBLEMS.summary] : []),
        ...(links === undefined ? [COMMUNITY_CARD_PROBLEMS.links] : []),
        ...(logo === undefined ? [COMMUNITY_CARD_PROBLEMS.logoKey] : []),
        ...(base === undefined ? [COMMUNITY_CARD_PROBLEMS.base] : []),
      ],
    };
  }
  return { ok: true, face: { communityId, name, places, does, kind, summary, links, logo, base } };
}

/** A logo as the till keeps it: its type, its weight, its base64 and its key. */
export interface CommunityLogoUpload {
  readonly contentType: CommunityLogoType;
  readonly size: number;
  readonly data: string;
  readonly key: string;
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** The picture's own signature says what it is; the type the browser claims is never taken on trust. */
function typeOfBytes(bytes: Uint8Array): CommunityLogoType | undefined {
  const at = (offset: number, ...values: number[]): boolean =>
    values.every((value, index) => bytes[offset + index] === value);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  // RIFF, a size, then WEBP.
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return undefined;
}

/** The first 32 hex digits of the SHA-256 of the bytes. */
async function keyOf(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest).slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * A logo sent as a type and base64: 1 byte to 200 KB, PNG, JPEG or WebP by its
 * own signature and agreeing with the type sent — or undefined. Never SVG.
 */
export async function readLogoUpload(
  sentType: unknown,
  sentData: unknown,
): Promise<CommunityLogoUpload | undefined> {
  const known: readonly unknown[] = COMMUNITY_LOGO_TYPES;
  if (!known.includes(sentType) || typeof sentData !== 'string') return undefined;
  if (
    sentData.length < 4 ||
    sentData.length > Math.ceil(COMMUNITY_LOGO_MAX_BYTES / 3) * 4 ||
    !BASE64.test(sentData)
  ) {
    return undefined;
  }
  const bytes = Uint8Array.from(atob(sentData), (char) => char.charCodeAt(0));
  if (bytes.length > COMMUNITY_LOGO_MAX_BYTES) return undefined;
  const contentType = typeOfBytes(bytes);
  if (contentType === undefined || contentType !== sentType) return undefined;
  return { contentType, size: bytes.length, data: sentData, key: await keyOf(bytes) };
}

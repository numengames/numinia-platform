/**
 * A community's card, kept in the till (house community cards, 2026-12-01):
 * the pure part. The card the house sends is read as untrusted; a malformed
 * field is a problem in words, never a throw. Pure — no database.
 */

/** A community id as the register writes it: migration 0028's own shape. */
const COMMUNITY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COMMUNITY_ID_MAX = 63;

export const COMMUNITY_NAME_MAX = 80;
export const COMMUNITY_KIND_MAX = 120;
export const COMMUNITY_SUMMARY_MAX = 1200;
export const COMMUNITY_PLACES_MAX = 8;
export const COMMUNITY_LINKS_MAX = 8;
export const COMMUNITY_LINK_LABEL_MAX = 80;
export const COMMUNITY_LINK_HREF_MAX = 300;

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

/** A card as the till keeps it: the input, and who wrote it last, and when. */
export interface CommunityCard {
  readonly communityId: string;
  readonly name: string;
  readonly kind: Localized;
  readonly summary: Localized;
  readonly places: string[];
  readonly links: CommunityLink[];
  readonly published: boolean;
  readonly editedBy: string;
  readonly editedAt: string;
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

/** A community's name, trimmed, 1 to 80 characters with no control character; or undefined. */
export function readCardName(value: unknown): string | undefined {
  return readText(value, COMMUNITY_NAME_MAX, false);
}

/** `{ es, en }` of what the community is, each 1 to 120 characters, trimmed; or undefined. */
export function readCardKind(value: unknown): Localized | undefined {
  return readLocalized(value, COMMUNITY_KIND_MAX, false);
}

/** `{ es, en }` of the community's summary, each 1 to 1200 characters, trimmed; or undefined. */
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

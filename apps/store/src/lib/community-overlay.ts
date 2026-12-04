/**
 * House community cards (2026-12-01), the pages' side: the cards the house
 * keeps in the till reach a page that was built without them. The page asks
 * GET /api/community-cards on load and rewrites what it drew — name, kind,
 * summary, places, links — where the markup says so (`data-card`); since the
 * communities edit their own face (2026-12-04) also the sentence on what it
 * does (`does`) and the logo they uploaded (`logo`). This file
 * is the pure part: reading the answer (untrusted: an odd card is skipped,
 * never thrown), and which text of a card replaces which text of the page.
 * The DOM part is components/communities/overlay-client.ts.
 *
 * A card carries Spanish and English only. A page in another language that
 * already shows its own text (the register's `ja`, `ko`, `pt-br`) keeps it,
 * as the merge on the server does (lib/community-cards.ts withCard); one that
 * shows the English fallback gets the card's English.
 */

import { PLACE_IDS, placeShort, placesLine, type Localized, type PlaceId } from './communities';

/** A published card as the page reads it. */
export interface OverlayCard {
  readonly id: string;
  readonly name: string;
  readonly kind: { readonly es: string; readonly en: string };
  readonly summary: { readonly es: string; readonly en: string };
  readonly places: readonly PlaceId[];
  readonly links: readonly { readonly label: string; readonly href: string }[];
  /** The sentence on what it does, per language; a language the card leaves null keeps the page's. */
  readonly does: { readonly es: string | null; readonly en: string | null } | null;
  /** Where the logo the community uploaded is served from, or null: then the page keeps its own. */
  readonly logo: string | null;
}

/** Where a community's uploaded logo is served from: its id and the key of the picture. */
export function logoUrl(communityId: string, key: string): string {
  return `/api/community-logo?c=${communityId}&k=${key}`;
}

const LOGO_KEY = /^[0-9a-f]{32}$/;

type Rec = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

function pair(value: unknown): { readonly es: string; readonly en: string } | undefined {
  const es = isRecord(value) ? text(value['es']) : undefined;
  const en = isRecord(value) ? text(value['en']) : undefined;
  return es === undefined || en === undefined ? undefined : { es, en };
}

const HTTPS = /^https:\/\/\S+$/;

function readCard(value: unknown): OverlayCard | undefined {
  if (!isRecord(value)) return undefined;
  const id = text(value['communityId']);
  const name = text(value['name']);
  const kind = pair(value['kind']);
  const summary = pair(value['summary']);
  const known: readonly unknown[] = PLACE_IDS;
  const places = Array.isArray(value['places'])
    ? (value['places'] as readonly unknown[]).filter((place): place is PlaceId =>
        known.includes(place),
      )
    : [];
  if (id === undefined || name === undefined || kind === undefined || summary === undefined) {
    return undefined;
  }
  if (places.length === 0) return undefined;
  const links = (
    Array.isArray(value['links']) ? (value['links'] as readonly unknown[]) : []
  ).flatMap((link) => {
    const label = isRecord(link) ? text(link['label']) : undefined;
    const href = isRecord(link) ? text(link['href']) : undefined;
    return label !== undefined && href !== undefined && HTTPS.test(href) ? [{ label, href }] : [];
  });
  const spoken = isRecord(value['does']) ? value['does'] : undefined;
  const does =
    spoken === undefined
      ? null
      : { es: text(spoken['es']) ?? null, en: text(spoken['en']) ?? null };
  const key =
    typeof value['logo'] === 'string' && LOGO_KEY.test(value['logo']) ? value['logo'] : null;
  return {
    id,
    name,
    kind,
    summary,
    places,
    links,
    does: does === null || (does.es === null && does.en === null) ? null : does,
    logo: key === null ? null : logoUrl(id, key),
  };
}

/** The cards of GET /api/community-cards: every one that is well formed, none when the answer is not that. */
export function readOverlayCards(json: unknown): readonly OverlayCard[] {
  if (!isRecord(json) || json['ok'] !== true || !Array.isArray(json['cards'])) return [];
  return (json['cards'] as readonly unknown[]).flatMap((value) => {
    const card = readCard(value);
    return card === undefined ? [] : [card];
  });
}

/** Which text of a card a page's text stands for: `own` is the register's text in the page's language, which stays. */
export type CardLang = 'es' | 'en' | 'own';

/** What the page shows for this text: the card's Spanish, its English, or the register's own (ja, ko, pt-br). */
export function cardLang(shown: Localized, locale: string): CardLang {
  if (locale === 'es' || locale === 'en') return locale;
  const own = shown[locale as 'ja' | 'ko' | 'pt-br'];
  return own === undefined ? 'en' : 'own';
}

/** The card's text for a page's language marks, or undefined when the page keeps its own. */
export function cardText(
  card: { readonly es: string; readonly en: string },
  lang: string | undefined,
): string | undefined {
  return lang === 'es' || lang === 'en' ? card[lang] : undefined;
}

/**
 * The sentence for the page's `does` line: the card's in the page's language;
 * when the card leaves that language blank and the page shows none (`shown`),
 * the card's other language; else undefined and the page keeps its own.
 */
export function cardDoes(
  does: OverlayCard['does'],
  lang: string | undefined,
  shown: string,
): string | undefined {
  if (does === null || (lang !== 'es' && lang !== 'en')) return undefined;
  const other = lang === 'es' ? 'en' : 'es';
  return does[lang] ?? (shown.trim() === '' ? (does[other] ?? undefined) : undefined);
}

/** The places of a card as a line of text, in the page's language. */
export function cardPlacesLine(card: OverlayCard, locale: string): string {
  return placesLine(card.places, locale);
}

/** One place's short name, for the filters of the index. */
export function cardPlaceShort(place: PlaceId, locale: string): string {
  return placeShort(place, locale);
}

/** What the index's search box matches against for a card's own words, lowercased. */
export function cardSearchText(card: OverlayCard, locale: string): string {
  const lang = locale === 'es' ? 'es' : 'en';
  return [card.name, card.kind[lang], card.summary[lang], placesLine(card.places, locale)]
    .join(' ')
    .toLowerCase();
}

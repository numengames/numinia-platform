/**
 * What the two editors of a community's face share (2026-12-04): the cover's
 * «Editar» (components/communities/face-edit-client.ts) and Ajustes ›
 * General (components/panel/PanelCara.tsx). The list of fields — their order,
 * their limits, which are required — is ONE list, so the editors cannot
 * drift apart; so is the draft they hold, what a save sends of it, whether
 * it differs from what was loaded, and what is wrong with it before it goes.
 *
 * Pure: no DOM, no fetch. A text is written in Spanish and in English; the
 * other three languages read the English, so both are edited, always.
 */

import type { CommunityFaceWords } from '../i18n/community-face';
import type { FaceView } from './community-face';
import type { FaceSave } from './community-face-client';
import { COMMUNITY_LIMITS } from './community-limits';

export type Lang = 'es' | 'en';
export const FACE_LANGS: readonly Lang[] = ['es', 'en'];

/** A text in the two languages the editors write. */
export interface Pair {
  readonly es: string;
  readonly en: string;
}

export interface FaceLink {
  readonly label: string;
  readonly href: string;
}

export type FaceFieldId = 'name' | 'places' | 'does' | 'kind' | 'summary' | 'links' | 'logo';

/** How a field is drawn: one line, the cities, a text in two languages, the links, the logo. */
export type FaceShape = 'one' | 'cities' | 'pair' | 'links' | 'logo';

export interface FaceFieldSpec {
  readonly id: FaceFieldId;
  readonly shape: FaceShape;
  /** Characters (or cities, or links) at most; 0 when the field has no count. */
  readonly max: number;
  /** Lines the box shows; 1 is a one-line input. */
  readonly rows: number;
  readonly required: boolean;
}

/**
 * The fields, in the order both editors draw them. «Qué hace» is one sentence:
 * a few lines to see it whole, never a line break.
 */
export const FACE_FIELDS: readonly FaceFieldSpec[] = [
  { id: 'name', shape: 'one', max: COMMUNITY_LIMITS.name, rows: 1, required: true },
  { id: 'places', shape: 'cities', max: COMMUNITY_LIMITS.places, rows: 0, required: true },
  { id: 'does', shape: 'pair', max: COMMUNITY_LIMITS.does, rows: 3, required: false },
  { id: 'kind', shape: 'pair', max: COMMUNITY_LIMITS.kind, rows: 1, required: true },
  { id: 'summary', shape: 'pair', max: COMMUNITY_LIMITS.summary, rows: 4, required: true },
  { id: 'links', shape: 'links', max: COMMUNITY_LIMITS.links, rows: 0, required: false },
  { id: 'logo', shape: 'logo', max: 0, rows: 0, required: false },
];

/** What an editor holds while it is open: the face as typed, not yet saved. */
export interface FaceDraft {
  readonly name: string;
  readonly places: readonly string[];
  readonly does: Pair;
  readonly kind: Pair;
  readonly summary: Pair;
  readonly links: readonly FaceLink[];
  /** The key of the uploaded logo the cover will wear, or null. */
  readonly logoKey: string | null;
}

/** The draft of a face as it stands. */
export function draftOf(face: FaceView): FaceDraft {
  return {
    name: face.name,
    places: face.places,
    does: face.does,
    kind: face.kind,
    summary: face.summary,
    links: face.links,
    logoKey: face.logoKey,
  };
}

/** A new row in the links' list asks for an address; a row left at that is empty. */
export const LINK_START = 'https://';

/** The links as a save sends them: trimmed, and a half-empty row (or one left at the start) goes. */
export function cleanedLinks(links: readonly FaceLink[]): FaceLink[] {
  return links
    .map(({ label, href }) => ({
      label: label.trim(),
      href: href.trim() === LINK_START ? '' : href.trim(),
    }))
    .filter(({ label, href }) => label !== '' || href !== '');
}

const pairOf = (pair: Pair): Pair => ({ es: pair.es.trim(), en: pair.en.trim() });

/** What a save sends of a draft: texts trimmed, an empty sentence as null, links cleaned. */
export function saveOf(face: FaceView, draft: FaceDraft): FaceSave {
  const does = pairOf(draft.does);
  return {
    community: face.communityId,
    name: draft.name.trim(),
    places: draft.places,
    does: { es: does.es || null, en: does.en || null },
    kind: pairOf(draft.kind),
    summary: pairOf(draft.summary),
    links: cleanedLinks(draft.links),
    logo: draft.logoKey,
  };
}

/** Whether the draft would save anything different from what was loaded. */
export function changed(face: FaceView, draft: FaceDraft): boolean {
  return JSON.stringify(saveOf(face, draft)) !== JSON.stringify(saveOf(face, draftOf(face)));
}

/** A sentence has no line breaks: a pasted one folds to spaces. */
export function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ');
}

/** What is wrong, by the control it belongs to: `name`, `places`, `kind-es`, `link-0`… */
export type Problem = 'empty' | 'places' | 'link';
export type FaceProblems = Readonly<Record<string, Problem>>;

/** The words that say a problem, in the page's language. */
export function problemWords(
  words: Pick<CommunityFaceWords, 'problemEmpty' | 'problemPlaces' | 'problemLink'>,
  problem: Problem,
): string {
  return problem === 'empty'
    ? words.problemEmpty
    : problem === 'places'
      ? words.problemPlaces
      : words.problemLink;
}

const HTTPS = /^https:\/\/[^\s]+$/;

/** A link row that is half done: a name with no address, an address with no name, or one that is not https. */
function linkProblem({ label, href }: FaceLink): boolean {
  return label === '' || !HTTPS.test(href) || href.length > COMMUNITY_LIMITS.linkHref;
}

/**
 * What stops a save, next to the field it is about: a required text left
 * empty, no city, a link with no name or with an address that is not https.
 * Nothing stops a draft that is merely unchanged.
 */
export function problemsOf(draft: FaceDraft): FaceProblems {
  const found: Record<string, Problem> = {};
  if (draft.name.trim() === '') found['name'] = 'empty';
  if (draft.places.length < 1) found['places'] = 'places';
  for (const lang of FACE_LANGS) {
    if (draft.kind[lang].trim() === '') found[`kind-${lang}`] = 'empty';
    if (draft.summary[lang].trim() === '') found[`summary-${lang}`] = 'empty';
  }
  draft.links.forEach((link, at) => {
    const row = cleanedLinks([link])[0];
    if (row !== undefined && linkProblem(row)) found[`link-${at}`] = 'link';
  });
  return found;
}

/** The logo the editor shows: the one just picked, else what the cover has (an uploaded one that was taken away shows none). */
export function shownLogo(
  face: FaceView,
  logoKey: string | null,
  pickedSrc: string | null,
): string | null {
  if (logoKey !== null) return pickedSrc ?? (logoKey === face.logoKey ? face.logo : null);
  return face.uploaded ? null : face.logo;
}

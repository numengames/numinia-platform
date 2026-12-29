/**
 * The face of a community, the browser's side (2026-12-04): asking whether
 * the session may edit it (and what it holds now), saving it, and uploading
 * its logo — for Ajustes and for the cover alike. Pure but for the `fetch`
 * it is handed (a test hands a double); no zod, so an island or a page
 * script may import it. What it reads is untrusted: the server decides who
 * may, this only decides whether a control is drawn.
 */

import type { FaceView } from './community-face';
import { COMMUNITY_LIMITS } from './community-limits';

export type { FaceView };

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** What a logo may weigh, and be: the till's rule, checked here first so a heavy file never leaves. */
export const LOGO_BYTES_MAX = 204_800;
export const LOGO_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];
export const DOES_MAX = COMMUNITY_LIMITS.does;

const FACE_URL = '/api/community-face';
const LOGO_URL = '/api/community-logo';
const CARDS_URL = '/api/community-cards';

type Rec = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): value is string => typeof value === 'string';

function pairOf(value: unknown): { es: string; en: string } | undefined {
  return isRecord(value) && words(value['es']) && words(value['en'])
    ? { es: value['es'], en: value['en'] }
    : undefined;
}

/** A face as the server says it, or undefined when it is not one. */
export function readFace(value: unknown): FaceView | undefined {
  if (!isRecord(value)) return undefined;
  const does = pairOf(value['does']);
  const kind = pairOf(value['kind']);
  const summary = pairOf(value['summary']);
  const links = Array.isArray(value['links'])
    ? (value['links'] as readonly unknown[]).flatMap((link) =>
        isRecord(link) && words(link['label']) && words(link['href'])
          ? [{ label: link['label'], href: link['href'] }]
          : [],
      )
    : undefined;
  const places = Array.isArray(value['places'])
    ? (value['places'] as readonly unknown[]).filter(words)
    : undefined;
  const logo = value['logo'];
  const logoKey = value['logoKey'];
  if (
    !words(value['communityId']) ||
    !words(value['name']) ||
    places === undefined ||
    does === undefined ||
    kind === undefined ||
    summary === undefined ||
    links === undefined ||
    (logo !== null && !words(logo)) ||
    (logoKey !== null && !words(logoKey)) ||
    typeof value['uploaded'] !== 'boolean'
  ) {
    return undefined;
  }
  return {
    communityId: value['communityId'],
    name: value['name'],
    places,
    does,
    kind,
    summary,
    links,
    logo,
    uploaded: value['uploaded'],
    logoKey,
  };
}

/**
 * The face of a community when the session may edit it, else null (no
 * session, not its owner, no till, an answer out of shape). Never throws.
 */
export async function loadFace(fetcher: Fetcher, community: string): Promise<FaceView | null> {
  try {
    const response = await fetcher(`${FACE_URL}?community=${encodeURIComponent(community)}`, {
      headers: { accept: 'application/json' },
    });
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok || !isRecord(json) || json['may'] !== true) return null;
    return readFace(json['face']) ?? null;
  } catch {
    return null;
  }
}

/** What a save asks: the face's parts, the logo as the key of an uploaded picture or null. */
export interface FaceSave {
  readonly community: string;
  readonly name: string;
  readonly places: readonly string[];
  readonly does: { readonly es: string | null; readonly en: string | null };
  readonly kind: { readonly es: string; readonly en: string };
  readonly summary: { readonly es: string; readonly en: string };
  readonly links: readonly { readonly label: string; readonly href: string }[];
  readonly logo: string | null;
}

/** The save of a face as it stands, with `change` over it: what the cover edits keeps the rest. */
export function faceSave(
  face: FaceView,
  change: Partial<Omit<FaceSave, 'community'>> = {},
): FaceSave {
  return {
    community: face.communityId,
    name: face.name,
    places: face.places,
    does: { es: face.does.es || null, en: face.does.en || null },
    kind: face.kind,
    summary: face.summary,
    links: face.links,
    logo: face.logoKey,
    ...change,
  };
}

export type Saved =
  { readonly ok: true; readonly face: FaceView } | { readonly ok: false; readonly problem: string };

/** The server's own words for a refusal, else «failed» for anything that is not a refusal. */
const problemOf = (json: unknown): string =>
  isRecord(json) && words(json['problem']) ? json['problem'] : 'failed';

/** Saves a face; the face as it shows now, or the problem in the server's words. */
export async function saveFace(fetcher: Fetcher, save: FaceSave): Promise<Saved> {
  try {
    const response = await fetcher(FACE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(save),
    });
    const json: unknown = await response.json().catch(() => null);
    const face = response.ok && isRecord(json) ? readFace(json['face']) : undefined;
    return face === undefined ? { ok: false, problem: problemOf(json) } : { ok: true, face };
  } catch {
    return { ok: false, problem: 'failed' };
  }
}

/** Which message a problem of `saveFace` gets: nobody runs the community, it failed, or the server said no. */
export const refusalOf = (problem: string): 'owner' | 'failed' | 'refused' =>
  problem === 'owner' || problem === 'failed' ? problem : 'refused';

/** A picture as the browser hands it: what an `<input type="file">` gives. */
export interface Picture {
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Why a logo did not go: its type, its weight, or the server's words (`refused`, `failed`). */
export type Uploaded =
  | { readonly ok: true; readonly key: string; readonly src: string }
  | { readonly ok: false; readonly why: 'type' | 'size' | 'failed' | 'refused' };

/** A file's bytes as base64, in pieces so a big one never overflows the call. */
export function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

/** Uploads a logo for a community: checked here, judged again by its own bytes in the till. */
export async function uploadLogo(
  fetcher: Fetcher,
  community: string,
  picture: Picture,
): Promise<Uploaded> {
  if (!LOGO_TYPES.includes(picture.type)) return { ok: false, why: 'type' };
  if (picture.size > LOGO_BYTES_MAX) return { ok: false, why: 'size' };
  try {
    const data = base64Of(new Uint8Array(await picture.arrayBuffer()));
    const response = await fetcher(LOGO_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ community, contentType: picture.type, data }),
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.ok && isRecord(json) && words(json['key']) && words(json['src'])) {
      return { ok: true, key: json['key'], src: json['src'] };
    }
    return { ok: false, why: response.status === 400 ? 'refused' : 'failed' };
  } catch {
    return { ok: false, why: 'failed' };
  }
}

/**
 * Makes the browser ask for the published cards again, so the next page
 * load shows a save at once instead of the minute the list is cached. The
 * answer is not read; a failure is nothing.
 */
export async function refreshCards(fetcher: Fetcher): Promise<void> {
  try {
    await fetcher(CARDS_URL, { cache: 'reload', headers: { accept: 'application/json' } });
  } catch {
    // The list refreshes itself within a minute.
  }
}

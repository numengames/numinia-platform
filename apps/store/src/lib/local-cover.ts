/**
 * The picture a world of this machine shows while it loads, as the sphere and the
 * cards of the site wear it (2026-12-05).
 *
 * A world served on the same PC (`LOCAL_WORLD_ORIGINS`, lib/local-worlds.ts) says its
 * cover itself, in the `og:image` of its page: the file its owner set as the world's
 * picture, served by the world. The site reads that one address instead of keeping a
 * copy, so the sphere, the card and the engine's loading screen are the same image.
 * Only loopback addresses are ever asked: a world at a public address is left as the
 * index draws it, and no request leaves the machine. A world that does not answer, or
 * has no picture of its own, leaves the card as it was.
 */

import { localWorldOrigins } from './local-worlds';
import { LOOPBACK_ORIGIN_SOURCE } from './world-address';
import type { WorldCard } from './world-index';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const ORIGIN = new RegExp(`^(${LOOPBACK_ORIGIN_SOURCE})(?:/|$)`);
const IMAGE = /<meta\s+property="og:image"\s+content="([^"]*)"/i;
const TITLE = /<meta\s+property="og:title"\s+content="([^"]*)"/i;
const ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&lt;': '<',
  '&gt;': '>',
};
const unescape = (text: string): string =>
  text.replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity] as string);

/** What a world of this machine says of itself: the picture it serves and the name its loading screen writes. */
export interface LocalFace {
  readonly cover: string | null;
  readonly title: string | null;
}

const NO_FACE: LocalFace = { cover: null, title: null };
const KEEP_MS = 30_000;
/** A world that did not answer is asked again this soon (it is often only starting). */
const RETRY_MS = 5_000;
const WAIT_MS = 1500;

const kept = new Map<
  string,
  { readonly at: number; readonly face: LocalFace; readonly ttl: number }
>();
/**
 * The last face each world did show. A world that stops answering for a moment (starting,
 * restarting, busy) keeps wearing it: without it the sphere fell back to the drawn scene,
 * which on the glass reads as a smudge (Arcasiles, 2026-12-05).
 */
const lastGood = new Map<string, LocalFace>();

/** The loopback origin an address sits on, or null for any other address (public ones included). */
export function loopbackOriginOf(address: string | null | undefined): string | null {
  return ORIGIN.exec(address ?? '')?.[1] ?? null;
}

/** The picture the world's page names, only when the world itself serves it. */
export function coverOfPage(html: string, origin: string): string | null {
  const image = unescape(IMAGE.exec(html)?.[1] ?? '').trim();
  return image.startsWith(`${origin}/`) ? image : null;
}

/** The name the page gives the world (the one the engine writes on its loading screen), or null. */
export function titleOfPage(html: string): string | null {
  const title = unescape(TITLE.exec(html)?.[1] ?? '').trim();
  return title === '' ? null : title;
}

/**
 * The face of the world served at `address` on this machine; empty for any other address. Never
 * throws. An answer is kept 30 s; when the world does not answer, the last face it showed is
 * worn and it is asked again after 5 s.
 */
export async function localWorldFace(
  address: string | null | undefined,
  fetchImpl: Fetch = fetch,
  now: number = Date.now(),
): Promise<LocalFace> {
  const origin = loopbackOriginOf(address);
  if (origin === null) return NO_FACE;
  const hit = kept.get(origin);
  if (hit !== undefined && now - hit.at < hit.ttl) return hit.face;
  let face: LocalFace | null = null;
  try {
    const response = await fetchImpl(`${origin}/`, {
      headers: { accept: 'text/html', 'user-agent': 'numinia-worlds-room' },
      signal: AbortSignal.timeout(WAIT_MS),
    });
    if (response.ok) {
      const html = (await response.text()).slice(0, 200_000);
      face = { cover: coverOfPage(html, origin), title: titleOfPage(html) };
    }
  } catch {
    face = null;
  }
  if (face !== null) {
    lastGood.set(origin, face);
    kept.set(origin, { at: now, face, ttl: KEEP_MS });
    return face;
  }
  const worn = lastGood.get(origin) ?? NO_FACE;
  kept.set(origin, { at: now, face: worn, ttl: RETRY_MS });
  return worn;
}

/** The cover of the world served at `address` on this machine; null for any other address. */
export async function localWorldCover(
  address: string | null | undefined,
  fetchImpl?: Fetch,
  now?: number,
): Promise<string | null> {
  return (await localWorldFace(address, fetchImpl, now)).cover;
}

/** The card with its own world's picture when that world is on this machine and has one. */
export async function withLocalCover(card: WorldCard, fetchImpl?: Fetch): Promise<WorldCard> {
  const cover = await localWorldCover(card.url, fetchImpl);
  return cover === null ? card : { ...card, cover };
}

/** What the register says of where a community's worlds are entered. */
interface Housed {
  readonly sede?: { readonly world?: string | undefined; readonly href: string } | undefined;
  readonly worlds?:
    readonly { readonly world?: string | undefined; readonly href: string }[] | undefined;
}

/** The address the register gives a world (its home's, or one of the community's other worlds), or null. */
export function registeredAddress(communities: readonly Housed[], worldId: string): string | null {
  for (const community of communities) {
    if (community.sede?.world === worldId) return community.sede.href;
    const other = (community.worlds ?? []).find((entry) => entry.world === worldId);
    if (other !== undefined) return other.href;
  }
  return null;
}

/**
 * The page's policy with the loopback worlds' origins added to `img-src`, so the picture a world of
 * this machine serves can be drawn (the policy allows `https:` images, never plain http). Only the
 * origins an install named in LOCAL_WORLD_ORIGINS are added; without it the policy is returned as is.
 */
export function allowLocalImages(
  policy: string,
  env: Readonly<Record<string, string | undefined>>,
): string {
  const origins = [...new Set(localWorldOrigins(env).values())];
  if (origins.length === 0) return policy;
  return policy.replace(/(img-src [^;]*)/, (rule) => `${rule} ${origins.join(' ')}`);
}

/**
 * The worlds of the register that this machine serves (their domain is one of LOCAL_WORLD_ORIGINS), as
 * `{ id, domain }`. The local twin's fleet is a snapshot of the house's servers and has none of the
 * communities' own worlds; without them their pages, their pass and their cards would answer «no such
 * world» although the engine is running at the loopback. Each world once, the register's order.
 */
export function registeredLocalWorlds(
  communities: readonly Housed[],
  env: Readonly<Record<string, string | undefined>>,
): readonly { readonly id: string; readonly domain: string }[] {
  const origins = localWorldOrigins(env);
  const worlds: { id: string; domain: string }[] = [];
  const add = (id: string | undefined, href: string): void => {
    const domain = /^https:\/\/([^/:?#]+)/i.exec(href)?.[1]?.toLowerCase();
    if (id === undefined || domain === undefined || !origins.has(domain)) return;
    if (!worlds.some((world) => world.id === id)) worlds.push({ id, domain });
  };
  for (const community of communities) {
    if (community.sede !== undefined) add(community.sede.world, community.sede.href);
    for (const other of community.worlds ?? []) add(other.world, other.href);
  }
  return worlds;
}

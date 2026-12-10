/**
 * The archive's bar inside the platform (story B2): numinia.org's own tools
 * that the platform does not already have — its search, its narrative dial and
 * the wayfinder strip with the compass.
 *
 * What the browser needs from them, kept pure here so it is tested: the dial's
 * three stops and what each says, the word a marked element takes at a stop,
 * where a search result of the archive opens in the platform, and the
 * `data-metric` ids on the wayfinder's links (its HTML is the archive's own).
 *
 * The words themselves are not here: every element the dial changes carries
 * its own at each stop (`data-nw-plain`, `data-nw-numinia`; the served text is
 * the half-moon's), written by the archive's build from files of the archive.
 */
import { CODEX_HOME, isManual, routeOf, slugOf } from './archive-reader';
import { assetUrl, pageUrl, type ArchiveSite } from './archive-site';

/** The reader's choice, kept on the device (numinia.org's own key; LEG-003 §3.1). */
export const NARRATIVE_KEY = 'numinia-narrative';

export type StopId = 'plain' | 'bridge' | 'numinia';

export interface Stop {
  readonly id: StopId;
  readonly level: string;
  /** What a screen reader hears when the reader turns the dial to this stop. */
  readonly say: string;
  /** The lit part of the moon: a path in the dial's 24×24 box (empty: the new moon). */
  readonly lit: string;
}

/** The three moons, in dial order: new (plain words), half (as served), full (Numinia's own). */
export const STOPS: readonly [Stop, Stop, Stop] = [
  {
    id: 'plain',
    level: 'L1',
    say: "L1 · Plain words, like any company's documentation. The archive is written in these.",
    lit: '',
  },
  {
    id: 'bridge',
    level: 'L2',
    say: "L2 · Half and half: plain words with Numinia's beside them.",
    lit: 'M0 -9 A9 9 0 0 1 0 9 Z',
  },
  {
    id: 'numinia',
    level: 'L3',
    say: "L3 · Numinia's own words, where the archive has them.",
    lit: 'M0 -9 A9 9 0 0 1 0 9 A9 9 0 0 1 0 -9 Z',
  },
];

export const DEFAULT_STOP: StopId = 'plain';

/** A stored or served value → a stop; anything else is the default (the archive is written plain). */
export function stopOf(value: unknown): Stop {
  return STOPS.find((stop) => stop.id === value) ?? (STOPS[0] as Stop);
}

/** The stop after this one: L1 → L2 → L3 → L1. */
export function nextStop(from: StopId): Stop {
  const at = STOPS.findIndex((stop) => stop.id === from);
  return STOPS[(at + 1) % STOPS.length] as Stop;
}

/** The dial's tooltip and its spoken label at a stop. */
export function dialLabels(stop: Stop): { readonly title: string; readonly aria: string } {
  const title = `Narrative level ${stop.level}`;
  return { title, aria: `${title}. Tap for ${nextStop(stop.id).level}.` };
}

/** The words a marked element carries, as the archive wrote them in `data-nw-*`. */
export interface Words {
  readonly plain?: string | undefined;
  readonly numinia?: string | undefined;
}

/**
 * What a marked element says at a stop: its own word for the plain and the full
 * moon, or undefined when it has none there or when the stop is the half moon
 * (the page as served). The caller then keeps the served text.
 */
export function wordAt(words: Words, stop: StopId): string | undefined {
  if (stop === 'plain') return words.plain;
  if (stop === 'numinia') return words.numinia;
  return undefined;
}

/**
 * A result of the archive's search index (an address of numinia.org, as the
 * archive's build wrote it) → where it opens in the platform. The role-playing
 * manual opens in the Codex, which already has that book.
 */
export function searchHref(url: string, community: string): string {
  const at = url.search(/[?#]/);
  const path = at === -1 ? url : url.slice(0, at);
  const tail = at === -1 ? '' : url.slice(at);
  // A static page of the archive (the design kit's templates): a file, served as it is.
  if (/\.html?$/.test(path) && !path.endsWith('/index.html')) {
    return `/archivo-assets/${community}${path}${tail}`;
  }
  const slug = slugOf(path.replace(/\/index\.html$/, '/'));
  if (isManual(slug)) return CODEX_HOME;
  return `/es/communities/${community}/archivo/${slug === '' ? '' : `${routeOf(slug)}/`}${tail}`;
}

/**
 * What the bar needs of the archive it sits on: where the shared files are
 * served (the icons), the pages it links, which one is open, how the search
 * is read and whether the archive has narrative words for the dial to turn.
 */
export interface BarConfig {
  readonly community: string;
  /** The archive's shared files, without a trailing slash: `/archivo-assets/numen-games`. */
  readonly assets: string;
  readonly home: string;
  /** The archive's map, when it has one. */
  readonly map: string | undefined;
  readonly here: 'home' | 'map' | 'page';
  /** `pagefind`: numinia.org's own index; `index`: a small file of the community's pages. */
  readonly search: { readonly kind: 'pagefind' | 'index'; readonly url: string };
  readonly dial: boolean;
}

/** One page of a community's small search index (lib/archive-repo-page.ts writes it). */
export interface IndexEntry {
  readonly u: string;
  readonly t: string;
  readonly i: string;
  readonly x: string;
}

/** A search result in the shape the bar draws: the address, the title, the excerpt with `<mark>`. */
export interface IndexHit {
  readonly url: string;
  readonly meta: { readonly title: string };
  readonly excerpt: string;
}

/** Replace until nothing is left to match: removals cannot knit a new match together. */
const dropAll = (text: string, re: RegExp, by = ''): string => {
  let out = text;
  for (let prev = ''; prev !== out;) {
    prev = out;
    out = out.replace(re, by);
  }
  return out;
};

const escapeText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const escapePattern = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A window of the text around the first word found, the found words in `<mark>`. */
function excerptAround(text: string, words: readonly string[]): string {
  const lower = text.toLowerCase();
  const at = Math.min(...words.map((word) => lower.indexOf(word)).filter((i) => i >= 0));
  const from = at === Infinity ? 0 : Math.max(0, at - 60);
  const marks = new RegExp(`(${words.map(escapePattern).join('|')})`, 'gi');
  const slice = text.slice(from, from + 200).replace(marks, '\uE000$1\uE001');
  const marked = escapeText(slice)
    .replace(/\uE000/g, '<mark>')
    .replace(/\uE001/g, '</mark>');
  return `${from > 0 ? '… ' : ''}${marked}`;
}

/**
 * The community's search: every word must be in the page (title, id or text),
 * a word in the title or the id counts most, then how often it is in the text.
 */
export function searchIndex(
  entries: readonly IndexEntry[],
  query: string,
  limit = 10,
): readonly IndexHit[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
  if (words.length === 0) return [];
  const scored: { entry: IndexEntry; score: number }[] = [];
  for (const entry of entries) {
    const head = `${entry.t} ${entry.i}`.toLowerCase();
    const body = entry.x.toLowerCase();
    let score = 0;
    let all = true;
    for (const word of words) {
      const inHead = head.includes(word);
      const times = body.split(word).length - 1;
      if (!inHead && times === 0) all = false;
      score += (inHead ? 20 : 0) + Math.min(times, 10);
    }
    if (all) scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.t.localeCompare(b.entry.t))
    .slice(0, limit)
    .map(({ entry }) => ({
      url: entry.u,
      meta: { title: entry.t },
      excerpt: excerptAround(entry.x, words),
    }));
}

/** The bar of a transplanted archive (Numen Games): its own map, numinia.org's search, its dial. */
export function siteBar(site: ArchiveSite, path: string): BarConfig {
  return {
    community: site.community,
    assets: assetUrl(site, '').replace(/\/$/, ''),
    home: pageUrl(site, '/'),
    map: site.pages.has('/map') ? pageUrl(site, '/map') : undefined,
    here: path === '/' ? 'home' : path === '/map' ? 'map' : 'page',
    search: { kind: 'pagefind', url: assetUrl(site, 'pagefind/pagefind.js') },
    dial: true,
  };
}

/**
 * The community whose transplant carries the files every archive page shares
 * (the icons, the Listen player's script, the scoped stylesheets).
 */
export const CHROME_HOME = 'numen-games';

/** The bar of an archive drawn from a repository: no map, no narrative words, its own small search. */
export function repoBar(community: string, here: 'home' | 'page'): BarConfig {
  return {
    community,
    assets: `/archivo-assets/${CHROME_HOME}`,
    home: `/es/communities/${community}/archivo/`,
    map: undefined,
    here,
    search: { kind: 'index', url: `/es/communities/${community}/archivo/search-index.json` },
    dial: false,
  };
}

export interface ExcerptPart {
  readonly text: string;
  /** The words the search found: Pagefind wraps them in `<mark>`. */
  readonly mark: boolean;
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

/**
 * A result's excerpt (text with `<mark>` around the found words, everything else
 * escaped) → its parts, as plain text: the page writes them with `textContent`,
 * never as HTML.
 */
export function excerptParts(excerpt: string): readonly ExcerptPart[] {
  const parts: ExcerptPart[] = [];
  for (const piece of excerpt.split(/(<mark>[\s\S]*?<\/mark>)/)) {
    if (piece === '') continue;
    const mark = piece.startsWith('<mark>');
    const raw = mark ? piece.slice('<mark>'.length, -'</mark>'.length) : piece;
    const text = dropAll(raw, /<[^>]*>/g).replace(
      /&(?:amp|lt|gt|quot|#39);/g,
      (entity) => ENTITIES[entity] as string,
    );
    parts.push({ text, mark });
  }
  return parts;
}

/**
 * The archive's wayfinder, made the page's one path (Pablo, 2026-12-04):
 *  - the first crumb leads to the community's archive home (`home`), whatever
 *    the archive's own first stop is;
 *  - the «Also on …» sister-site links go, on every page (the depth bars stay);
 *  - the anchors left (crumbs, the compass) get their `data-metric`: the
 *    archive's HTML is written without one.
 */
export function measureWayfinder(html: string, home: string): string {
  const tagged = (block: string, id: string): string =>
    block.replace(/<a\s/g, `<a data-metric="${id}" `);
  const toHome = (block: string): string => block.replace(/href="[^"]*"/, `href="${home}"`);
  return html
    .replace(/<div class="wf-lens"[\s\S]*?<\/div>/, '')
    .replace(/<nav class="crumbs"[\s\S]*?<\/nav>/, (block) =>
      tagged(toHome(block), 'archive-wf-crumb'),
    )
    .replace(/<a class="compass"/, '<a data-metric="archive-wf-compass" class="compass"');
}

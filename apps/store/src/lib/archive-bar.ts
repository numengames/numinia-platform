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
    const text = raw
      .replace(/<[^>]*>/g, '')
      .replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] as string);
    parts.push({ text, mark });
  }
  return parts;
}

/**
 * The wayfinder's own anchors (crumbs, «Also on…» lenses, the compass) get
 * their `data-metric`: its HTML is the archive's, written without one.
 */
export function measureWayfinder(html: string): string {
  const tagged = (block: string, id: string): string =>
    block.replace(/<a\s/g, `<a data-metric="${id}" `);
  return html
    .replace(/<nav class="crumbs"[\s\S]*?<\/nav>/, (block) => tagged(block, 'archive-wf-crumb'))
    .replace(/<div class="wf-lens"[\s\S]*?<\/div>/, (block) => tagged(block, 'archive-wf-lens'))
    .replace(/<a class="compass"/, '<a data-metric="archive-wf-compass" class="compass"');
}

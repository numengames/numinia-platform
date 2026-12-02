/**
 * The city's search, the pure part: what can be found (one entry per thing,
 * of a kind), how a query matches it and in which order the answers come.
 *
 * Modular by kind: a new kind of thing (people, the archive…) is one more
 * value in SEARCH_KINDS and one more source in `searchEntries`; the dialog
 * groups whatever kinds it is given and needs no change.
 */

import { pick, type Community, type Ritual } from './communities';

/** The kinds of thing the search finds, in the order the answers show them. */
export const SEARCH_KINDS = ['community', 'encounter', 'world', 'page'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export interface SearchEntry {
  readonly kind: SearchKind;
  readonly title: string;
  /** One line under the title: whose it is, when, what it is. */
  readonly sub: string;
  /** Root-relative, without the locale prefix. */
  readonly path: string;
}

/** A world as the search needs it (the index's card carries more). */
export interface SearchWorld {
  readonly id: string;
  readonly name: string;
  readonly community: { readonly name: string };
}

/** A page of the site as the search needs it (the menu's item carries more). */
export interface SearchPage {
  readonly label: string;
  readonly path: string;
}

export interface SearchSources {
  readonly communities: readonly Community[];
  readonly encounters: readonly Ritual[];
  readonly worlds: readonly SearchWorld[];
  readonly pages: readonly SearchPage[];
}

/** Everything the search can find, for one locale. */
export function searchEntries(sources: SearchSources, locale: string): readonly SearchEntry[] {
  const names = new Map(sources.communities.map((community) => [community.id, community.name]));
  return [
    ...sources.communities.map((community) => ({
      kind: 'community' as const,
      title: community.name,
      sub: pick(community.kind, locale),
      path: `/communities/${community.id}/`,
    })),
    ...sources.encounters.map((ritual) => ({
      kind: 'encounter' as const,
      title: pick(ritual.title, locale),
      sub: [names.get(ritual.community), ritual.start.slice(0, 10)].filter(Boolean).join(' · '),
      path: `/rituals/${ritual.id}/`,
    })),
    ...sources.worlds.map((world) => ({
      kind: 'world' as const,
      title: world.name,
      sub: world.community.name,
      path: `/mundos/${world.id}/`,
    })),
    ...sources.pages.map((page) => ({
      kind: 'page' as const,
      title: page.label,
      sub: '',
      path: page.path,
    })),
  ];
}

/** Lower case, no accents, single spaces: «Fundación  Verón» is «fundacion veron». */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * How well an entry answers a query, lower is better; null when it does
 * not. Every word of the query must be found: 0 the title starts with the
 * query, 1 a word of the title starts with it, 2 the title holds it, 3 only
 * the line under the title does.
 */
export function rank(entry: SearchEntry, query: string): number | null {
  const q = fold(query);
  if (q === '') return null;
  const title = fold(entry.title);
  const all = `${title} ${fold(entry.sub)}`;
  if (!q.split(' ').every((word) => all.includes(word))) return null;
  if (title.startsWith(q)) return 0;
  if (title.includes(` ${q}`)) return 1;
  if (title.includes(q)) return 2;
  return 3;
}

export interface SearchGroup {
  readonly kind: SearchKind;
  readonly entries: readonly SearchEntry[];
}

/**
 * The answers to a query: grouped by kind in SEARCH_KINDS' order, the best
 * first inside each group (ties keep the entries' own order), at most
 * `perKind` of each. Kinds with no answer are left out.
 */
export function search(
  entries: readonly SearchEntry[],
  query: string,
  perKind = 5,
): readonly SearchGroup[] {
  const ranked = entries
    .map((entry, at) => ({ entry, at, score: rank(entry, query) }))
    .filter(
      (answer): answer is { entry: SearchEntry; at: number; score: number } =>
        answer.score !== null,
    )
    .sort((a, b) => a.score - b.score || a.at - b.at);
  return SEARCH_KINDS.map((kind) => ({
    kind,
    entries: ranked
      .filter((answer) => answer.entry.kind === kind)
      .slice(0, perKind)
      .map((answer) => answer.entry),
  })).filter((group) => group.entries.length > 0);
}

/** The row the arrow keys land on: wraps at both ends; -1 while there are no rows. */
export function step(current: number, by: 1 | -1, rows: number): number {
  if (rows <= 0) return -1;
  return (current + by + rows) % rows;
}

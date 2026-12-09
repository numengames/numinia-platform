/**
 * The city's search, the part the browser runs: the kinds of thing it finds, how a query
 * matches an entry and in which order the answers come. Nothing here imports the register
 * (lib/communities.ts): the search dialog's script is on every page, and it stays small.
 * lib/search.ts builds the entries on the server and re-exports all of this.
 */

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

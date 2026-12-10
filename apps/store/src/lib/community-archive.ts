/**
 * A community's archive, by shelves (2026-12-03).
 *
 * A community that keeps its archive as files publishes a machine index of
 * it; Numen Games is the first (numinia.org/index.json, generated from
 * numengames/numinia-archive). The community's page shows that archive as
 * its shelves — principles, standards, decisions, reports… — each with how
 * many documents it holds and its newest few. A document is never copied
 * here: every line links to where it is published.
 *
 * Same two-source pattern as the Summa cards (summa.ts):
 * scripts/fetch-community-archive.mjs writes one reduced file per community
 * into the gitignored apps/store/.lore/archive/ on a deploy; hermetic/CI
 * builds (DATA_SOURCE=fixture) use the committed snapshot in
 * fixtures/archive/. A local desk on fixture data that asked for the fetched
 * texts (CODEX_SOURCE=lore) reads the fetched archive too. Both are
 * bundle-embedded — Workers have no node:fs. The file is named by the
 * community's id: a community with no file has no shelves, and its page
 * keeps the hand-written archive.
 */

export interface ShelfDocument {
  readonly id: string;
  readonly title: string;
  /** Absolute address of the document where it is published. */
  readonly href: string;
  readonly updated: string | undefined;
}

export interface Shelf {
  readonly series: string;
  /** Every document on the shelf, not only the ones listed here. */
  readonly count: number;
  /** Absolute address of the whole shelf. */
  readonly href: string;
  readonly documents: readonly ShelfDocument[];
}

export interface CommunityArchive {
  /** The site that publishes the archive, without a trailing slash. */
  readonly site: string;
  /** The site's host, as a reader would say it. */
  readonly host: string;
  /** The day the index was read (YYYY-MM-DD). */
  readonly read: string;
  readonly documents: number;
  readonly shelves: readonly Shelf[];
}

/**
 * The order a reader walks the shelves in: what the organisation holds to,
 * what it decided, how it is built, what it did, who it is. A series the
 * list does not know goes last, by name.
 */
export const SHELF_ORDER: readonly string[] = [
  'principles',
  'standards',
  'procedures',
  'decisions',
  'designs',
  'system',
  'operations',
  'reports',
  'missions',
  'opportunities',
  'stakeholders',
  'agents',
  'lore',
  'objects',
  'debt',
  'legal',
];

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null;

function place(series: string): number {
  const at = SHELF_ORDER.indexOf(series);
  return at === -1 ? SHELF_ORDER.length : at;
}

/** The reduced file → the archive the page draws; anything malformed is null. */
export function archiveFrom(raw: unknown): CommunityArchive | null {
  if (!isRaw(raw)) return null;
  const { site, read, shelves } = raw;
  if (typeof site !== 'string' || !/^https:\/\/[^/]+$/.test(site)) return null;
  if (typeof read !== 'string' || !Array.isArray(shelves)) return null;
  const out: Shelf[] = [];
  for (const shelf of shelves) {
    if (!isRaw(shelf)) return null;
    const { series, count, documents } = shelf;
    if (typeof series !== 'string' || !/^[a-z][a-z0-9-]*$/.test(series)) return null;
    if (typeof count !== 'number' || !Array.isArray(documents)) return null;
    const rows: ShelfDocument[] = [];
    for (const row of documents) {
      if (!isRaw(row)) return null;
      const { id, title, url, updated } = row;
      if (typeof id !== 'string' || typeof title !== 'string') return null;
      // Only a path on the archive's own site: the file never names another host.
      if (typeof url !== 'string' || !/^\/[^/]/.test(url)) return null;
      rows.push({
        id,
        title,
        href: `${site}${url}`,
        updated: typeof updated === 'string' ? updated : undefined,
      });
    }
    out.push({ series, count, href: `${site}/${series}`, documents: rows });
  }
  out.sort((a, b) => place(a.series) - place(b.series) || a.series.localeCompare(b.series));
  return {
    site,
    host: site.slice('https://'.length),
    read,
    documents: out.reduce((sum, shelf) => sum + shelf.count, 0),
    shelves: out,
  };
}

const realFiles = import.meta.glob('../../.lore/archive/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;
const fixtureFiles = import.meta.glob('../../fixtures/archive/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;

/** The fixture is forced: hermetic data, and nobody asked for the fetched texts. */
export function archiveFixtureForced(env: Record<string, string | undefined>): boolean {
  return env['DATA_SOURCE'] === 'fixture' && env['CODEX_SOURCE'] !== 'lore';
}

/** The file of one community among the globbed ones, by its id. */
export function fileOf(files: Record<string, unknown>, community: string): unknown {
  const entry = Object.entries(files).find(([path]) => path.endsWith(`/${community}.json`));
  return entry?.[1];
}

/** The community's archive by shelves, or null when it publishes no index. */
export function communityArchive(community: string): CommunityArchive | null {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  const forced = archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
  const real = forced ? undefined : fileOf(realFiles, community);
  return archiveFrom(real ?? fileOf(fixtureFiles, community));
}

/** Whether a link points into the archive's own site: the shelves already carry it. */
export function onArchive(archive: CommunityArchive, href: string): boolean {
  return href === archive.site || href.startsWith(`${archive.site}/`);
}

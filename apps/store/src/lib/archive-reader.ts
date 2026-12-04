/**
 * A community's archive, read inside the platform (2026-12-03).
 *
 * A community that keeps its archive as files and publishes a machine index
 * of it (Numen Games: numinia.org/index.json, generated from
 * numengames/numinia-archive) is described here: its home, one page per
 * document and one per composed view, and where each file lives in the forge.
 * This module only serves the links on that community's cover and the links
 * rewritten for its texts (resolveLink).
 *
 * A community whose archive is only a repository of the forge (each one's
 * org-<id> in numen-games-nwos-orgs) has no site and no index of its own:
 * forge-only archives are now read by archive-repo.ts, not here.
 *
 * Same two-source pattern as the Codex and the shelves on the cover:
 * scripts/fetch-archive-reader.mjs writes the real archive into the
 * gitignored apps/store/.lore/archive-reader/<community>/ (index.json,
 * source.json, docs/<path>.md from the forge, views/<path>.md from the site);
 * hermetic/CI builds (DATA_SOURCE=fixture) read the committed snapshot in
 * fixtures/archive-reader/. A local desk on fixture data that asked for the
 * fetched texts (CODEX_SOURCE=lore) reads the fetched archive too. The
 * indexes are bundle-embedded (the cover reads them).
 *
 * Every link in a text is rewritten (resolveLink): a page of the archive
 * opens in the platform, the role-playing manual opens in the Codex (the
 * platform already has that book), a file of the archive's repository opens
 * in the forge — never on GitHub — and anything else stays where it points,
 * for a new tab.
 */
import { archiveFixtureForced } from './community-archive';

/** Where the archive is published and where its files live. */
export interface ReaderSource {
  /**
   * The site that publishes it, without a trailing slash; none for an archive
   * kept only in the forge (a community's org-<id>), whose pages are its files.
   */
  readonly site: string | undefined;
  /** The forge that holds the files, without a trailing slash. */
  readonly forge: string;
  /** `owner/name` of the repository. */
  readonly repo: string;
  readonly ref: string;
}

export interface DocumentRow {
  readonly kind: 'document';
  readonly slug: string;
  readonly title: string;
  readonly id: string | undefined;
  readonly series: string | undefined;
  readonly status: string | undefined;
  readonly updated: string | undefined;
  readonly license: string | undefined;
  /** Path of the file in the repository. */
  readonly source: string;
}

export interface ViewRow {
  readonly kind: 'view';
  readonly slug: string;
  /** The files the view is composed from: documents or whole folders. */
  readonly sources: readonly string[];
}

export type PageRow = DocumentRow | ViewRow;

/** What one community's files hold, before they are read. */
export interface ArchiveTree {
  readonly index: unknown;
  readonly source: unknown;
  /** The texts, by `docs/<slug>` or `views/<slug>` (the home is `views/index`). */
  readonly texts: Readonly<Record<string, () => Promise<string>>>;
}

export interface ArchiveReader {
  readonly community: string;
  readonly source: ReaderSource;
  readonly pages: ReadonlyMap<string, PageRow>;
  readonly bySource: ReadonlyMap<string, string>;
  readonly texts: Readonly<Record<string, () => Promise<string>>>;
}

export interface Link {
  readonly href: string;
  /** True when the address leaves the platform and the forge's own pages: a new tab. */
  readonly external: boolean;
}

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** The Codex: the role-playing manual lives there, not here. */
export const CODEX_HOME = '/es/lap/codex/';

/** An address of the site → the slug of its page: `/` is the home, which is the empty slug. */
export function slugOf(path: string): string {
  const clean = path.replace(/\/+$/, '').replace(/\.md$/, '').replace(/^\/+/, '');
  return clean === 'home' ? '' : clean;
}

/** The role-playing manual and its chapters: the Codex reads them. */
export function isManual(slug: string): boolean {
  return slug === 'manual' || slug.startsWith('manual/');
}

/** Whether a site address is shaped like a page of an archive. */
const SLUG = /^[a-z0-9_][a-z0-9._-]*(?:\/[a-z0-9_][a-z0-9._-]*)*$/i;

/** The index and its source file → the reader; anything malformed is null. */
export function readerFrom(community: string, tree: ArchiveTree): ArchiveReader | null {
  const { index, source } = tree;
  if (!isRaw(index) || !isRaw(source)) return null;
  const { site, forge, repo, ref } = source;
  if (site !== undefined && (typeof site !== 'string' || !/^https:\/\/[^/]+$/.test(site)))
    return null;
  if (typeof forge !== 'string' || !/^https?:\/\/[^/]+$/.test(forge)) return null;
  if (typeof repo !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  if (typeof ref !== 'string' || !/^[\w.-]+$/.test(ref)) return null;
  const { documents, views } = index;
  if (!Array.isArray(documents) || !Array.isArray(views)) return null;
  const pages = new Map<string, PageRow>();
  const bySource = new Map<string, string>();
  for (const row of documents) {
    if (!isRaw(row)) return null;
    const url = row['url'];
    const path = row['source'];
    if (typeof url !== 'string' || !url.startsWith('/') || typeof path !== 'string') return null;
    const slug = slugOf(url);
    // A chapter of the manual is the Codex's, whichever way the index lists it.
    if (isManual(slug)) continue;
    if (slug === '' || !SLUG.test(slug) || pages.has(slug)) return null;
    pages.set(slug, {
      kind: 'document',
      slug,
      title: text(row['title']) ?? text(row['id']) ?? slug,
      id: text(row['id']),
      series: text(row['series']),
      status: text(row['status']),
      updated: text(row['updated']),
      license: text(row['license']),
      source: path,
    });
    bySource.set(path, slug);
  }
  for (const row of views) {
    if (!isRaw(row)) return null;
    const url = row['url'];
    if (typeof url !== 'string' || !url.startsWith('/')) return null;
    const slug = slugOf(url);
    // The manual's chapters are the Codex's; they get no page here.
    if (isManual(slug)) continue;
    if ((slug !== '' && !SLUG.test(slug)) || pages.has(slug)) return null;
    const sources = Array.isArray(row['sources'])
      ? row['sources'].filter((path): path is string => typeof path === 'string')
      : [];
    pages.set(slug, { kind: 'view', slug, sources });
  }
  if (!pages.has('')) return null;
  return {
    community,
    source: { site, forge, repo, ref },
    pages,
    bySource,
    texts: tree.texts,
  };
}

/**
 * A slug as it sits in the platform's address. A segment that is a locale's
 * code (the Codex keeps an `en/` folder) would be read by the site's locale
 * routing as a locale and never found, so it is written `_en`.
 */
export function routeOf(slug: string): string {
  return slug.replace(/(^|\/)(en|es|ja|ko|pt-br)(?=\/|$)/g, '$1_$2');
}

/** The address of a page of the archive in the platform. */
export function pageHref(reader: ArchiveReader, slug: string): string {
  return `/es/communities/${reader.community}/archivo/${slug === '' ? '' : `${routeOf(slug)}/`}`;
}

/** Where a file of the repository is, in the forge: a file or a whole folder. */
export function forgeHref(reader: ArchiveReader, path: string): string {
  const { forge, repo, ref } = reader.source;
  const clean = path.replace(/^\/+/, '');
  return `${forge}/${repo}/src/branch/${ref}/${encodeURI(clean)}`;
}

/** `a/b/c.md` + `../d.md` → `a/d.md`; a path that climbs out of the repository is `undefined`. */
export function joinPath(base: string, rel: string): string | undefined {
  const out = base === '' ? [] : base.split('/');
  for (const part of rel.split('/')) {
    if (part === '..') {
      if (out.pop() === undefined) return undefined;
    } else if (part !== '.' && part !== '') {
      out.push(part);
    }
  }
  return out.join('/');
}

/** A path as written in a link, decoded; one that cannot be decoded stays as it is. */
function safeDecode(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** The `#fragment` of a tail, or nothing: a page's anchor survives, its query does not. */
function anchorOf(tail: string): string {
  const at = tail.indexOf('#');
  return at === -1 ? '' : tail.slice(at);
}

function splitTail(href: string): { path: string; tail: string } {
  const at = href.search(/[?#]/);
  return at === -1 ? { path: href, tail: '' } : { path: href.slice(0, at), tail: href.slice(at) };
}

/** An address on the archive's own site → where it opens. */
function viaPath(reader: ArchiveReader, href: string): Link {
  const { path, tail } = splitTail(href);
  const slug = slugOf(path);
  if (isManual(slug)) return { href: CODEX_HOME, external: false };
  if (reader.pages.has(slug)) {
    return { href: `${pageHref(reader, slug)}${anchorOf(tail)}`, external: false };
  }
  const { site } = reader.source;
  // An archive with no site of its own: the address is a path of its repository.
  if (site === undefined) return { href: forgeHref(reader, path), external: true };
  return { href: `${site}${href}`, external: true };
}

/** A file of the repository → its page when it is a document, else the forge. */
function viaSource(reader: ArchiveReader, path: string, tail: string): Link {
  const slug = reader.bySource.get(path);
  if (slug !== undefined) {
    return { href: `${pageHref(reader, slug)}${anchorOf(tail)}`, external: false };
  }
  return { href: forgeHref(reader, path), external: true };
}

/**
 * Where a link written in a text opens. `from` is the file the text comes
 * from, the base of its relative links (a view has none).
 */
export function resolveLink(reader: ArchiveReader, href: string, from?: string): Link {
  if (href.startsWith('#') || /^(?:mailto|tel):/i.test(href)) return { href, external: false };
  const { site, repo } = reader.source;
  const github = `https://github.com/${repo}`;
  if (href === github || href.startsWith(`${github}/`)) {
    // blob/<ref>/<path> or tree/<ref>/<path>: the same file in the forge, or its page.
    const found = /^\/(?:blob|tree)\/[^/]+\/(.+)$/.exec(href.slice(github.length));
    if (found === null) return { href: `${reader.source.forge}/${repo}`, external: true };
    const { path, tail } = splitTail(found[1] as string);
    return viaSource(reader, safeDecode(path), tail);
  }
  if (site !== undefined && href === site) return viaPath(reader, '/');
  if (site !== undefined && href.startsWith(`${site}/`)) {
    return viaPath(reader, href.slice(site.length));
  }
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return { href, external: true };
  if (href.startsWith('/')) return viaPath(reader, href);
  if (from === undefined) return viaPath(reader, `/${href}`);
  const { path, tail } = splitTail(href);
  const joined = joinPath(from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : '', path);
  return joined === undefined ? { href, external: true } : viaSource(reader, joined, tail);
}

/**
 * Where a line on the community's cover opens: the page here when the platform
 * holds that text, else where the line points (a new tab).
 */
export function coverLink(reader: ArchiveReader | null, href: string): Link {
  return reader === null ? { href, external: true } : resolveLink(reader, href);
}

/** What `fetch-archive-reader.mjs` and the fixture write, by community: the files' keys → the tree. */
const FILE = /\/archive-reader\/([a-z0-9][a-z0-9-]*)\/(.+)$/;

export function treesFrom(
  json: Readonly<Record<string, unknown>>,
  texts: Readonly<Record<string, () => Promise<string>>>,
): ReadonlyMap<string, ArchiveTree> {
  const found = new Map<
    string,
    { index?: unknown; source?: unknown; texts: Record<string, () => Promise<string>> }
  >();
  const entry = (community: string) => {
    let one = found.get(community);
    if (one === undefined) {
      one = { texts: {} };
      found.set(community, one);
    }
    return one;
  };
  for (const [path, value] of Object.entries(json)) {
    const match = FILE.exec(path);
    if (match === null) continue;
    if (match[2] === 'index.json') entry(match[1] as string).index = value;
    if (match[2] === 'source.json') entry(match[1] as string).source = value;
  }
  for (const [path, load] of Object.entries(texts)) {
    const match = /\/archive-reader\/([a-z0-9][a-z0-9-]*)\/((?:docs|views)\/.+)\.md$/.exec(path);
    if (match !== null) entry(match[1] as string).texts[match[2] as string] = load;
  }
  const trees = new Map<string, ArchiveTree>();
  for (const [community, one] of found) {
    trees.set(community, { index: one.index, source: one.source, texts: one.texts });
  }
  return trees;
}

/** The files of one community among the fetched ones and the snapshot. */
export function pickTree(
  community: string,
  forced: boolean,
  real: ReadonlyMap<string, ArchiveTree>,
  fixture: ReadonlyMap<string, ArchiveTree>,
): ArchiveTree | undefined {
  return (forced ? undefined : real.get(community)) ?? fixture.get(community);
}

const realJson = import.meta.glob('../../.lore/archive-reader/*/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;
const fixtureJson = import.meta.glob('../../fixtures/archive-reader/*/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;

const REAL = treesFrom(realJson, {});
const FIXTURE = treesFrom(fixtureJson, {});
const cache = new Map<string, ArchiveReader | null>();

/** Whether the snapshot is forced over the fetched files (DATA_SOURCE=fixture, unless CODEX_SOURCE=lore). */
export function forcedNow(): boolean {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  return archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
}

/** The communities with files among the fetched ones and the snapshot, by id. */
export function communitiesOf(
  forced: boolean,
  real: ReadonlyMap<string, ArchiveTree>,
  fixture: ReadonlyMap<string, ArchiveTree>,
): readonly string[] {
  return [...new Set([...fixture.keys(), ...(forced ? [] : real.keys())])].sort();
}

/** The communities that keep an archive the platform reads, by id. */
export function archiveCommunities(): readonly string[] {
  return communitiesOf(forcedNow(), REAL, FIXTURE);
}

/** The community's archive reader, or null when it keeps none (or its files are malformed). */
export function archiveReader(community: string): ArchiveReader | null {
  const key = `${forcedNow() ? 'fixture' : 'real'}:${community}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const tree = pickTree(community, forcedNow(), REAL, FIXTURE);
  const reader = tree === undefined ? null : readerFrom(community, tree);
  cache.set(key, reader);
  return reader;
}

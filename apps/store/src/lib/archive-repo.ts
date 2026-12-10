/**
 * A community's archive as numinia.org draws one (story C1, 2026-12-04).
 *
 * Every community but Numen Games keeps its archive as the files of a
 * repository of the local forge (`org-<id>`, made from the NWOS mould). It
 * publishes no site and no index. This module reads those files — the
 * markdown, nothing else — and builds what numinia.org's own pages show: the
 * home «The archive, by section.» (its Books, its sections with the records
 * grouped by series, a place for what no section claims), one page per
 * document, one index per series (a top folder) and the books.
 *
 * What it takes from the repository, and where it comes from:
 *   - a document is a markdown file; a file or folder whose name starts with
 *     `_` is the mould's template, not a document; the README is the home;
 *   - title: the header's `title`, else the first heading, else the file's name;
 *   - id, status, updated, version, licence, section, book: the front matter
 *     when the file has one (the organisation-templates' documents do), the
 *     mould's own `> Status: **x**` line for the status, the `C-001`/`P-001`
 *     name for the id;
 *   - series: the top folder; a file at the top is in no series;
 *   - section (STD-030 «Sections of the front door»): the document's `section`
 *     when it names one of the ten, else the table below that maps the mould's
 *     folders to them, else none — the home then lists it under «Without a
 *     section», shown and not hidden;
 *   - books: the canon (`canon/C-*.md`, in order) is the first book, read end
 *     to end on one page; any other book exists only when documents say
 *     `book: <name>` (and `book_order`) in their header.
 *
 * Pure: the build reads the files (components/archive/community-source.ts) and
 * hands them here, so everything here is tested.
 */
import { parse } from 'yaml';
import { joinPath, routeOf, type Link } from './archive-reader';

export interface RepoSource {
  /** The forge that holds the files, without a trailing slash. */
  readonly forge: string;
  /** `owner/name` of the repository. */
  readonly repo: string;
  readonly ref: string;
}

export interface RepoFile {
  readonly path: string;
  readonly raw: string;
}

/** The ten sections of numinia.org's front door (STD-030), in its order, with the standard's lines. */
export const SECTIONS: readonly { readonly name: string; readonly line: string }[] = [
  {
    name: 'Strategy and governance',
    line: 'Why we exist, who decides, and what we have decided.',
  },
  {
    name: 'Products and services',
    line: 'What we make and sell: the game, events, training and NWOS.',
  },
  {
    name: 'Brand and marketing',
    line: 'How we look and sound, and how people come to hear of us.',
  },
  {
    name: 'Sales and partners',
    line: "Whom we sell to and work with, each deal's stage, and customer help.",
  },
  {
    name: 'Operations',
    line: 'How the work is planned, supplied and delivered, day to day.',
  },
  {
    name: 'People and culture',
    line: 'Who works here, human or AI, and how we treat and reward each other.',
  },
  {
    name: 'Finance',
    line: 'Where the money comes from and where it goes, grants and loans included.',
  },
  {
    name: 'Legal and compliance',
    line: 'The laws we follow, the policies we publish and the risks we watch.',
  },
  {
    name: 'Technology',
    line: 'The systems and sites we run, and how we keep them secure.',
  },
  {
    name: 'Knowledge and quality',
    line: 'How we record, check and keep what we know and decide.',
  },
];

export interface FolderInfo {
  readonly label: string;
  /** What the folder holds, as the mould's README says it. */
  readonly line: string;
  /** The section its documents sit in unless one names another. */
  readonly section: string | undefined;
}

/**
 * The mould's folders (nwos-workspace-template's README) and the series of the
 * organisation templates, mapped to the sections. A folder not here is still a
 * series — named after the folder — but its documents declare a section or sit
 * under «Without a section».
 */
export const FOLDERS: Readonly<Record<string, FolderInfo>> = {
  canon: {
    label: 'Canon',
    line: 'Foundational documents. Immutable: changing one is a major act.',
    section: 'Strategy and governance',
  },
  decisions: {
    label: 'Decisions',
    line: 'Decision records: what was decided, and why.',
    section: 'Strategy and governance',
  },
  principles: {
    label: 'Principles',
    line: 'What the organisation holds to, and why.',
    section: 'Strategy and governance',
  },
  agents: {
    label: 'Agents',
    line: 'Operational profiles of each digital agent.',
    section: 'People and culture',
  },
  guilds: {
    label: 'Guilds',
    line: 'Team structures and responsibilities.',
    section: 'People and culture',
  },
  missions: {
    label: 'Missions',
    line: 'Active, completed and backlog missions.',
    section: 'Operations',
  },
  protocols: {
    label: 'Protocols',
    line: 'Standard operating procedures.',
    section: 'Operations',
  },
  procedures: {
    label: 'Procedures',
    line: 'How a task is done, step by step.',
    section: 'Operations',
  },
  operations: {
    label: 'Operations',
    line: 'Governance, security and the map of credentials.',
    section: 'Operations',
  },
  reports: {
    label: 'Reports',
    line: 'Daily and weekly reports.',
    section: 'Operations',
  },
  blueprints: {
    label: 'Blueprints',
    line: 'Designs and future architectures.',
    section: 'Technology',
  },
  worlds: {
    label: 'Worlds',
    line: "The organisation's worlds and what describes them.",
    section: 'Products and services',
  },
  opportunities: {
    label: 'Opportunities',
    line: 'Whom the organisation sells to or works with, deal by deal.',
    section: 'Sales and partners',
  },
  legal: {
    label: 'Legal',
    line: 'The laws followed, the policies published and the risks watched.',
    section: 'Legal and compliance',
  },
  standards: {
    label: 'Standards',
    line: 'What an artifact must comply with.',
    section: 'Knowledge and quality',
  },
  debt: {
    label: 'Debt',
    line: 'What is broken or owed, written down.',
    section: 'Knowledge and quality',
  },
};

/** Files at the top of the repository that belong to a section by what they are. */
export const ROOT_FILES: Readonly<Record<string, string>> = {
  governance: 'Strategy and governance',
  standards: 'Knowledge and quality',
  engineering_standards: 'Knowledge and quality',
  changelog: 'Knowledge and quality',
  status: 'Operations',
  contributing: 'People and culture',
  claude: 'Technology',
  design_system_template: 'Brand and marketing',
};

/** The order a reader walks the series in; any other follows, by name. */
const SERIES_ORDER: readonly string[] = [
  'canon',
  'principles',
  'standards',
  'procedures',
  'protocols',
  'decisions',
  'blueprints',
  'missions',
  'operations',
  'reports',
  'agents',
  'guilds',
  'worlds',
];

export const ROOT_LABEL = 'Top of the repository';

export interface ArchiveDoc {
  /** The file's path in the repository. */
  readonly path: string;
  /** The page's address under the archive: `canon/c-001-mission`. */
  readonly slug: string;
  readonly title: string;
  readonly id: string | undefined;
  /** The series' slug (the top folder); empty for a file at the top. */
  readonly series: string;
  readonly status: string | undefined;
  readonly updated: string | undefined;
  readonly version: string | undefined;
  readonly license: string | undefined;
  /** The name of one of the ten sections, or undefined. */
  readonly section: string | undefined;
  readonly book: string | undefined;
  readonly bookOrder: number | undefined;
  /** What the page renders: no header, no comments, no repeated title. */
  readonly markdown: string;
  readonly raw: string;
}

export interface ArchiveSeries {
  readonly slug: string;
  /** The folder's name in the repository. */
  readonly folder: string;
  readonly label: string;
  readonly line: string;
  readonly section: string | undefined;
  readonly docs: readonly ArchiveDoc[];
}

export interface ArchiveRecord {
  readonly href: string;
  readonly title: string;
  readonly docId: string | undefined;
}

export interface ArchiveGroup {
  readonly label: string;
  /** The series' page, when the group is a series. */
  readonly href: string | undefined;
  readonly records: readonly ArchiveRecord[];
}

export interface SectionBlock {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  readonly count: number;
  readonly groups: readonly ArchiveGroup[];
}

export interface ArchiveBook {
  readonly slug: string;
  readonly title: string;
  readonly line: string;
  readonly docs: readonly ArchiveDoc[];
}

export interface Archive {
  readonly community: string;
  readonly name: string;
  readonly source: RepoSource;
  /** The README: the home's text, its lead and its raw file. */
  readonly readme: { readonly path: string; readonly raw: string } | undefined;
  readonly lead: string;
  readonly docs: readonly ArchiveDoc[];
  readonly series: readonly ArchiveSeries[];
  readonly books: readonly ArchiveBook[];
  readonly sections: readonly SectionBlock[];
  readonly unplaced: readonly ArchiveGroup[];
  readonly unplacedCount: number;
  readonly total: number;
}

export type ArchivePageKind = 'document' | 'series' | 'book';

export interface ArchivePageRef {
  readonly slug: string;
  readonly kind: ArchivePageKind;
}

// ── Reading one file ─────────────────────────────────────────────────────────

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const COMMENTS = /^\s*<!--[\s\S]*?-->\s*/;
const H1 = /^\s*#\s+(.+?)\s*#*[ \t]*(?:\r?\n|$)/;

/** The header's plain `key: value` pairs, keys in lower case; lists and maps are left out. */
export function frontMatter(raw: string): {
  readonly meta: Readonly<Record<string, string>>;
  readonly body: string;
} {
  const found = FRONTMATTER.exec(raw);
  if (found === null) return { meta: {}, body: raw.replace(/^\uFEFF/, '') };
  let data: unknown;
  try {
    data = parse(found[1] as string);
  } catch {
    data = undefined;
  }
  const meta: Record<string, string> = {};
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'string' || typeof value === 'number') {
        const text = String(value).trim();
        if (text !== '') meta[key.toLowerCase()] = text;
      }
    }
  }
  return { meta, body: raw.slice(found[0].length) };
}

/** A heading's text as plain words. */
function plainTitle(title: string): string {
  return title.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
}

/** The mould's own header line: `> Status: **Foundational** | …`. */
export function headerStatus(markdown: string): string | undefined {
  return /^>\s*Status:\s*\**([^*|\n]+?)\**\s*(?:\||$)/im.exec(markdown)?.[1]?.trim();
}

/** A file's text → its header, its title and the markdown the page renders. */
export function readFile(raw: string): {
  readonly meta: Readonly<Record<string, string>>;
  readonly heading: string | undefined;
  readonly markdown: string;
} {
  const { meta, body } = frontMatter(raw);
  let text = body;
  while (COMMENTS.test(text)) text = text.replace(COMMENTS, '');
  text = text.replace(/^\s+/, '');
  const found = H1.exec(text);
  return {
    meta,
    heading: found === null ? undefined : plainTitle(found[1] as string),
    markdown: found === null ? text : text.slice(found[0].length).replace(/^\s+/, ''),
  };
}

/** The first paragraph of a text, as plain words: the home's lead. */
export function leadOf(markdown: string): string {
  for (const block of markdown.split(/\r?\n[ \t]*\r?\n/)) {
    const text = block.trim();
    if (text === '' || /^(?:#|```|~~~|\||[-*_]{3,}\s*$|[-*+]\s|\d+[.)]\s|<)/.test(text)) continue;
    const words = text
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*>\s?/, '').trim())
      .join(' ');
    const plain = plainTitle(words.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'));
    if (plain !== '') return plain;
  }
  return '';
}

/** Whether a path is the mould's template: a file or folder named with a leading `_`. */
export function isTemplate(path: string): boolean {
  return path.split('/').some((part) => part.startsWith('_'));
}

/** One segment of an address: lower case, only what an address holds. */
export function segmentOf(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '');
  return clean === '' ? 'x' : clean;
}

function unique(slug: string, taken: Set<string>): string {
  let out = slug;
  for (let n = 2; taken.has(out); n++) out = `${slug}-${n}`;
  taken.add(out);
  return out;
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });

function labelOf(slug: string): string {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The id of a section's block on the home: its name as a slug. */
export function sectionId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const sectionNamed = (name: string | undefined): string | undefined =>
  SECTIONS.find((section) => section.name.toLowerCase() === name?.toLowerCase())?.name;

/** The archive's address of a page (`slug` empty: the home). */
export function pageHref(community: string, slug: string): string {
  return `/es/communities/${community}/archivo/${slug === '' ? '' : `${slug}/`}`;
}

/** Where a file of the repository is in the forge. */
export function forgeFile(source: RepoSource, path: string): string {
  return `${source.forge}/${source.repo}/src/branch/${source.ref}/${encodeURI(path)}`;
}

// ── Building the archive ─────────────────────────────────────────────────────

export interface ArchiveInput {
  readonly community: string;
  readonly name: string;
  readonly source: RepoSource;
  readonly files: readonly RepoFile[];
}

function rankOf(slug: string): number {
  const at = SERIES_ORDER.indexOf(slug);
  return at === -1 ? SERIES_ORDER.length : at;
}

const BY_ID = (a: ArchiveDoc, b: ArchiveDoc): number =>
  byName(a.id ?? a.title, b.id ?? b.title) || byName(a.path, b.path);

function groupsOf(
  community: string,
  docs: readonly ArchiveDoc[],
  series: ReadonlyMap<string, ArchiveSeries>,
): ArchiveGroup[] {
  const by = new Map<string, ArchiveDoc[]>();
  for (const doc of docs) by.set(doc.series, [...(by.get(doc.series) ?? []), doc]);
  return [...by.entries()]
    .sort(([a], [b]) =>
      a === '' || b === ''
        ? Number(a === '') - Number(b === '')
        : rankOf(a) - rankOf(b) || byName(a, b),
    )
    .map(([slug, list]) => ({
      label: slug === '' ? ROOT_LABEL : (series.get(slug)?.label ?? slug),
      href: slug === '' ? undefined : pageHref(community, slug),
      records: [...list].sort(BY_ID).map((doc) => ({
        href: pageHref(community, doc.slug),
        title: doc.title,
        docId: doc.id,
      })),
    }));
}

/** The community's archive from the files of its repository. */
export function buildArchive(input: ArchiveInput): Archive {
  const { community, name, source } = input;
  const files = [...input.files]
    .filter((file) => /\.md$/i.test(file.path) && !isTemplate(file.path))
    .sort((a, b) => byName(a.path, b.path));
  const readmeFile = files.find((file) => /^readme\.md$/i.test(file.path));
  const taken = new Set<string>(['home', 'search-index.json']);

  const tops = [
    ...new Set(
      files
        .filter((file) => file.path.includes('/'))
        .map((file) => file.path.split('/')[0] as string),
    ),
  ];
  const seriesSlugs = new Map<string, string>();
  for (const top of tops.sort(byName)) seriesSlugs.set(top, unique(routeOf(segmentOf(top)), taken));

  const docs: ArchiveDoc[] = [];
  for (const file of files) {
    if (file === readmeFile) continue;
    const parts = file.path.split('/');
    const base = (parts.pop() as string).replace(/\.md$/i, '');
    const top = parts.length > 0 ? (parts[0] as string) : undefined;
    const series = top === undefined ? '' : (seriesSlugs.get(top) as string);
    const { meta, heading, markdown } = readFile(file.raw);
    const folder = top === undefined ? undefined : FOLDERS[top.toLowerCase()];
    const order = Number(meta['book_order']);
    docs.push({
      path: file.path,
      slug: unique(routeOf([...parts.map(segmentOf), segmentOf(base)].join('/')), taken),
      title: meta['title'] ?? heading ?? base,
      id: meta['id'] ?? /^([A-Z]+-\d+)\b/.exec(base)?.[1],
      series,
      status: meta['status'] ?? headerStatus(markdown) ?? headerStatus(file.raw),
      updated: meta['updated']?.slice(0, 10),
      version: meta['version'],
      license: meta['license'],
      section:
        sectionNamed(meta['section']) ??
        (top === undefined
          ? sectionNamed(ROOT_FILES[base.toLowerCase()])
          : sectionNamed(folder?.section)),
      book: meta['book'],
      bookOrder: Number.isFinite(order) && meta['book_order'] !== undefined ? order : undefined,
      markdown,
      raw: file.raw,
    });
  }

  const series = new Map<string, ArchiveSeries>();
  for (const [top, slug] of seriesSlugs) {
    const folder = FOLDERS[top.toLowerCase()];
    series.set(slug, {
      slug,
      folder: top,
      label: folder?.label ?? labelOf(top),
      line: folder?.line ?? `The documents kept in ${top}/.`,
      section: sectionNamed(folder?.section),
      docs: docs.filter((doc) => doc.series === slug).sort(BY_ID),
    });
  }

  const books: ArchiveBook[] = [];
  const canon = docs.filter((doc) => /^canon\/C-\d+/i.test(doc.path)).sort(BY_ID);
  if (canon.length > 0) {
    books.push({
      slug: unique('canon-book', taken),
      title: 'Canon',
      line: 'What the organisation holds to: its foundational documents, read end to end.',
      docs: canon,
    });
  }
  const named = new Map<string, ArchiveDoc[]>();
  for (const doc of docs) {
    if (doc.book !== undefined) named.set(doc.book, [...(named.get(doc.book) ?? []), doc]);
  }
  for (const [key, list] of [...named.entries()].sort(([a], [b]) => byName(a, b))) {
    books.push({
      slug: unique(`${segmentOf(key)}-book`, taken),
      title: labelOf(key),
      line: `The documents that name themselves part of ${key}, read end to end.`,
      docs: [...list].sort(
        (a, b) => (a.bookOrder ?? Infinity) - (b.bookOrder ?? Infinity) || byName(a.path, b.path),
      ),
    });
  }

  const sections: SectionBlock[] = SECTIONS.map((section) => {
    const mine = docs.filter((doc) => doc.section === section.name);
    return {
      id: sectionId(section.name),
      name: section.name,
      line: section.line,
      count: mine.length,
      groups: groupsOf(community, mine, series),
    };
  });
  const rest = docs.filter((doc) => doc.section === undefined);

  const readme =
    readmeFile === undefined ? undefined : { path: readmeFile.path, raw: readmeFile.raw };
  return {
    community,
    name,
    source,
    readme,
    lead: readmeFile === undefined ? '' : leadOf(readFile(readmeFile.raw).markdown),
    docs,
    series: [...series.values()].sort(
      (a, b) => rankOf(a.slug) - rankOf(b.slug) || byName(a.slug, b.slug),
    ),
    books,
    sections,
    unplaced: groupsOf(community, rest, series),
    unplacedCount: rest.length,
    total: docs.length,
  };
}

/** Every page of the archive but its home, for the build's routes. */
export function archivePages(archive: Archive): readonly ArchivePageRef[] {
  return [
    ...archive.docs.map((doc) => ({ slug: doc.slug, kind: 'document' as const })),
    ...archive.series.map((series) => ({ slug: series.slug, kind: 'series' as const })),
    ...archive.books.map((book) => ({ slug: book.slug, kind: 'book' as const })),
  ];
}

// ── Links inside a text ──────────────────────────────────────────────────────

function splitTail(href: string): { path: string; tail: string } {
  const at = href.search(/[?#]/);
  return at === -1 ? { path: href, tail: '' } : { path: href.slice(0, at), tail: href.slice(at) };
}

function anchorOf(tail: string): string {
  const at = tail.indexOf('#');
  return at === -1 ? '' : tail.slice(at);
}

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/**
 * Where a link written in a document opens: the platform's page when the file
 * is one of the archive's (or its home, or a series' folder), the same file in
 * the forge when it is not, the address itself for anything else (a new tab).
 * Never GitHub: the repository is the forge's.
 */
export function resolveDocLink(archive: Archive, href: string, from: string): Link {
  if (/^(?:mailto|tel):/i.test(href) || href.startsWith('#')) return { href, external: false };
  const hub =
    /^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)(?:\/(?:blob|tree)\/([^/?#]+)\/([^?#]*))?/i.exec(
      href,
    );
  if (hub !== null) {
    // GitHub never: the same repository, branch and file live in the forge.
    const [, owner, repo, ref, path] = hub;
    const tail = ref === undefined ? '' : `/src/branch/${ref}/${path ?? ''}`;
    return { href: `${archive.source.forge}/${owner}/${repo}${tail}`, external: true };
  }
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return { href, external: true };
  const { path, tail } = splitTail(href);
  const base = from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : '';
  const target = joinPath(href.startsWith('/') ? '' : base, decoded(path));
  if (target === undefined) return { href: forgeFile(archive.source, ''), external: true };
  if (target === '' || (archive.readme !== undefined && target === archive.readme.path)) {
    return { href: `${pageHref(archive.community, '')}${anchorOf(tail)}`, external: false };
  }
  const doc = archive.docs.find((entry) => entry.path === target);
  if (doc !== undefined) {
    return { href: `${pageHref(archive.community, doc.slug)}${anchorOf(tail)}`, external: false };
  }
  const folder = archive.series.find((entry) =>
    entry.docs.some((d) => d.path.startsWith(`${target}/`)),
  );
  if (folder !== undefined && !target.includes('/')) {
    return { href: pageHref(archive.community, folder.slug), external: false };
  }
  return { href: forgeFile(archive.source, target), external: true };
}

// ── Composed text twins ──────────────────────────────────────────────────────

/** `## x` → `### x`, outside code fences; a level never goes past six. */
export function demoteHeadings(markdown: string, by: number): string {
  let fence = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (/^ {0,3}(?:```|~~~)/.test(line)) fence = !fence;
      if (fence) return line;
      return line.replace(
        /^(#{1,6})(\s)/,
        (_all, marks: string, space: string) =>
          `${'#'.repeat(Math.min(6, marks.length + by))}${space}`,
      );
    })
    .join('\n');
}

/** The text a series page's `.md` twin holds: its line and the list of its documents. */
export function seriesMarkdown(archive: Archive, series: ArchiveSeries): string {
  const rows = series.docs.map(
    (doc) =>
      `- [${doc.title}](${pageHref(archive.community, doc.slug)})${doc.id ? ` — ${doc.id}` : ''}`,
  );
  return `# ${series.label}\n\n${series.line}\n\n${rows.join('\n')}\n`;
}

/** The text a book's `.md` twin holds: its chapters, one after the other. */
export function bookMarkdown(book: ArchiveBook): string {
  const chapters = book.docs.map((doc) => `## ${doc.title}\n\n${demoteHeadings(doc.markdown, 1)}`);
  return `# ${book.title}\n\n${book.line}\n\n${chapters.join('\n\n')}\n`;
}

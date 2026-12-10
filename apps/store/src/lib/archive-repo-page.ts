/**
 * The pages of a community's archive (story C1): which page an address is, its
 * path from the home, its text twin, the search index, and the strips the
 * archive's design draws around them — the wayfinder and the document toolbar.
 * The data is lib/archive-repo.ts's; the drawing is components/archive/
 * RepoPage.astro. Everything here is pure, so it is tested.
 */
import {
  bookMarkdown,
  pageHref,
  seriesMarkdown,
  type Archive,
  type ArchiveBook,
  type ArchiveDoc,
  type ArchiveSeries,
  type RepoFile,
  type RepoSource,
} from './archive-repo';

// ── Which files a community's archive is made of ─────────────────────────────

export interface RepoTree {
  readonly source: RepoSource;
  readonly files: readonly RepoFile[];
}

const SOURCE_FILE = /\/archive-repo\/([a-z0-9][a-z0-9-]*)\/source\.json$/;
const TEXT_FILE = /\/archive-repo\/([a-z0-9][a-z0-9-]*)\/files\/(.+\.md)$/i;

function sourceOf(value: unknown): RepoSource | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { forge, repo, ref } = value as Record<string, unknown>;
  if (typeof forge !== 'string' || typeof repo !== 'string' || typeof ref !== 'string') {
    return undefined;
  }
  return { forge: forge.replace(/\/+$/, ''), repo, ref };
}

/** What `fetch-archive-reader.mjs` and the snapshot write, by community: the files' keys → the trees. */
export function repoTreesFrom(
  sources: Readonly<Record<string, unknown>>,
  texts: Readonly<Record<string, string>>,
): ReadonlyMap<string, RepoTree> {
  const trees = new Map<string, RepoTree>();
  for (const [key, value] of Object.entries(sources)) {
    const community = SOURCE_FILE.exec(key)?.[1];
    const source = sourceOf(value);
    if (community === undefined || source === undefined) continue;
    const files: RepoFile[] = [];
    for (const [path, raw] of Object.entries(texts)) {
      const found = TEXT_FILE.exec(path);
      if (found !== null && found[1] === community) files.push({ path: found[2] as string, raw });
    }
    if (files.length > 0) trees.set(community, { source, files });
  }
  return trees;
}

/** The community's files among the fetched ones and the snapshot (the snapshot alone when forced). */
export function pickRepo(
  community: string,
  forced: boolean,
  real: ReadonlyMap<string, RepoTree>,
  fixture: ReadonlyMap<string, RepoTree>,
): RepoTree | undefined {
  return (forced ? undefined : real.get(community)) ?? fixture.get(community);
}

/** The communities with files, by id. */
export function repoCommunities(
  forced: boolean,
  real: ReadonlyMap<string, RepoTree>,
  fixture: ReadonlyMap<string, RepoTree>,
): readonly string[] {
  return [...new Set([...fixture.keys(), ...(forced ? [] : real.keys())])].sort();
}

// ── A page of the archive ────────────────────────────────────────────────────

export type ArchivePage =
  | { readonly kind: 'home' }
  | { readonly kind: 'document'; readonly doc: ArchiveDoc }
  | { readonly kind: 'series'; readonly series: ArchiveSeries }
  | { readonly kind: 'book'; readonly book: ArchiveBook };

/** The page at an address under the archive (`''` is the home), or undefined. */
export function pageAt(archive: Archive, slug: string): ArchivePage | undefined {
  if (slug === '') return { kind: 'home' };
  const doc = archive.docs.find((entry) => entry.slug === slug);
  if (doc !== undefined) return { kind: 'document', doc };
  const series = archive.series.find((entry) => entry.slug === slug);
  if (series !== undefined) return { kind: 'series', series };
  const book = archive.books.find((entry) => entry.slug === slug);
  return book === undefined ? undefined : { kind: 'book', book };
}

export interface Crumb {
  readonly label: string;
  readonly href: string;
}

/** The path from the archive's home to a page: the home, the section, the series, the page. */
export function trailOf(archive: Archive, page: ArchivePage): readonly Crumb[] {
  const home: Crumb = { label: archive.name, href: pageHref(archive.community, '') };
  if (page.kind === 'home') return [home];
  if (page.kind === 'book') {
    return [home, { label: page.book.title, href: pageHref(archive.community, page.book.slug) }];
  }
  if (page.kind === 'series') {
    return [
      home,
      ...(page.series.section === undefined
        ? []
        : [{ label: page.series.section, href: sectionHref(archive, page.series.section) }]),
      { label: page.series.label, href: pageHref(archive.community, page.series.slug) },
    ];
  }
  const { doc } = page;
  const series = archive.series.find((entry) => entry.slug === doc.series);
  return [
    home,
    ...(doc.section === undefined
      ? []
      : [{ label: doc.section, href: sectionHref(archive, doc.section) }]),
    ...(series === undefined
      ? []
      : [{ label: series.label, href: pageHref(archive.community, series.slug) }]),
    { label: doc.id ?? doc.title, href: pageHref(archive.community, doc.slug) },
  ];
}

function sectionHref(archive: Archive, section: string): string {
  const id = archive.sections.find((entry) => entry.name === section)?.id ?? '';
  return `${pageHref(archive.community, '')}#${id}`;
}

/** The page's title. */
export function titleOf(archive: Archive, page: ArchivePage): string {
  if (page.kind === 'document') return page.doc.title;
  if (page.kind === 'series') return page.series.label;
  if (page.kind === 'book') return page.book.title;
  return archive.name;
}

/** The `.md` file behind a page: its twin's text and the name it is downloaded as. */
export function twinOf(
  archive: Archive,
  page: ArchivePage,
): { readonly text: string; readonly file: string } {
  if (page.kind === 'document') {
    return { text: page.doc.raw, file: page.doc.path.split('/').pop() as string };
  }
  if (page.kind === 'series') {
    return { text: seriesMarkdown(archive, page.series), file: `${page.series.slug}.md` };
  }
  if (page.kind === 'book') {
    return { text: bookMarkdown(page.book), file: `${page.book.slug}.md` };
  }
  return { text: archive.readme?.raw ?? `# ${archive.name}\n`, file: 'README.md' };
}

/** Where a page's `.md` twin is served: next to the page, with the extension (the home is `home.md`). */
export function twinHref(archive: Archive, page: ArchivePage): string {
  const slug =
    page.kind === 'document'
      ? page.doc.slug
      : page.kind === 'series'
        ? page.series.slug
        : page.kind === 'book'
          ? page.book.slug
          : 'home';
  return `${pageHref(archive.community, '')}${slug}.md`;
}

/** The file in the repository the page is read from, when it has one. */
export function sourcePath(archive: Archive, page: ArchivePage): string | undefined {
  if (page.kind === 'document') return page.doc.path;
  if (page.kind === 'series') return `${page.series.folder}/`;
  if (page.kind === 'book') {
    const folders = new Set(page.book.docs.map((doc) => doc.path.replace(/[^/]*$/, '')));
    const [only] = folders;
    return folders.size === 1 && only !== '' ? only : undefined;
  }
  return archive.readme?.path;
}

// ── Search ───────────────────────────────────────────────────────────────────

export interface SearchEntry {
  /** The page's address in the platform. */
  readonly u: string;
  readonly t: string;
  readonly i: string;
  /** The page's words, as plain text. */
  readonly x: string;
}

/** A markdown text → its words: no marks, no code fences, links as their text. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/^\s*(?:```|~~~)[\s\S]*?^\s*(?:```|~~~)\s*$/gm, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#|~]/g, ' ')
    .replace(/\{\{|\}\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** What the community's search reads: one entry per document and per series. */
export function searchIndexOf(archive: Archive): readonly SearchEntry[] {
  return [
    ...archive.docs.map((doc) => ({
      u: pageHref(archive.community, doc.slug),
      t: doc.title,
      i: doc.id ?? '',
      x: plainText(doc.markdown),
    })),
    ...archive.series.map((series) => ({
      u: pageHref(archive.community, series.slug),
      t: series.label,
      i: '',
      x: series.line,
    })),
  ];
}

// ── The wayfinder strip and the compass ──────────────────────────────────────

/** Replace until nothing is left to match: removals cannot knit a new match together. */
const dropAll = (text: string, re: RegExp, by = ''): string => {
  let out = text;
  for (let prev = ''; prev !== out;) {
    prev = out;
    out = out.replace(re, by);
  }
  return out;
};

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const DEPTHS = ['The archive', 'A series', 'A document'] as const;

/**
 * The strip under the bar, as numinia.org's own wayfinder draws it (same markup,
 * so its CSS reaches it): the crumbs from the archive's home, the depth bars
 * (home, series, document), and the compass back to the home.
 */
export function wayfinderOf(
  archive: Archive,
  page: ArchivePage,
  scope: Readonly<Record<string, string>>,
): string {
  // The attribute the archive's build gives the strip's elements (see scopeOf).
  const CID = Object.keys(scope).join(' ');
  const trail = trailOf(archive, page);
  const depth = page.kind === 'home' ? 0 : page.kind === 'document' ? 2 : 1;
  const crumbs = trail
    .map((crumb) => `<a href="${escapeHtml(crumb.href)}" ${CID}>${escapeHtml(crumb.label)}</a>`)
    .join(`<span ${CID}>/</span>`);
  const bars = DEPTHS.map(
    (title, at) => `<span${at === depth ? ' class="on"' : ''} title="${title}" ${CID}></span>`,
  ).join('');
  const rings = [38, 26, 14]
    .map(
      (r, at) =>
        `<circle cx="42" cy="42" r="${r}"${at === depth ? ' class="on"' : ''} ${CID}></circle>`,
    )
    .join('');
  return (
    `<div class="wf" ${CID}><div class="wf-in" ${CID}>` +
    `<nav class="crumbs" aria-label="Where you are in the archive" ${CID}>${crumbs}</nav>` +
    `<div class="wf-depth" aria-hidden="true" ${CID}>${bars}</div></div></div>` +
    `<a class="compass" href="${escapeHtml(pageHref(archive.community, ''))}" ` +
    `aria-label="Back to the archive home" title="${DEPTHS[depth]} — open the archive home" ${CID}>` +
    `<svg width="64" height="64" viewBox="0 0 84 84" aria-hidden="true" ${CID}>${rings}</svg></a>`
  );
}

// ── The home's scoped styles ─────────────────────────────────────────────────

const SCOPE_HASH = /data-astro-cid-([a-z0-9]+)/;

/**
 * The attribute numinia.org's build puts on every element of its home so the
 * home's own styles (the pills, the book cards, the sections) reach them: read
 * off the built home, as a different build writes a different hash. Empty
 * when the page carries none.
 */
export function scopeOf(homeHtml: string): Readonly<Record<string, string>> {
  const found = SCOPE_HASH.exec(homeHtml)?.[1];
  return found === undefined ? {} : { [`data-astro-cid-${found}`]: '' };
}

// ── The document toolbar ─────────────────────────────────────────────────────

/** The toolbar of a built page of the archive (Listen, Copy, Download, the source button, its script), or undefined. */
export function toolbarChunk(html: string): string | undefined {
  const start = html.indexOf('<div class="doc-toolbar');
  if (start === -1) return undefined;
  const script = html.indexOf('<script type="module">', start);
  if (script === -1) return undefined;
  const end = html.indexOf('</script>', script);
  return end === -1 ? undefined : html.slice(start, end + '</script>'.length);
}

export interface ToolbarFor {
  /** Where the page's `.md` twin is served. */
  readonly mdUrl: string;
  /** The name the file is downloaded as. */
  readonly file: string;
  /** The file in the forge, when the page has one. */
  readonly forgeUrl: string | undefined;
}

/**
 * The transplanted toolbar's markup, pointed at this page: its twin to copy and
 * download, its file in the forge (the button goes when there is none), and a
 * `data-metric` on every control.
 */
export function toolbarFor(chunk: string, to: ToolbarFor): string {
  const file = escapeHtml(to.file);
  let out = dropAll(chunk, /<!--[\s\S]*?-->/g)
    .replace(/data-md-url="[^"]*"/, `data-md-url="${escapeHtml(to.mdUrl)}"`)
    .replace(
      /<a href="[^"]*" download="[^"]*"([^>]*?) aria-label="[^"]*"/,
      `<a href="${escapeHtml(to.mdUrl)}" download="${file}"$1 aria-label="Download ${file}" data-metric="archive-doc-download"`,
    )
    .replace(
      /<button type="button" class="copy-md /,
      '<button type="button" data-metric="archive-doc-copy" class="copy-md ',
    )
    .replace(
      /<button type="button" class="(sp-[^"]*)"/g,
      '<button type="button" data-metric="archive-doc-listen" class="$1"',
    );
  out = out.replace(
    /<a href="[^"]*" target="_blank"([^>]*?)data-metric="archive-doc-source"/,
    to.forgeUrl === undefined
      ? '<a hidden target="_blank"$1data-metric="archive-doc-source"'
      : `<a href="${escapeHtml(to.forgeUrl)}" target="_blank"$1data-metric="archive-doc-source"`,
  );
  return to.forgeUrl === undefined ? out.replace(/<a hidden [^>]*>[\s\S]*?<\/a>/, '') : out;
}

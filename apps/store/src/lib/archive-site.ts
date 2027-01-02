/**
 * numinia.org inside the platform (2026-12-04): the archive's own built pages,
 * moved in, not re-rendered.
 *
 * scripts/archive-transplant.mjs copies the archive's build (every page's
 * `<main>`, the `.md` twin of each, the stylesheets, scripts, icons, search
 * index…) into apps/store/.lore/archive-reader/<community>/ (a small CC0
 * snapshot is committed in fixtures/archive-reader/). Every address in those
 * files is the archive's own, root-absolute (`/core`, `/_astro/x.js`,
 * `/icons.svg#i-copy`, `/principles.md`). This module says where each lands
 * in the platform and rewrites a page's HTML so nothing leaves:
 *
 *   page            /es/communities/<id>/archivo/<slug>/
 *   .md twin        /es/communities/<id>/archivo/<slug>.md
 *   static files    /archivo-assets/<id>/<path>   (scripts, icons, pagefind…)
 *   stylesheets     /archivo-assets/<id>/suma/<name>.css  (scoped: archive-css.ts)
 *   role-playing manual → the Codex, which already has that book
 *   files of the archive's repository on GitHub → the same file in the forge
 *   anything the archive does not hold → numinia.org, in a new tab
 *
 * Pure functions: the build's integration (scripts/archive-statics.mjs) and the
 * prerendered pages share them.
 */
import { MAIN_ID, scopedName } from './archive-names';
import { CODEX_HOME, isManual, routeOf, slugOf } from './archive-reader';
import { styleToData } from './style-data';

/** The forge the archive's files live in, when the environment says nothing. */
export const FORGE_DEFAULT = 'http://127.0.0.1:3300';

/** The forge's origin: ARCHIVE_FORGE_URL when it is an http(s) origin, else the local one. */
export function forgeOrigin(value: string | undefined): string {
  const clean = (value ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^/\s]+$/.test(clean) ? clean : FORGE_DEFAULT;
}

export interface SitePage {
  /** The archive's address: `/`, `/core`, `/principles/pri-001-…`. */
  readonly path: string;
  readonly kind: string;
  readonly title: string;
  readonly fullTitle: string;
  readonly description: string;
  /** The file holding the page's `<main>`, relative to the transplant's folder. */
  readonly file: string;
  /** Stylesheets the page links, as the archive writes them (`/_astro/Layout.x.css`). */
  readonly stylesheets: readonly string[];
  /** The archive's inline `<style>` blocks of the page, saved as `styles/<hash>.css`. */
  readonly inlineStyles: readonly string[];
  /** The file holding the page's wayfinder (the strip under the bar and the compass), when it has one. */
  readonly wayfinder: string | undefined;
}

export interface ArchiveSite {
  readonly community: string;
  /** The archive's own address, without a trailing slash. */
  readonly origin: string;
  readonly repo: string;
  readonly ref: string;
  readonly forge: string;
  /** Pages by the archive's address; the manual's chapters are not here (the Codex has them). */
  readonly pages: ReadonlyMap<string, SitePage>;
  /** Old address → where it stands now (the archive's own redirects). */
  readonly redirects: ReadonlyMap<string, string>;
  /** The `.md` twins by file name (`home.md`, `core.md`). */
  readonly twins: ReadonlySet<string>;
}

export interface SiteLink {
  readonly href: string;
  /** The address leaves the platform: it opens in a new tab. */
  readonly external: boolean;
  /** The archive holds it (a page, a twin, a file, the manual); false for a guess. */
  readonly known: boolean;
}

type Raw = Record<string, unknown>;
const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;
const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

/** The transplant's manifest → the site; anything malformed is null. */
export function siteFrom(community: string, manifest: unknown, forge: string): ArchiveSite | null {
  if (!isRaw(manifest) || !isRaw(manifest['about']) || !Array.isArray(manifest['pages']))
    return null;
  const about = manifest['about'];
  const repo = str(about['repo']);
  const ref = str(about['ref']);
  const origin = str(about['site']);
  if (repo === undefined || ref === undefined || origin === undefined) return null;
  const pages = new Map<string, SitePage>();
  const twins = new Set<string>();
  for (const row of manifest['pages']) {
    if (!isRaw(row)) return null;
    const path = str(row['path']);
    const file = str(row['file']);
    if (path === undefined || !path.startsWith('/') || file === undefined) return null;
    const md = str(row['md']);
    if (md !== undefined) twins.add(md.replace(/^md\//, ''));
    if (isManual(slugOf(path))) continue;
    const title = str(row['title']) ?? path;
    pages.set(path, {
      path,
      kind: str(row['kind']) ?? 'document',
      title,
      fullTitle: str(row['fullTitle']) ?? title,
      description: str(row['description']) ?? '',
      file,
      stylesheets: strings(row['stylesheets']),
      inlineStyles: strings(row['inlineStyles']),
      wayfinder: str(row['wayfinder']),
    });
  }
  if (!pages.has('/')) return null;
  const redirects = new Map<string, string>();
  for (const row of Array.isArray(manifest['redirects']) ? manifest['redirects'] : []) {
    if (!isRaw(row)) continue;
    const from = str(row['from']);
    const to = str(row['to']);
    if (from !== undefined && to !== undefined) redirects.set(from, to);
  }
  return {
    community,
    origin: origin.replace(/\/+$/, ''),
    repo,
    ref,
    forge,
    pages,
    redirects,
    twins,
  };
}

/** The address a page has in the platform. */
export function pageUrl(site: ArchiveSite, path: string): string {
  const slug = slugOf(path);
  return `/es/communities/${site.community}/archivo/${slug === '' ? '' : `${routeOf(slug)}/`}`;
}

/** Where a static file of the archive is served: `_astro/x.js`, `icons.svg`, `pagefind/pagefind.js`. */
export function assetUrl(site: ArchiveSite, file: string): string {
  return `/archivo-assets/${site.community}/${file.replace(/^\/+/, '')}`;
}

/** Where a page's `.md` twin is served: next to the page, with the extension. */
export function twinUrl(site: ArchiveSite, file: string): string {
  return `/es/communities/${site.community}/archivo/${file.replace(/^\/+/, '')}`;
}

/** Where a page's stylesheets are served, scoped (archive-css.ts), in the order the page links them. */
export function stylesheetsOf(site: ArchiveSite, page: SitePage): readonly string[] {
  return [...page.stylesheets, ...page.inlineStyles].map((source) =>
    assetUrl(site, `suma/${scopedName(source)}`),
  );
}

/** Whether an address is a file the archive serves, not a page: a folder of statics or a known extension. */
const FILE_EXT =
  /\.(?:css|js|mjs|json|txt|csv|zip|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|xml|pdf|html|webmanifest)$/i;
const FILE_DIR = /^\/(?:_astro|pagefind|design|partners|sales|llms)\//;

/** An address of the archive's own site, without the `#fragment` or `?query`, → where it opens. */
function viaPath(site: ArchiveSite, path: string, tail: string): SiteLink {
  const clean = path.replace(/\/+$/, '') === '' ? '/' : path.replace(/\/+$/, '');
  if (isManual(slugOf(clean))) return { href: CODEX_HOME, external: false, known: true };
  const resolved = site.redirects.get(clean) ?? site.redirects.get(`${clean}/`) ?? clean;
  if (resolved.endsWith('.md')) {
    const file = resolved.replace(/^\/+/, '');
    if (site.twins.has(file)) return { href: twinUrl(site, file), external: false, known: true };
  }
  if (site.pages.has(resolved)) {
    return { href: `${pageUrl(site, resolved)}${tail}`, external: false, known: true };
  }
  if (FILE_DIR.test(clean) || FILE_EXT.test(clean)) {
    return { href: `${assetUrl(site, clean)}${tail}`, external: false, known: true };
  }
  return { href: `${site.origin}${path}${tail}`, external: true, known: false };
}

function splitTail(href: string): { path: string; tail: string } {
  const at = href.search(/[?#]/);
  return at === -1 ? { path: href, tail: '' } : { path: href.slice(0, at), tail: href.slice(at) };
}

/** A GitHub address of the archive's repository → the same thing in the forge. */
function viaGithub(site: ArchiveSite, rest: string): SiteLink {
  const base = `${site.forge}/${site.repo}`;
  const found = /^\/(blob|tree|raw|commits)\/([^/]+)(\/.*)?$/.exec(rest);
  if (found === null) return { href: base, external: true, known: true };
  const [, kind, ref, path = ''] = found;
  const place = kind === 'blob' || kind === 'tree' ? 'src' : kind === 'raw' ? 'raw' : 'commits';
  return { href: `${base}/${place}/branch/${ref as string}${path}`, external: true, known: true };
}

/** Where a link written in the archive's pages opens in the platform. */
export function linkOf(site: ArchiveSite, href: string): SiteLink {
  if (href.startsWith('#') || /^(?:mailto|tel|javascript|data|blob):/i.test(href)) {
    return { href, external: false, known: false };
  }
  const github = `https://github.com/${site.repo}`;
  if (href === github || href.startsWith(`${github}/`) || href.startsWith(`${github}?`)) {
    return viaGithub(site, href.slice(github.length));
  }
  if (href === site.origin) return viaPath(site, '/', '');
  if (href.startsWith(`${site.origin}/`)) {
    const { path, tail } = splitTail(href.slice(site.origin.length));
    return viaPath(site, path, tail);
  }
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return { href, external: true, known: false };
  if (!href.startsWith('/')) return { href, external: false, known: false };
  const { path, tail } = splitTail(href);
  return viaPath(site, path, tail);
}

const URL_ATTRS = 'href|src|data-md-url|data-book|action|poster';
const TAG = /<[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;
const ATTR = new RegExp(`(\\s)(${URL_ATTRS})=("([^"]*)"|'([^']*)')`, 'g');
const BLOCKS = /(<script\b[\s\S]*?<\/script\b[^>]*>|<style\b[\s\S]*?<\/style\b[^>]*>)/gi;

function rewriteTag(site: ArchiveSite, rawTag: string): string {
  let leaves = false;
  // The policy refuses a style attribute: its declarations travel as data-style.
  const tag = styleToData(rawTag);
  const out = tag.replace(ATTR, (_all, space: string, name: string, quoted: string) => {
    const value = quoted.slice(1, -1);
    const link = linkOf(site, value);
    if (name === 'href' && link.external) leaves = true;
    return `${space}${name}="${link.href}"`;
  });
  const anchor = /^<a[\s>]/i.test(tag);
  if (/^<use[\s>]/i.test(tag)) return out.replace('#i-github-logo', '#i-git-branch');
  if (!anchor) return out;
  const named = forgeButton(out);
  if (!leaves || /\starget=/i.test(named)) return named;
  return named.replace(/\s*\/?>$/, ' target="_blank" rel="noopener noreferrer">');
}

/** What the document toolbar's source button says on numinia.org: GitHub's mark and name. */
const GITHUB_TIP = /\sdata-tip="See the original on GitHub"/;
const GITHUB_LABEL = /\saria-label="Open [^"]*"/;

/** The source button of a page's toolbar → the forge's: its words, and a metric id. */
function forgeButton(tag: string): string {
  if (!GITHUB_TIP.test(tag)) return tag;
  return tag
    .replace(GITHUB_TIP, ' data-tip="View in the forge" data-metric="archive-doc-source"')
    .replace(GITHUB_LABEL, ' aria-label="View in the forge"');
}

const QUOTED_PATH = /(["'`])(\/[A-Za-z0-9_./-]+)\1/g;

/** A script written in the page: the addresses it names (`"/agents/ursa"`) go where the page's links go. */
function rewriteScript(site: ArchiveSite, block: string): string {
  const open = /^<script\b[^>]*>/i.exec(block)?.[0] ?? '';
  const head = rewriteTag(site, open);
  const body = block.slice(open.length);
  if (/type=["']application\/(?:ld\+)?json["']/i.test(open) || / src=/i.test(open))
    return head + body;
  return (
    head +
    body.replace(QUOTED_PATH, (all, quote: string, path: string) => {
      const link = linkOf(site, path);
      return link.known && !link.external && path !== '/' ? `${quote}${link.href}${quote}` : all;
    })
  );
}

/** The archive writes one `<main id="main">` per page; the platform has its own main, so here it is a div. */
function renameMain(html: string): string {
  return html
    .replace('<main id="main">', `<div id="${MAIN_ID}" class="${MAIN_ID}">`)
    .replace(/<\/main>/, '</div>');
}

/** A comment, a whole script or style block, or a start tag; only the last has attributes to read. */
const RAW_OR_TAG =
  /<!--[\s\S]*?-->|<(script|style)\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/\1\b[^>]*>|<[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const QUOTED_VALUE = /(=\s*)(["'])([\s\S]*?)\2/g;
const REFERENCES: Readonly<Record<string, string>> = {
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Markup written inside an attribute's value, as character references. The
 * archive carries whole documents that way (`data-text="<!DOCTYPE html>…"`, a
 * sheet to preview or download) with only the double quotes escaped. To a
 * browser they are text; to whoever reads the page as a string (the rewrite
 * below, the build's policy step) their links, scripts and `style=` pass for
 * the page's own. The value the browser reads is the same, character by
 * character.
 */
function attributesAsText(html: string): string {
  return html.replace(RAW_OR_TAG, (all: string, raw: string | undefined) => {
    if (raw !== undefined || all.startsWith('<!--')) return all;
    return all.replace(QUOTED_VALUE, (_all, equals: string, quote: string, value: string) => {
      const text = value.includes('<')
        ? value.replace(/[<>"']/g, (char) => REFERENCES[char] as string)
        : value;
      return `${equals}${quote}${text.replace(/(\sstyle\s*)=/gi, '$1&#61;')}${quote}`;
    });
  });
}

/** One page's HTML as it is read in the platform: its `<main>` a div, every address rewritten. */
export function rewritePage(site: ArchiveSite, html: string): string {
  return renameMain(attributesAsText(html))
    .split(BLOCKS)
    .map((part, index) => {
      // `split` with a capture group alternates text and the captured blocks.
      if (index % 2 === 0) return part.replace(TAG, (tag) => rewriteTag(site, tag));
      return /^<style/i.test(part) ? part : rewriteScript(site, part);
    })
    .join('');
}

/** Every page's address in the platform, for the build: slug (as routed) → the archive's address. */
export function routes(
  site: ArchiveSite,
): readonly { readonly slug: string; readonly path: string }[] {
  return [...site.pages.keys()]
    .filter((path) => path !== '/')
    .sort()
    .map((path) => ({ slug: routeOf(slugOf(path)), path }));
}

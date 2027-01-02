// Transplant numinia.org's BUILT site into the platform's gitignored
// apps/store/.lore/archive-reader/<community>/ directory — a pure copy of what
// the Astro build of numengames/numinia-archive (web/) drew, so the platform
// can carry the real pages instead of re-rendering the markdown by hand.
//
//   manifest.json        every page: site path, title, lang, kind, the files
//                        below, the .md twin, the repo source it states, the
//                        internal hrefs and the GitHub links found in <main>
//   pages/<path>.html    the page's <main> exactly as built, then — after a
//                        marker comment — the page-local <script>s that sit
//                        outside <main> (scripts of the chrome are not here)
//   wayfinder/<path>.html  the strip + compass the page draws between the bar
//                        and <main> (per page: it says where the page sits)
//   styles/<hash>.css    the page's own inline <style> blocks from <head>
//   md/<path>.md         the .md twin of the page, byte for byte
//   chrome/              one reference copy of what every page shares outside
//                        <main>: head.html, pre-main.html, post-main.html
//   assets/              the site root's static files: _astro/ (CSS + JS +
//                        fonts), pagefind/, icons.svg, index.json, llms*.txt,
//                        open-books.csv, the design-system zip, images…
//
// Nothing is rewritten here: the manifest records what needs rewriting (every
// internal href and the GitHub links to the archive repo, which must become
// forge links) and the consumer decides the URLs.
//
// Only counts are printed. A failure stops the script loud.

import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';

/** Where `npm run build` of numinia-archive's web/ leaves its site. */
export const DEFAULT_SUMA_DIST = join(
  process.env.HERMES_HOME ?? join(homedir(), '.hermes/profiles/ursa'),
  'work/suma-build/web/dist',
);

const REPO_LINK =
  /https:\/\/github\.com\/numengames\/numinia-archive\/(?:blob|tree)\/main\/([^"'\s<>)#?]*)/g;

const sha = (text) => createHash('sha1').update(text).digest('hex').slice(0, 10);

function write(file, body) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}

function walk(dir, skip = () => false) {
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, name.name);
    if (skip(full)) continue;
    if (name.isDirectory()) out.push(...walk(full, skip));
    else out.push(full);
  }
  return out;
}

/** `/a/b` → `a/b`, `/` → `index`; refuses anything that climbs out. */
function fileOf(sitePath) {
  if (sitePath === '/') return 'index';
  const clean = sitePath.replace(/^\/+/, '').replace(/\/+$/, '');
  if (clean.split('/').some((part) => part === '..' || part === '.' || part === '')) {
    throw new Error(`unsafe path ${JSON.stringify(sitePath)}`);
  }
  return clean;
}

/** The site path a built `…/index.html` (or root `x.html`) answers at. */
function sitePathOf(dist, file) {
  const rel = relative(dist, file).split(sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'/index.html'.length)}`;
  return `/${rel.replace(/\.html$/, '')}`;
}

const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** Every <script> of a slice of HTML. */
function scriptsOf(html) {
  return [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => ({
    raw: m[0],
    attrs: m[1],
    body: m[2],
  }));
}

const unescapeHtml = (text) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

/** Split one built page into the parts the transplant keeps; null for a redirect stub. */
function dissect(html) {
  const headEnd = html.indexOf('</head>');
  const mainStart = html.indexOf('<main');
  const mainEnd = html.lastIndexOf('</main>');
  if (headEnd < 0 || mainStart < 0 || mainEnd < 0) return null;
  const mainClose = mainEnd + '</main>'.length;
  const bodyStart = html.indexOf('<body');
  const bodyTagEnd = html.indexOf('>', bodyStart) + 1;
  // Per-page strip + compass sit right before <main>; the home and the map have none.
  const wfAt = html.search(/<div class="wf"|<a class="compass"/);
  const wayStart = wfAt >= 0 && wfAt < mainStart && wfAt > bodyStart ? wfAt : -1;
  return {
    head: html.slice(html.indexOf('<head>') + '<head>'.length, headEnd),
    preMain: html.slice(bodyTagEnd, wayStart >= 0 ? wayStart : mainStart),
    wayfinder: wayStart >= 0 ? html.slice(wayStart, mainStart) : '',
    main: html.slice(mainStart, mainClose),
    // To the very end: Astro appends some hoisted page scripts after </body>.
    postMain: html.slice(mainClose),
  };
}

/**
 * Copy the built site into `out`; return the manifest. `dist` is
 * numinia-archive's web/dist, `out` the community's directory in .lore.
 * `only` (a set of site paths) and `keepAsset` (a predicate on the asset's path
 * under the site root) cut the copy down: that is how the committed fixture is made.
 */
export function transplant({ dist, out, source = {}, only, keepAsset = () => true }) {
  if (!existsSync(join(dist, 'index.html'))) {
    throw new Error(`transplant: ${dist} holds no built site (run the archive's web build).`);
  }
  const index = JSON.parse(readFileSync(join(dist, 'index.json'), 'utf8'));
  const docs = new Map(index.documents.map((row) => [row.url, row]));
  const views = new Map(index.views.map((row) => [row.url, row]));
  const seriesNames = new Set(index.documents.map((row) => row.series).filter(Boolean));

  // Pass 1: a built page is either a real page (has <main>) or a redirect stub.
  const htmlFiles = walk(dist, (p) => {
    const top = relative(dist, p).split(sep)[0];
    return top === 'pagefind' || top === '_astro';
  }).filter((p) => /(^|\/)index\.html$/.test(p) || (dirname(p) === dist && p.endsWith('.html')));
  const pages = [];
  const redirects = [];
  for (const file of htmlFiles) {
    const html = readFileSync(file, 'utf8');
    const path = sitePathOf(dist, file);
    const parts = dissect(html);
    if (parts === null) {
      const to = /url=([^"'>]+)/i.exec(html)?.[1];
      if (to === undefined)
        throw new Error(`transplant: ${path} is neither a page nor a redirect.`);
      redirects.push({ from: path, to: unescapeHtml(to) });
    } else {
      pages.push({ path, html, parts });
    }
  }
  if (only !== undefined) {
    pages.splice(0, pages.length, ...pages.filter((p) => only.has(p.path)));
    redirects.splice(0, redirects.length, ...redirects.filter((r) => only.has(r.to)));
  }
  pages.sort((a, b) => a.path.localeCompare(b.path));
  redirects.sort((a, b) => a.from.localeCompare(b.from));

  // A script that sits outside <main> on at least half of the pages is the chrome's.
  const tally = new Map();
  for (const { parts } of pages) {
    for (const s of new Set(scriptsOf(parts.postMain).map((x) => sha(x.raw)))) {
      tally.set(s, (tally.get(s) ?? 0) + 1);
    }
  }
  const chromeScripts = new Set(
    [...tally].filter(([, n]) => n >= pages.length / 2).map(([h]) => h),
  );

  // Fresh output: only the directories this step owns (older reader files stay).
  for (const name of ['pages', 'wayfinder', 'styles', 'md', 'chrome', 'assets', 'manifest.json']) {
    rmSync(join(out, name), { recursive: true, force: true });
  }

  const manifestPages = [];
  const styleFiles = new Set();
  let githubLinks = 0;
  let internalLinks = 0;
  for (const { path, html, parts } of pages) {
    const id = fileOf(path);
    // Page-local scripts after </main> (the chrome's own are skipped).
    // The map uses the platform's own controller. Do not copy the original one.
    const local =
      path === '/map'
        ? []
        : scriptsOf(parts.postMain).filter((s) => !chromeScripts.has(sha(s.raw)));
    const pageFile = `pages/${id}.html`;
    const tail =
      local.length > 0
        ? `<!-- transplant:page-scripts -->\n${local.map((s) => s.raw).join('\n')}\n`
        : '';
    write(join(out, pageFile), `${parts.main}\n${tail}`);
    let wayfinderFile;
    if (parts.wayfinder !== '') {
      wayfinderFile = `wayfinder/${id}.html`;
      write(join(out, wayfinderFile), `${parts.wayfinder}\n`);
    }

    // The page's own CSS: inline <style> blocks of <head> (but the boot one every page
    // shares) and any stylesheet link.
    const inlineStyles = [];
    for (const m of parts.head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
      if (m[1].startsWith('html{background')) continue;
      const file = `styles/${sha(m[1])}.css`;
      if (!styleFiles.has(file)) {
        styleFiles.add(file);
        write(join(out, file), `${m[1]}\n`);
      }
      inlineStyles.push(file);
    }
    const stylesheets = [...parts.head.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map((m) =>
      attr(m[0], 'href'),
    );

    const row = docs.get(path);
    const view = views.get(path);
    const mdPath = (row ?? view)?.md ?? (path === '/' ? '/home.md' : `${path}.md`);
    let md;
    if (existsSync(join(dist, mdPath))) {
      md = `md/${mdPath.replace(/^\//, '')}`;
      write(join(out, md), readFileSync(join(dist, mdPath)));
    }

    const main = parts.main;
    const hrefs = new Set();
    const assetRefs = new Set();
    const github = new Set();
    for (const m of main.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
      const href = unescapeHtml(m[1]);
      if (href.startsWith('/') && !href.startsWith('//')) hrefs.add(href);
    }
    for (const m of main.matchAll(/\s(?:src|href|data-[a-z-]*url)="(\/[^"/][^"]*)"/g)) {
      const ref = unescapeHtml(m[1]);
      if (!/^\/icons\.svg#/.test(ref) && !hrefs.has(ref)) assetRefs.add(ref);
    }
    for (const m of main.matchAll(REPO_LINK)) github.add(m[0]);
    internalLinks += hrefs.size;
    githubLinks += github.size;
    const stated = [...github]
      .map((link) => /\/main\/(.*)$/.exec(link)?.[1])
      .find((p) => p !== undefined && p !== 'LICENSE' && p !== '');

    let kind = 'tool';
    if (path === '/') kind = 'home';
    else if (row !== undefined) kind = 'document';
    else if (/data-chapter=|book-part/.test(main)) kind = 'book';
    else if (seriesNames.has(path.replace(/^\//, ''))) kind = 'series';
    else if (view !== undefined) kind = 'view';

    const titleTag = /<title([^>]*)>([^<]*)<\/title>/.exec(parts.head);
    manifestPages.push({
      path,
      kind,
      title: unescapeHtml(attr(titleTag?.[1] ?? '', 'data-nw-page') ?? titleTag?.[2] ?? path),
      fullTitle: unescapeHtml(titleTag?.[2] ?? ''),
      lang: /<html[^>]*\slang="([^"]+)"/.exec(html)?.[1] ?? 'en',
      description: unescapeHtml(
        /<meta name="description" content="([^"]*)"/.exec(parts.head)?.[1] ?? '',
      ),
      file: pageFile,
      bytes: Buffer.byteLength(main),
      ...(wayfinderFile ? { wayfinder: wayfinderFile } : {}),
      md,
      source: row?.source ?? stated,
      sources: view?.sources,
      series: row?.series,
      inlineStyles,
      stylesheets,
      pageScripts: local.map((s) => ({
        src: attr(s.attrs, 'src'),
        type: attr(s.attrs, 'type'),
        inline: attr(s.attrs, 'src') === undefined,
        bytes: Buffer.byteLength(s.body),
      })),
      scriptsInMain: scriptsOf(main).map((s) => attr(s.attrs, 'src') ?? `inline:${sha(s.body)}`),
      uses: {
        docToolbar: main.includes('class="doc-toolbar'),
        speech: main.includes('SpeechPlayer.astro_astro_type_script'),
        backToTop: main.includes('data-back-to-top'),
        lexiconBar: /aria-label="Letters"/.test(main),
        salesWand: main.includes('data-sales-wand'),
        narrativeWords: /\sdata-nw[\s=>]/.test(main),
        wayfinder: parts.wayfinder !== '',
      },
      hrefs: [...hrefs].sort(),
      assetRefs: [...assetRefs].sort(),
      githubLinks: [...github].sort(),
    });
  }

  // One reference copy of the chrome, from the front door.
  const home = pages.find((p) => p.path === '/');
  if (home !== undefined) {
    write(join(out, 'chrome/head.html'), `${home.parts.head}\n`);
    write(join(out, 'chrome/pre-main.html'), `${home.parts.preMain}\n`);
    write(join(out, 'chrome/post-main.html'), `${home.parts.postMain}\n`);
  }

  // Static files of the site root, mirrored (pages and .md twins are already kept).
  const assetSkip = (p) => {
    const rel = relative(dist, p).split(sep).join('/');
    return /^(sitemap[^/]*\.xml|robots\.txt|_headers|\.well-known)/.test(rel);
  };
  let assetCount = 0;
  for (const file of walk(dist, assetSkip)) {
    const rel = relative(dist, file).split(sep).join('/');
    const inPagefind = rel.startsWith('pagefind/');
    if (!inPagefind && /(^|\/)index\.html$/.test(rel)) continue;
    if (!inPagefind && /\.md$/.test(rel)) continue;
    if (!inPagefind && /^[^/]+\.html$/.test(rel)) continue;
    if (!keepAsset(rel)) continue;
    cpSync(file, join(out, 'assets', rel), { recursive: true });
    assetCount++;
  }

  const kinds = {};
  for (const p of manifestPages) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
  const bytesIn = (dir) =>
    existsSync(dir) ? walk(dir).reduce((sum, f) => sum + statSync(f).size, 0) : 0;
  const manifest = {
    about: {
      generator: 'scripts/archive-transplant.mjs',
      note: 'A pure copy of numinia-archive web/dist. Nothing is rewritten: hrefs and githubLinks are recorded for the consumer.',
      ...source,
      site: 'https://numinia.org',
    },
    counts: {
      pages: manifestPages.length,
      redirects: redirects.length,
      kinds,
      mdTwins: manifestPages.filter((p) => p.md !== undefined).length,
      assets: assetCount,
      internalHrefs: internalLinks,
      githubLinks,
      pageBytes: bytesIn(join(out, 'pages')),
      assetBytes: bytesIn(join(out, 'assets')),
    },
    chromeScriptHashes: [...chromeScripts].sort(),
    redirects,
    pages: manifestPages,
  };
  write(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/** Best-effort commit of the checkout a build came from. */
export function commitOf(dist) {
  try {
    return execFileSync('git', ['-C', dist, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

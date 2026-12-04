// Fetch a community's archive to be READ inside the platform, into the
// gitignored apps/store/.lore/archive-reader/<community>/ directory:
//
//   index.json        the machine index, as the site publishes it
//   source.json       where the files live (site, forge, repo, ref)
//   views/<path>.md   each composed view's markdown, from the site (the home
//                     is views/index.md)
//   docs/<path>.md    each document's real file, from the forge by its
//                     `source` path — never the site's rendering of it
//
// Same two-source pattern as fetch-community-archive.mjs and fetch-summa.mjs:
// a build that wants the real archive runs this first; hermetic/CI builds use
// the committed snapshot in apps/store/fixtures/archive-reader/.
//
// The forge is the source of truth for documents: the raw file of
// numengames/numinia-archive at the pinned ref. Its token is read from the
// file named by FORGE_TOKEN_FILE and is never printed. Limited concurrency,
// and any failure stops the script loud: a half-fetched archive must not be
// mistaken for the whole one. Only counts are printed.
//
// Every other community keeps its archive only in the forge: the repository
// org-<id> of FORGE_ARCHIVES_OWNER (numen-games-nwos-orgs), made from the NWOS
// mould. It publishes no site and no index, so this script draws them from
// the repository's tree: one document per markdown file (a file or folder
// whose name starts with `_` is the mould's template, not a document), the
// home from its README with a list of every document by folder, and one view
// per top folder. Its source.json names no site. A repository whose id has no
// file in the communities register is left alone.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DEFAULT_SUMA_DIST, commitOf, transplant } from './archive-transplant.mjs';

// Numen Games' own archive is also TRANSPLANTED: numinia.org's built site
// (web/dist of numinia-archive, SUMA_DIST) is copied whole into
// numen-games/{manifest.json,pages,wayfinder,styles,md,chrome,assets} — see
// archive-transplant.mjs. It needs no network and no token. TRANSPLANT_ONLY=1
// stops after it; without a built site the step is skipped, loudly.
const sumaDist = process.env.SUMA_DIST ?? DEFAULT_SUMA_DIST;
if (existsSync(join(sumaDist, 'index.html'))) {
  const started = Date.now();
  const { counts } = transplant({
    dist: sumaDist,
    out: join('apps/store', '.lore', 'archive-reader', 'numen-games'),
    source: { repo: 'numengames/numinia-archive', ref: 'main', commit: commitOf(sumaDist) },
  });
  console.log(
    `fetch-archive-reader: transplant ← ${sumaDist} (${counts.pages} pages ` +
      `${JSON.stringify(counts.kinds)}, ${counts.redirects} redirects, ${counts.mdTwins} .md twins, ` +
      `${counts.assets} assets, ${(counts.pageBytes / 1024).toFixed(0)} KB pages, ` +
      `${(counts.assetBytes / 1048576).toFixed(1)} MB assets, ${Date.now() - started} ms).`,
  );
} else {
  console.warn(`fetch-archive-reader: transplant skipped — no built site at ${sumaDist}.`);
}
if (process.env.TRANSPLANT_ONLY === '1') process.exit(0);

/** Community id → where its archive is published and where its files live. */
const SOURCES = {
  'numen-games': {
    site: 'https://numinia.org',
    forge: process.env.FORGE_URL ?? 'http://127.0.0.1:3300',
    repo: 'numengames/numinia-archive',
    ref: 'main',
  },
};
const OUT = join('apps/store', '.lore', 'archive-reader');
const CONCURRENCY = 8;

const tokenFile = process.env.FORGE_TOKEN_FILE;
if (tokenFile === undefined) {
  console.error('fetch-archive-reader: set FORGE_TOKEN_FILE to the forge token file.');
  process.exit(1);
}
const token = readFileSync(tokenFile, 'utf8').trim();
const siteHeaders = { 'user-agent': 'numinia-web-archive-reader-fetch' };
const forgeHeaders = { ...siteHeaders, authorization: `token ${token}` };

/** A page path the archive may write to disk: no climbing out of the folder. */
function safe(path) {
  const clean = path.replace(/^\/+/, '').replace(/\/+$/, '');
  if (clean.split('/').some((part) => part === '..' || part === '.' || part === '')) {
    throw new Error(`unsafe path ${JSON.stringify(path)}`);
  }
  return clean;
}

async function text(url, headers) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url.replace(/\?.*$/, '')}`);
  return response.text();
}

/** Run every job, at most CONCURRENCY at once; the first failure rejects. */
async function pool(jobs) {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      await job();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

function write(file, body) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}

for (const [community, source] of Object.entries(SOURCES)) {
  const dir = join(OUT, community);
  const raw = await text(`${source.site}/index.json`, siteHeaders);
  const index = JSON.parse(raw);
  if (!Array.isArray(index.documents) || !Array.isArray(index.views)) {
    throw new Error(`${source.site}/index.json has no documents or views list.`);
  }
  write(join(dir, 'index.json'), raw);
  // Where the files live, for the «see it in the forge» links. Public addresses only.
  write(
    join(dir, 'source.json'),
    `${JSON.stringify(
      { site: source.site, forge: source.forge, repo: source.repo, ref: source.ref },
      null,
      2,
    )}\n`,
  );

  const jobs = [];
  for (const view of index.views) {
    const file = view.url === '/' ? 'index' : safe(view.url);
    jobs.push(async () => {
      write(join(dir, 'views', `${file}.md`), await text(`${source.site}${view.md}`, siteHeaders));
    });
  }
  for (const doc of index.documents) {
    const file = safe(doc.url);
    const api = `${source.forge}/api/v1/repos/${source.repo}/raw/${encodeURI(doc.source)}?ref=${source.ref}`;
    jobs.push(async () => {
      write(join(dir, 'docs', `${file}.md`), await text(api, forgeHeaders));
    });
  }
  await pool(jobs);
  console.log(
    `fetch-archive-reader: ${community} ← ${source.site} + ${source.forge} ` +
      `(${index.documents.length} documents, ${index.views.length} views).`,
  );
}

const FORGE = process.env.FORGE_URL ?? 'http://127.0.0.1:3300';
const FORGE_OWNER = process.env.FORGE_ARCHIVES_OWNER ?? 'numen-games-nwos-orgs';
const REGISTER = join('apps/store', 'src', 'content', 'communities');

async function forgeJson(path) {
  return JSON.parse(await text(`${FORGE}/api/v1${path}`, forgeHeaders));
}

/** Every repository of the owner, page by page until one comes back empty. */
async function reposOf(owner) {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await forgeJson(`/orgs/${owner}/repos?limit=50&page=${page}`);
    if (!Array.isArray(batch) || batch.length === 0) return all;
    all.push(...batch);
  }
}

/** The few front-matter lines a page shows, read plainly: `key: value`. */
function frontMatter(raw) {
  const block = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
  const out = {};
  if (block === null) return out;
  for (const line of block[1].split(/\r?\n/)) {
    const pair = /^([a-z_]+):\s*(.+?)\s*$/i.exec(line);
    if (pair !== null) out[pair[1].toLowerCase()] = pair[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

const firstHeading = (raw) =>
  /^#\s+(.+?)\s*#*\s*$/m.exec(raw.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, ''))?.[1];

/** The community's name, from its file in the register. */
function nameOf(id) {
  const raw = readFileSync(join(REGISTER, `${id}.md`), 'utf8');
  return (frontMatter(raw).name ?? id).trim();
}

/** `canon/C-001-x.md` → `canon/C-001-x`: the page keeps the file's own name, so links to it resolve. */
const slugOfPath = (path) => path.replace(/\.md$/i, '');

const isTemplate = (path) => path.split('/').some((part) => part.startsWith('_'));

function listOf(rows) {
  return rows.map((row) => `- [${row.title}](/${row.url.replace(/^\//, '')})`).join('\n');
}

/** Rows of one shelf, grouped by the folder they sit in under it. */
function shelfBody(rows, shelf) {
  const byFolder = new Map();
  for (const row of rows) {
    const folder = row.source.split('/').slice(0, -1).join('/');
    if (!byFolder.has(folder)) byFolder.set(folder, []);
    byFolder.get(folder).push(row);
  }
  return [...byFolder.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, list]) => (folder === shelf ? listOf(list) : `### ${folder}\n\n${listOf(list)}`))
    .join('\n\n');
}

let forgeArchives = 0;
for (const repo of await reposOf(FORGE_OWNER)) {
  const found = /^org-([a-z0-9][a-z0-9-]*)$/.exec(String(repo.name));
  if (found === null) continue;
  const community = found[1];
  if (community in SOURCES || !existsSync(join(REGISTER, `${community}.md`))) continue;
  const ref = String(repo.default_branch || 'main');
  const full = `${FORGE_OWNER}/${repo.name}`;
  const tree = await forgeJson(
    `/repos/${full}/git/trees/${encodeURIComponent(ref)}?recursive=true&per_page=10000`,
  );
  if (tree.truncated === true) throw new Error(`${full}: the tree came back cut short.`);
  const paths = tree.tree
    .filter(
      (entry) => entry.type === 'blob' && /\.md$/i.test(entry.path) && !isTemplate(entry.path),
    )
    .map((entry) => entry.path)
    .sort();
  const raws = new Map();
  await pool(
    paths.map((path) => async () => {
      raws.set(
        path,
        await text(`${FORGE}/api/v1/repos/${full}/raw/${encodeURI(path)}?ref=${ref}`, forgeHeaders),
      );
    }),
  );

  const readme = paths.find((path) => /^readme\.md$/i.test(path));
  const documents = paths
    .filter((path) => path !== readme)
    .map((path) => {
      const raw = raws.get(path);
      const meta = frontMatter(raw);
      const file = path.split('/').pop().replace(/\.md$/i, '');
      const top = path.includes('/') ? path.split('/')[0] : undefined;
      // C-001-…, P-001-…: the mould names its numbered documents by their id.
      const id = meta.id ?? /^([A-Z]+-\d+)\b/.exec(file)?.[1];
      return {
        kind: 'document',
        url: `/${safe(slugOfPath(path))}`,
        title: meta.title ?? firstHeading(raw) ?? file,
        ...(id !== undefined ? { id } : {}),
        ...(top !== undefined ? { series: top } : {}),
        ...(meta.status !== undefined ? { status: meta.status } : {}),
        ...(meta.updated !== undefined ? { updated: meta.updated } : {}),
        ...(meta.license !== undefined ? { license: meta.license } : {}),
        source: path,
      };
    });
  const shelves = [...new Set(documents.flatMap((row) => (row.series ? [row.series] : [])))].sort();
  const loose = documents.filter((row) => row.series === undefined);

  const name = nameOf(community);
  const intro =
    readme === undefined
      ? ''
      : raws.get(readme).replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
  const homeTitle = (readme && firstHeading(raws.get(readme))) || `Archivo de ${name}`;
  const introBody = intro.replace(/^\s*#\s+.+\r?\n/, '').trim();
  const home = [
    `# ${homeTitle}`,
    introBody,
    '---',
    '## Lo que guarda este archivo',
    loose.length > 0 ? listOf(loose) : '',
    ...shelves.map(
      (shelf) =>
        `### [${shelf}](/${shelf})\n\n${listOf(documents.filter((row) => row.series === shelf))}`,
    ),
  ]
    .filter((part) => part !== '')
    .join('\n\n');

  const dir = join(OUT, community);
  rmSync(dir, { recursive: true, force: true });
  const views = [
    { kind: 'view', url: '/', sources: readme === undefined ? [] : [readme] },
    ...shelves.map((shelf) => ({ kind: 'view', url: `/${safe(shelf)}`, sources: [`${shelf}/`] })),
  ];
  write(
    join(dir, 'index.json'),
    `${JSON.stringify({ about: { forge: `${FORGE}/${full}`, generated: 'fetch-archive-reader.mjs' }, documents, views }, null, 2)}\n`,
  );
  write(
    join(dir, 'source.json'),
    `${JSON.stringify({ forge: FORGE, repo: full, ref }, null, 2)}\n`,
  );
  write(join(dir, 'views', 'index.md'), `${home}\n`);
  for (const shelf of shelves) {
    const rows = documents.filter((row) => row.series === shelf);
    write(join(dir, 'views', `${safe(shelf)}.md`), `# ${shelf}\n\n${shelfBody(rows, shelf)}\n`);
  }
  for (const row of documents)
    write(join(dir, 'docs', `${row.url.slice(1)}.md`), raws.get(row.source));
  forgeArchives++;
  console.log(
    `fetch-archive-reader: ${community} ← ${FORGE}/${full} (${documents.length} documents, ${views.length} views).`,
  );
}
console.log(`fetch-archive-reader: ${forgeArchives} archives read from ${FORGE_OWNER}.`);

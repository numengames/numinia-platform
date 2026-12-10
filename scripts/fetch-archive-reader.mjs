// Fetch a community's archive to be READ inside the platform, into the
// gitignored apps/store/.lore/ directory:
//
//   Numen Games — archive-reader/numen-games/
//     index.json        the machine index, as the site publishes it
//     source.json       where the files live (site, forge, repo, ref)
//     views/<path>.md   each composed view's markdown, from the site
//     docs/<path>.md    each document's real file, from the forge by its
//                       `source` path — never the site's rendering of it
//     + the transplant of numinia.org's built site (archive-transplant.mjs)
//
//   Every other community — archive-repo/<id>/
//     source.json       where the repository lives (forge, repo, ref)
//     files/<path>.md   every markdown file of its repository, as it is
//
// Numen Games publishes a site; the platform moves its pages in. Every other
// community keeps its archive only in the forge: the repository org-<id> of
// FORGE_ARCHIVES_OWNER (numen-games-nwos-orgs), made from the NWOS mould. It
// publishes no site and no index, so the platform draws numinia.org's page
// shapes from the repository's files itself (src/lib/archive-repo.ts): this
// script only brings the files. A file or folder whose name starts with `_`
// is the mould's template, not a document, and stays behind. A repository
// whose id has no file in the communities register is left alone, and a
// community whose repository is gone loses its fetched copy.
//
// Same two-source pattern as fetch-community-archive.mjs and fetch-summa.mjs:
// a build that wants the real archive runs this first; hermetic/CI builds use
// the committed snapshots in apps/store/fixtures/.
//
// The forge is the source of truth. Its token is read from the file named by
// FORGE_TOKEN_FILE and is never printed. Limited concurrency, and any failure
// stops the script loud: a half-fetched archive must not be mistaken for the
// whole one. Only counts are printed.
//
// A NEW community's archive appears by running this script again: its
// repository org-<id> must exist in the forge and its register file
// (src/content/communities/<id>.md) must exist; nothing else is configured.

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
const REPOS = join('apps/store', '.lore', 'archive-repo');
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

const isTemplate = (path) => path.split('/').some((part) => part.startsWith('_'));

let forgeArchives = 0;
let files = 0;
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
    .map((entry) => safe(entry.path))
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

  const dir = join(REPOS, community);
  rmSync(dir, { recursive: true, force: true });
  // The old plain reader's copy of this community is gone: the repository is read as it is.
  rmSync(join(OUT, community), { recursive: true, force: true });
  write(
    join(dir, 'source.json'),
    `${JSON.stringify({ forge: FORGE, repo: full, ref }, null, 2)}\n`,
  );
  for (const [path, body] of raws) write(join(dir, 'files', path), body);
  forgeArchives++;
  files += paths.length;
  console.log(`fetch-archive-reader: ${community} ← ${FORGE}/${full} (${paths.length} files).`);
}
console.log(
  `fetch-archive-reader: ${forgeArchives} archives (${files} files) read from ${FORGE_OWNER}.`,
);

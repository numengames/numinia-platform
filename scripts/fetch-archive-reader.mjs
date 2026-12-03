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

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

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

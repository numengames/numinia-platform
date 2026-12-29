/**
 * Internal link integrity gate (MISSION-004) — crawls the built site and
 * fails on any internal href/src that does not answer. A built file answers
 * by existing; every other address (a session screen, the calendar, the
 * API) is ASKED of this build's own request handler. Only a world's page is exempt.
 * A permanent redirect (src/lib/redirects.ts) counts as built when its
 * destination does: it is a real route, answered before any file.
 *
 * Usage: node scripts/link-check.mjs   (requires apps/store/dist to exist)
 */
import { once } from 'node:events';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
// The site's permanent redirects (astro.config.mjs `redirects`): both
// adapters answer them at runtime, so they leave no file in dist/client.
import { redirectOf } from '../apps/store/src/lib/redirects.ts';

const DIST = path.join('apps', 'store', 'dist', 'client');
/** A world's own page is the fleet's to answer, and the hermetic fleet lists only a few: not asked. */
const WORLD_PAGE = /^\/(?:(?:es|ja|ko|pt-br)\/)?mundos\/[^/]+\/$/;

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.name.endsWith('.html')) yield full;
  }
}

async function exists(candidate) {
  try {
    return (await stat(candidate)).isFile();
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    return false;
  }
}

async function staticFile(clean, hops = 0) {
  // English has no `404/index.html`: its «not found» page is the root `404.html`, which the
  // other languages' pages reach through their language links.
  if (clean === '/404/') return exists(path.join(DIST, '404.html'));
  // The Node build renders the other languages' «not found» pages per request
  // (src/lib/not-found-delivery.ts) and answers them 404: the route's source must be there.
  const lost = /^\/(es|ja|ko|pt-br)\/404\/$/.exec(clean);
  if (lost !== null) {
    return (
      (await exists(path.join(DIST, lost[1], '404', 'index.html'))) ||
      exists(path.join('apps', 'store', 'src', 'pages', lost[1], '404.astro'))
    );
  }
  // A redirected address counts as built when where it leads does: an
  // external home, or a destination that answers (two hops at most — a chain is a defect).
  const moved = redirectOf(clean);
  if (moved !== null) {
    if (/^https?:\/\//.test(moved)) return true;
    if (hops >= 2) return false;
    const next = new URL(moved, origin);
    return (await staticFile(next.pathname, hops + 1)) || probe(next);
  }
  const rel = clean.slice(1);
  if (clean.endsWith('/')) return exists(path.join(DIST, rel, 'index.html'));
  if (path.extname(clean)) return exists(path.join(DIST, rel));
  return (
    (await exists(path.join(DIST, rel, 'index.html'))) || exists(path.join(DIST, `${rel}.html`))
  );
}

const invalid =
  /\b(?:404|500|error|not found|not here|no encontrada|não encontrada)\b|見つかりません|찾을 수 없/i;
const missing =
  /\b(?:page not found|internal server error|página (?:no|não) encontrada|404 not found)\b|ページが見つかりません|페이지를 찾을 수 없/i;
/** The words of a piece of HTML: tags go until none is left, so none can be rebuilt. */
function textOf(html, gap = '') {
  let text = html;
  let before;
  do {
    before = text;
    text = text.replace(/<[^>]+>/g, gap);
  } while (text !== before);
  return text;
}

function documentMatches(html, { pathname, searchParams }) {
  const base = pathname.replace(/^\/(es|ja|ko|pt-br)\//, '/');
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  const title = html.match(/<title>(.*?)<\/title>/is)?.[1]?.trim();
  const main = html.match(/<main\b[^>]*>(.*?)<\/main>/is)?.[1];
  const h1 = main?.match(/<h1\b[^>]*>(.*?)<\/h1>/is)?.[1];
  const heading = h1 === undefined ? undefined : textOf(h1).trim();
  // Open chapters and gated teasers use a lower-level heading matching the document title.
  const chapter = main?.match(/<h[23]\b[^>]*>(.*?)<\/h[23]>/is)?.[1]?.trim();
  // A change of the record is headed by its own words («Error pages (404, 500)…»), so they say
  // nothing about the answer: what proves it is the version asked for, printed beside them.
  const version = /^(v[\d.]+)-\d+$/.exec(searchParams.get('cambio') ?? '')?.[1];
  const quoted =
    base === '/updates/' && version !== undefined && main?.includes(`· ${version}<`) === true;
  // A page of the list quotes many of them; its own heading is still checked below.
  const list = base === '/updates/' && /^\d+$/.test(searchParams.get('n') ?? '');
  return (
    canonical &&
    // An edition with no translation names its original: the same path without the language,
    // or in Spanish for what is written only in Spanish.
    [pathname, base, `/es${base}`].includes(new URL(canonical).pathname) &&
    title &&
    (heading || (chapter && title.startsWith(`${chapter} — `))) &&
    !invalid.test(title) &&
    (quoted || !invalid.test(heading ?? chapter)) &&
    (quoted || list || !missing.test(textOf(main, ' ').replace(/\s+/g, ' '))) &&
    !/>\s*(?:404|500|not found|error)\s*</i.test(main)
  );
}

async function probe(url) {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
  const body = await response.text();
  const type = response.headers.get('content-type')?.split(';')[0];
  const target = url.pathname + url.search;
  console.log(`HTTP ${response.status} ${target} ${type}`);
  // This download is only offered after sign-in. Verify the anonymous refusal, not a bypass.
  if (target === '/api/personal-data') {
    return (
      response.status === 401 &&
      type === 'application/json' &&
      response.headers.get('cache-control') === 'private, no-store' &&
      body === '{"ok":false}'
    );
  }
  if (response.status !== 200 || !body.trim()) return false;
  if (url.pathname === '/api/community-terms') {
    if (type !== 'application/json') return false;
    const data = JSON.parse(body);
    return data.ok === true && data.communityId === url.searchParams.get('comunidad');
  }
  if (url.pathname.endsWith('.md')) return type === 'text/markdown' && /^#\s+\S/m.test(body);
  if (url.pathname.endsWith('.ics')) {
    return type === 'text/calendar' && /^BEGIN:VCALENDAR\s[\s\S]+END:VCALENDAR$/.test(body.trim());
  }
  if (path.extname(url.pathname) || type !== 'text/html' || !documentMatches(body, url)) {
    return false;
  }
  collect(target, body);
  return true;
}

const references = new Map();
let pages = 0;
let checked = 0;
function collect(page, html) {
  pages++;
  for (const match of html.matchAll(/\s(?:href|src)\s*=\s*(["'])(.*?)\1/gi)) {
    const raw = match[2];
    if (!raw || /^(#|https?:|mailto:|data:|javascript:)/i.test(raw)) continue;
    const url = new URL(raw.replaceAll('&amp;', '&'), new URL(page, origin));
    if (url.origin !== origin || url.username || url.password)
      throw new Error(`Unsafe URL: ${raw}`);
    checked++;
    const target = url.pathname + url.search;
    if (!references.has(target)) references.set(target, new Set());
    references.get(target).add(`${page} -> ${raw}`);
  }
}

// Import this build's handler, not a caller-supplied host or an existing dev server.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';
process.env.DATA_SOURCE = 'fixture';
const { handler } = await import(pathToFileURL(path.resolve(DIST, '../server/entry.mjs')));
if (typeof handler !== 'function') throw new Error('Missing built request handler');
const server = createServer(handler);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
try {
  for await (const file of htmlFiles(DIST)) {
    collect(`/${path.relative(DIST, file).replaceAll('\\', '/')}`, await readFile(file, 'utf8'));
  }
  if (!pages) throw new Error('No built documents');
  const broken = [];
  // Visiting a document can append new destinations to the same queue.
  for (const target of references.keys()) {
    const url = new URL(origin + target);
    if (WORLD_PAGE.test(url.pathname)) continue;
    if (await staticFile(url.pathname)) continue;
    try {
      if (await probe(url)) continue;
    } catch (error) {
      console.error(`Probe failed: ${target}: ${error.message}`);
    }
    broken.push(target);
  }
  const failures = broken.flatMap((target) => [...references.get(target)]);
  if (failures.length) {
    console.error(`link-check: ${failures.length} broken internal link(s):`);
    for (const failure of failures) console.error('  ' + failure);
    process.exitCode = 1;
  } else {
    console.log(`link-check OK: ${checked} internal links across ${pages} pages, 0 broken`);
  }
} finally {
  server.close();
  server.closeAllConnections();
}

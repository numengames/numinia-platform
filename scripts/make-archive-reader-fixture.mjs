// Cut the committed, hermetic snapshot of numinia.org's built site —
// apps/store/fixtures/archive-reader/numen-games/ — out of a real build
// (SUMA_DIST, the web/dist of numinia-archive), in the same shape the fetch
// step writes into .lore: manifest.json, pages/, wayfinder/, styles/, md/,
// chrome/, assets/. A few pages (the home, a book-like view, a series index,
// the open-books tool and four documents that declare CC0-1.0), the CSS and
// JS they load, icons.svg, the open-books CSV. No pagefind index and no
// fonts (no binaries in git): the fixture is for builds and tests, not for
// looking at.
//
//   node scripts/make-archive-reader-fixture.mjs
//
// Documents keep their own licence per file; the site's code (MIT) and the
// markup it drew are annotated in REUSE.toml.

import { join } from 'node:path';
import { DEFAULT_SUMA_DIST, commitOf, transplant } from './archive-transplant.mjs';

const dist = process.env.SUMA_DIST ?? DEFAULT_SUMA_DIST;
const out = join('apps/store', 'fixtures', 'archive-reader', 'numen-games');

const PAGES = new Set([
  '/',
  '/core',
  '/map',
  '/principles',
  '/system/open-books',
  '/principles/pri-001-welcome-to-numinia',
  '/standards/std-004-the-header',
  '/standards/std-009-which-rule-wins',
  '/procedures/pro-005-escalation',
]);
const ASSETS = [
  /^_astro\/map\.[^/]+\.css$/,
  /^_astro\/(Layout|SpeechPlayer|open-books|page|CookieNotice)[.-][^/]*\.(css|js)$/,
  /^icons\.svg$/,
  /^favicon\.svg$/,
  /^system\/open-books\.csv$/,
];

const { counts } = transplant({
  dist,
  out,
  source: { repo: 'numengames/numinia-archive', ref: 'main', commit: commitOf(dist) },
  only: PAGES,
  keepAsset: (rel) => ASSETS.some((re) => re.test(rel)),
});
console.log(`make-archive-reader-fixture: ${JSON.stringify(counts)}`);

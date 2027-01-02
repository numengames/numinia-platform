/**
 * Performance gate (MISSION-017): the numbers that made the city fast stay
 * pinned. Budgets follow Sistema §13.2 (<1MB initial) and the measured
 * baseline of 2026-08-16 (archive 2.4MB→468KB after the thumbnail bake).
 * Layer 0/1 pages ship ZERO JavaScript — the constitution's SSG promise
 * made mechanical. CLS tolerates the typing headline (§10 flagship) but
 * never the 0.1 "needs improvement" line.
 */

import { expect, test, type Page } from '@playwright/test';

interface Budget {
  readonly path: string;
  readonly totalKB: number;
  readonly jsKB: number;
  readonly imgKB: number;
}

// Total budgets carry ~25% headroom over the measured baseline; JS budgets
// are exact promises (zero means zero).
const BUDGETS: readonly Budget[] = [
  // The front door of the communities platform (2026-10-14): the featured
  // community's illustration, the three seals and the city rituals' pictures
  // (~363KB measured; the cards without a picture draw a monogram, no art,
  // to keep it there). 0→30 KB of external JS on 2026-11-08 (MIS-269): the
  // site's scripts no longer ride inline in the HTML, because the CSP lists
  // the hash of each inline script and cannot list them all (36 hashes ≈ 2400
  // characters; Cloudflare allows 2000 per header line). Measured 24 KB in 17
  // small deferred, immutable-cached files, instead of 32.7 KB inline: the
  // same code, now external. Reverting MIS-269 restores 0.
  // Raised 30→32 on 2026-12-09 (sorting the strip): a signed-in visitor's strip loads one more
  // file (strip-sort.ts: the order, folders and dragging), so the code is not on this page when
  // nobody is signed in; what rides here is the strip's call to it and the way Vite wraps a
  // lazy import (its 1.8KB preload helper). Measured 31.1KB (28.8KB before), 30.8KB on /es/.
  // Raised 32→33 on 2026-12-09 (the search dialog, local line): the dialog's click door rides on
  // every chromed page (its behaviour, scripts/search-dialog.ts, and the city's search,
  // lib/search-core.ts, are fetched on the first opening only); measured 33KB on both.
  // 33→34 on 2026-12-29 (the shared list bar): the tooltips serve the bar's icons too and the
  // «Create» door says what it opens for an Oracle, ~0.4KB on every chromed page; measured 34KB.
  // 34→39 on 2026-12-29 (the common pieces): the wait bar of the screen change, the phone sheet's
  // keyboard and the Listen door ride on every chromed page, with ~24KB of shared styles and
  // ~6KB of the reader's, before compression; measured 39KB of script and 683KB in all.
  // 39→40 on 2026-12-30 (communities inside): a visitor's menu asks which sections a community has
  // off, and the one read of the balance is shared with the panel and dropped on sign-out;
  // under 1KB on every chromed page, measured 40KB.
  // Raised 720→1020 with the community rooms: the cover draws encounters and communities with
  // the deck card, which brings its two faces (~325KB). Measured 1013KB; lighter faces would
  // bring it back.
  // JS 40→139 and total 1020→1150 on 2026-12-31 («Ahora», the front page as one list): it now
  // carries the shared head, list bar and cards, as /mundos/ (107KB of script) and /legal/ (95KB)
  // do, plus the list's own reader, fetched after the page has loaded. The sphere shows a picture
  // drawn at random, so a visit weighs up to 1130KB, 190 to 330KB of it images.
  { path: '/', totalKB: 1150, jsKB: 139, imgKB: 335 },
  { path: '/es/', totalKB: 1150, jsKB: 139, imgKB: 335 },
  // The Bazaar (v0.83.0) — the one door to the goods; the Archive's index
  // and the Gallery (zero-JS pages, 620/450KB) went out with it. It is the
  // Finder's island rethought: React and the island (~211KB, the 3D viewer
  // only on «See it in 3D»), the first rows of baked thumbnails lazily
  // (~301KB), ~750KB in all (measured on the fixture, 1280×720).
  // JS raised 230→250 on 2026-10-20 (React 19.2→19.3, v0.150.0): react-dom's
  // client chunk grew 56→65KB gzipped (ViewTransition, Fragment refs, Trusted
  // Types ride in it); measured 242KB. Library weight, not feature creep.
  // 250→275 on 2026-11-08 (MIS-269): the chrome's scripts are external now;
  // measured 261KB.
  // 275→276 on 2026-12-09 (the search dialog's click door, see «/» above); measured 276KB.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 278KB of script.
  // +1KB of script on 2026-12-30 (communities inside, see «/» above): measured 279KB.
  // +1KB of script on 2027-01-02 (the shared reader's books, and the Lab's test screens in
  // the shared chunks); measured 280KB.
  { path: '/bazaar/', totalKB: 940, jsKB: 280, imgKB: 380 },
  // «Cómo funciona» took the old /city/ line (v0.83.0): text, six templates
  // and one lazy illustration of the city's story. 0→25 KB of external JS
  // on 2026-11-08 (MIS-269, see «/» above); measured 19 KB.
  // Raised 25→27 on 2026-12-09 (sorting the strip, see «/» above); measured 26.2KB.
  // 27→28 on 2026-12-09 (the search dialog's click door, see «/» above); measured 28KB.
  // 28→29 on 2026-12-29 (the shared list bar, see «/» above); measured 29KB.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 32KB of script.
  // +1KB of script on 2026-12-30 (communities inside, see «/» above): measured 33KB.
  // JS 33→104 and total 420→840 on 2026-12-31 (the guide, the questions and the help as one list):
  // it now carries the shared head, list bar and cards, as /mundos/ and /legal/ do. Measured 104KB
  // of script and 836KB in all, the same on six visits.
  // +1KB of script on 2027-01-02 (community rules in the shared reader): measured 105KB.
  { path: '/how-it-works/', totalKB: 840, jsKB: 105, imgKB: 160 },
  // 260→270 on 2026-10-17 (v0.126.0, «Seguir»): the chrome's inline scripts
  // (counters, the bell's dot, follows) ride on every page; /lap/ measured 261KB.
  // 270→275 on 2026-12-09 (the opening screen): its head script (~2.4KB), its
  // markup with Khepri (~1.6KB) and its rules (~2.2KB, in the page stylesheet)
  // ride on every page, ~6.2KB raw (~2.5KB gzipped); /lap/ measured 272KB.
  // JS 30→33 and total 275→290 on 2026-12-09 (the strip of places): the strip's and the
  // menu's two scripts and the three tiny modules they share (the organization in the
  // address, the wallet's accounts, the one read of /api/saldo) ride on every chromed page,
  // 4.3KB raw, with their markup and styles; /lap/ measured 31.4KB of script and 281KB in
  // all before the opening screen, 286KB with it (the landing 28.9KB of script, still under
  // its own 30; it was 37KB while the strip pulled the whole of lib/belong and lib/panel in
  // with it).
  // JS 33→35 and total 290→295 on 2026-12-09 (sorting the strip, see «/» above): its markup for
  // folders (~1.1KB of HTML), their styles (~1.3KB) and the strip's lazy call; measured 33.7KB of
  // script and 290.9KB in all.
  // JS 35→40 on 2026-12-09 (the L.A.P.'s own page, local line): its script reads the balance, the
  // roles and the follows into the sheet and the name onto the card (lib/accounts-read.ts,
  // lib/belong-orgs.ts and lib/profile-name.ts, the register's vocabulary left out); measured 40KB.
  // Total 295→305 with it (the strip, the menu and the search dialog ride on every page too); measured 304KB.
  // JS 40→42 on 2026-12-29 (one tooltip for the menu, the strip and the list bar): measured 41KB.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 44KB of script and 336KB in all.
  // +1KB of script on 2026-12-30 (communities inside, see «/» above): measured 45KB.
  // +2KB: the community menu, the balance and the administration (measured 338KB).
  { path: '/lap/', totalKB: 339, jsKB: 45, imgKB: 10 },
  // The book plane pays for its paper: four self-hosted Alegreya faces +
  // Geist + the grain put the cover at ~706KB (measured 2026-08-18), all
  // immutable-cached statics — while the reader itself stays at ~6KB JS.
  // JS 30→50 on 2026-12-09 («Listen», local line): the player that reads a chapter aloud with its
  // light on the word, its dock, ruler and place kept (scripts/speech-player.ts, 18KB) rides with
  // the reader; measured 50KB.
  // Total 780→860 with it and with the chrome every page now carries (strip of places, menu,
  // search dialog, the player's dock and its rules); measured 857KB.
  // JS 50→58 on 2026-12-29 (the shared listening bar, which follows the text and keeps the
  // reader's place and speed): measured 57KB.
  // JS 58→104 and total 860→1160 on 2026-12-29 (the Codex as one list): its front page is now the
  // shared head, bar and cards, as /legal/ is (95KB of script there), with 53 cards in its HTML
  // (522KB before compression). A third of the script is the head's drawing, fetched after the
  // page has loaded. Measured 103KB and 1150KB. The reader keeps a line of its own below.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 107KB of script.
  // +1KB on 2027-01-02 (the cover on the shared reader); measured 108KB of script.
  { path: '/lap/codex/', totalKB: 1160, jsKB: 108, imgKB: 12 },
  // A chapter (2026-12-29): the four book faces and the same drawing; measured 72KB and 898KB.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 917KB in all.
  // JS 73→108 and total 918→1040 on 2027-01-02 (measured 1031 and 1033KB on two runs): a chapter is now read in the shared reader,
  // with its toolbar (search, chapters, listen), the same script the cover carries.
  { path: '/lap/codex/introduccion/', totalKB: 1040, jsKB: 108, imgKB: 10 },
  // Raised 280→290 on 2026-12-09 (the strip of places): its markup, its 4.3KB of
  // script and the shell's styles ride on every chromed page; measured 283KB.
  // Raised 290→296 on 2026-12-09 (sorting the strip): the folders' markup and styles and the
  // strip's lazy call ride on every chromed page (~4.7KB); measured 293.6KB.
  // Raised 296→302 on 2026-12-09 (the search dialog, local line): its markup, the icons of its
  // kinds and its rules ride on every chromed page; measured 302KB.
  // Raised 302→303 on 2026-12-29 (the shared list bar, see «/» above); measured 303KB.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 33KB of script and 324KB in all.
  // +1KB of script on 2026-12-30 (communities inside, see «/» above): measured 34KB.
  { path: '/lap/portals/', totalKB: 325, jsKB: 34, imgKB: 10 },
  // Raised 280→300 (2026-08-18, MIS-085 D): the v0.6.0 rules engine ships
  // with the island — enabling matrix, position mechanics (id-only facts,
  // ~4KB) and the gear control. Feature weight with a name, not creep.
  // Raised 480→495 (2026-09-29): the house look as numinia.org draws it —
  // the night sky, the phone menu and a Phosphor icon per bar entry — rides
  // on every chromed page; this one sat closest to its line (485KB).
  // Raised 495→515 (2026-10-14, the app shell): the sidebar, the top bar's
  // ⋮ menu, the phone's tab bar and the folded footer ride on every page
  // (measured 504KB here; the island itself did not change).
  // Raised 515→522 (2026-10-14, Pablo's walkthrough): the sheet laid out —
  // its head with the portrait, the blank sheet's one door, the identity in
  // groups, the dots — and the manual's sheet opened in a panel (~0.8KB of
  // script; its text comes from the Codex page on demand). Measured 515.5KB
  // (511.8KB before); the page's HTML shrank, the island grew ~3KB.
  // Raised 522→535 on 2026-12-09 (the strip of places): its markup, its 4.3KB of
  // script and the shell's styles ride on every chromed page; measured 529KB.
  // Raised 535→542 on 2026-12-09 (sorting the strip, see /lap/portals/): measured 539.3KB.
  // Raised 542→550 on 2026-12-09 (the search dialog, see /lap/portals/): measured 550KB.
  // Raised on 2026-12-29 (the common pieces, see «/» above): measured 581KB in all.
  // JS 300→367 on 2026-12-30 (the character as cards): the page now carries the shared head,
  // list bar and cards, as the Codex front page does; measured 367KB of script
  // and 883KB in all, of which the Alegreya face is 158KB and the page's HTML 128KB.
  // JS 367→372 and total 883→888 on 2026-12-30 (with communities, see «/» above): the shared list
  // also draws the communities' cards (~4KB); measured 372KB and 888KB.
  { path: '/lap/character/', totalKB: 888, jsKB: 372, imgKB: 10 },
  // The login page carries the wallet vendor — the one sanctioned heavy page,
  // still under the 1MB line. It grows past it only with a written reason.
  // Written reason (2026-10-14): the app shell above, measured 1028KB; the
  // wallet vendor is unchanged. Raised 1040→1050 the same day, with the
  // balanced two-column door and the wallet's permission line (Pablo's
  // walkthrough): measured 1039.6KB, a hair under the old line.
  // Raised 1050→1062 on 2026-10-16 (v0.112.0, «La ciudad y tú»): the chrome's
  // two rails, the phone's bar and «Tú» sheet and their menus are in every
  // page's HTML (~11KB more markup than the sidebar and top bar); measured
  // 1051KB, the wallet vendor unchanged.
  // Raised 1062→1100 on 2026-10-20 (React 19.2→19.3, v0.150.0): the same
  // react-dom growth (+8KB gzipped) lands in the wallet page's bundle; the
  // wallet vendor is unchanged. Measured 1090KB.
  // Raised 1100→1110 on 2026-12-09 (the strip of places): the same chrome weight
  // as above; measured 1103KB, the wallet vendor unchanged.
  // Raised 1110→1116 on 2026-12-09 (sorting the strip, see /lap/portals/): measured 1111.6KB.
  // Raised 1116→1128 on 2026-12-09 (the search dialog, see /lap/portals/): measured 1128KB.
  { path: '/lap/session/', totalKB: 1128, jsKB: 900, imgKB: 10 },
];

interface Weight {
  readonly js: number;
  readonly img: number;
  readonly total: number;
}

/** Opens a page and weighs everything it fetched, in KB. */
async function weigh(page: Page, path: string): Promise<Weight> {
  const sizes = { js: 0, img: 0, total: 0 };
  page.on('response', async (response) => {
    const body = await response.body().catch(() => Buffer.alloc(0));
    sizes.total += body.length;
    const type = response.request().resourceType();
    if (type === 'script') sizes.js += body.length;
    if (type === 'image') sizes.img += body.length;
  });
  await page.goto(path, { waitUntil: 'networkidle' });
  const kb = (n: number): number => Math.round(n / 1024);
  return { js: kb(sizes.js), img: kb(sizes.img), total: kb(sizes.total) };
}

for (const budget of BUDGETS) {
  test(`weight budget: ${budget.path}`, async ({ page }) => {
    const weight = await weigh(page, budget.path);
    expect(weight.js, `${budget.path} ships ${weight.js}KB of JS`).toBeLessThanOrEqual(budget.jsKB);
    expect(weight.img, `${budget.path} ships ${weight.img}KB of images`).toBeLessThanOrEqual(
      budget.imgKB,
    );
    expect(weight.total, `${budget.path} weighs ${weight.total}KB`).toBeLessThanOrEqual(
      budget.totalKB,
    );
  });
}

// The same Bazaar on a density-2 screen — a phone, a Retina laptop — which
// takes the 480px cut of every card, not the 1x one (v0.91.0: the gate had
// only ever measured density 1). Under Playwright's Chromium every lazy card
// loads, even those 2200px below the fold, so this is the worst case, pinned.
// Measured 573KB of images, 1049KB in all; AVIF at the same look would be ~310KB — the next
// lever, with a <picture> fallback, if this line ever has to come down.
test.describe('on a density-2 screen', () => {
  test.use({ deviceScaleFactor: 2 });
  test('weight budget: /bazaar/ with the 480px cards', async ({ page }) => {
    const weight = await weigh(page, '/bazaar/');
    expect(weight.js, `/bazaar/ ships ${weight.js}KB of JS`).toBeLessThanOrEqual(280);
    expect(weight.img, `/bazaar/ ships ${weight.img}KB of images`).toBeLessThanOrEqual(640);
    expect(weight.total, `/bazaar/ weighs ${weight.total}KB`).toBeLessThanOrEqual(1180);
  });
});

test('layout stays still: CLS under 0.1 on the landing', async ({ page }) => {
  await page.addInitScript(() => {
    (window as { __cls?: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceEntry[] &
        { value: number; hadRecentInput: boolean }[]) {
        if (!entry.hadRecentInput) (window as { __cls?: number }).__cls! += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/es/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const cls = await page.evaluate(() => (window as { __cls?: number }).__cls ?? 0);
  expect(cls, `CLS ${cls.toFixed(3)}`).toBeLessThan(0.1);
});

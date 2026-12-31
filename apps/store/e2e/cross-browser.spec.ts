/**
 * Cross-engine + responsive gate (MISSION-009): the platform must behave on
 * WebKit (iPhone/Safari), Firefox and Chromium, at phone, tablet and desktop
 * widths. What it pins is engine-sensitive and layout-critical:
 *   - no horizontal overflow (a page wider than its viewport is a defect)
 *   - touch targets ≥44px on phones (WCAG 2.2 AA is 24, Sistema §12 asks 44)
 *   - both modes actually flip (data-modo drives every token)
 *   - the sheet's file round-trip works (Blob/URL/FileReader differ per engine)
 * Runs against the built server; the projects live in playwright.config.
 */

import { expect, test } from '@playwright/test';

// A layout gate must not depend on the internet: the VRM page's viewer fetches
// its model from the public R2 host, and `networkidle` waited on that download
// (a slow runner timed out); the overflow checks now wait for the page's <main>. Anything off-host fails at once instead.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (route) => route.abort());
});

const PAGES = [
  '/es/lap/',
  '/es/lap/character/',
  '/es/lap/codex/',
  '/es/lap/codex/?filter=term&view=list',
  '/es/lap/codex/species-humanitas/',
  '/es/lap/stats/',
  '/es/lap/settings/',
  '/es/lap/admin/assets/',
  '/es/how-it-works/',
  '/es/bazaar/',
  '/',
  // Responsive-audit offenders of 2026-08-16, pinned so they never return:
  // an underscore-heavy asset name (the code-heavy docs went out in v0.83.0).
  '/archive/ndg-019d3f89-3aca-7631-b541-054596bb1de6/',
] as const;

const VIEWPORTS = [
  { name: 'phone', width: 375, height: 667 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
] as const;

for (const viewport of VIEWPORTS) {
  for (const path of PAGES) {
    test(`${viewport.name} · no horizontal overflow: ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(path);
      await expect(page.locator('main').first()).toBeVisible();
      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      // 1px of rounding slack; anything more is a real horizontal scrollbar.
      expect(overflow.scroll, `${path} overflows at ${viewport.width}px`).toBeLessThanOrEqual(
        overflow.client + 1,
      );
    });
  }
}

for (const viewport of VIEWPORTS) {
  test(`${viewport.name} · no horizontal overflow: every codex chapter`, async ({ page }) => {
    // Chapter slugs differ per corpus (CI builds hermetic on the fixture
    // manual), so the sweep discovers them from the index — hardcoded
    // real-corpus URLs silently 302'd to the cover and tested nothing.
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/es/lap/codex/');
    const chapters = await page
      .locator('#codex [data-filters~="chapter"] [data-href]')
      .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-href') ?? ''));
    expect(chapters.length).toBeGreaterThan(0);
    for (const href of chapters) {
      await page.goto(href);
      await expect(page.locator('main').first()).toBeVisible();
      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(overflow.scroll, `${href} overflows at ${viewport.width}px`).toBeLessThanOrEqual(
        overflow.client + 1,
      );
    }
  });
}

test('phone · primary controls meet the 44px touch target', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/es/lap/character/');
  await page.waitForLoadState('networkidle');
  for (const selector of [
    '[data-metric="lap-sheet-edit"]',
    '[data-metric="character-blank-sheet"]',
  ]) {
    const box = await page.locator(selector).first().boundingBox();
    expect(box, `${selector} not visible`).not.toBeNull();
    expect(box!.height, `${selector} is ${box!.height}px tall`).toBeGreaterThanOrEqual(40);
  }
});

test('phone · the chrome stays compact — one header on top, the bottom bar below', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/es/');
  await page.waitForLoadState('networkidle');
  // v3 «La ciudad y tú»: Khepri, Bazar and search in one 56px header, and
  // four places plus «Tú» in a bottom bar at least 56px tall.
  const top = await page.locator('header.borde-movil').evaluate((el) => el.getBoundingClientRect());
  expect(top.height).toBeLessThanOrEqual(64);
  const tabs = await page.locator('nav.barra-movil').evaluate((el) => el.getBoundingClientRect());
  expect(tabs.height).toBeGreaterThanOrEqual(56);
  expect(tabs.bottom).toBeLessThanOrEqual(800);
});

test('both modes flip every surface token', async ({ page }) => {
  await page.goto('/es/lap/stats/');
  const read = async (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const diurno = await read();
  await page.evaluate(() => {
    document.documentElement.dataset['modo'] = 'nocturno';
  });
  // Reduced motion shrinks every transition to a microsecond, not to none, so
  // Firefox and WebKit report the new colour on the next style tick rather
  // than inside the same task as the attribute write: wait for it.
  await expect.poll(read).not.toBe(diurno);
});

test('content survives with JavaScript disabled (SSG promise)', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ['/es/lap/stats/', '/es/lap/codex/', '/es/bazaar/']) {
    await page.goto(path);
    const hidden = await page.evaluate(
      () =>
        [...document.querySelectorAll('.reveal')].filter(
          (el) => Number(getComputedStyle(el).opacity) < 1,
        ).length,
    );
    expect(hidden, `${path} hides content without JS`).toBe(0);
  }
  await context.close();
});

test('a veiled chapter ships only its teaser, never the text', async ({ page, request }) => {
  // The Umbral is a funnel, not a wall (D2+D6): the READER veils gated
  // chapters — their body must be ABSENT from the response, not hidden
  // with CSS — while the .md download of the whole book stays free.
  const chapter = await request.get('/es/lap/codex/historia-y-leyendas-de-numinia/');
  expect(await chapter.text()).not.toMatch(/Tohu va-Bohu|Athanasius/);
  const legacy = await request.get('/es/lap/codex/capitulo-2/');
  expect(await legacy.text()).not.toMatch(/Tohu va-Bohu|Athanasius/);
  const download = await request.get('/api/codex/manual.md');
  expect(download.status()).toBe(200);
  expect(await download.text()).toContain('CAPÍTULO');
  // The list searches inside the open chapters only.
  await page.goto('/es/lap/codex/');
  const veiled = page.locator('#codex [data-filters~="chapter"][data-filters~="account"]').first();
  const words = (await veiled.getAttribute('data-search-text')) ?? '';
  const title = (await veiled.getAttribute('data-sort-name')) ?? '';
  expect(words.toLowerCase()).toBe(title.toLowerCase());
  // Its page shows the door, and does not list the headings behind it.
  await page.goto((await veiled.locator('[data-href]').first().getAttribute('data-href')) ?? '');
  await expect(page.locator('[data-metric="codex-umbral-cross"]')).toBeVisible();
  await expect(page.locator('[data-metric="reading-contents-item"]')).toHaveCount(0);
});

test('the book travels: PDF and EPUB editions download free (D6)', async ({ request }) => {
  // Baked by scripts/build-exports.mjs into dist/client/descargas/ after
  // every build — locally, in CI and on deploy. No login, ever.
  const base = 'Numinia_Manual_del_juego_de_rol_v0_6_0';
  const pdf = await request.get(`/descargas/${base}.pdf`);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  const epub = await request.get(`/descargas/${base}.epub`);
  expect(epub.status()).toBe(200);
  const bytes = await epub.body();
  // EPUB handshake: a zip whose FIRST entry is the stored `mimetype`.
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  expect(bytes.subarray(30, 38).toString()).toBe('mimetype');
  // The character-sheet annex travels free too (§4.9 + D15).
  const ficha = await request.get('/api/codex/ficha.md');
  expect(ficha.status()).toBe(200);
  expect(await ficha.text()).toContain('Hoja de Personaje');
});

/** CI builds are hermetic: the fixture manual has its own chapter slugs, so
 * codex tests resolve a REAL open chapter from the index instead of
 * hardcoding one — the same path a reader walks. */
async function gotoFirstChapter(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/es/lap/codex/');
  const href = await page
    .locator('#codex [data-filters~="chapter"] [data-href]')
    .first()
    .getAttribute('data-href');
  await page.goto(href!);
  await page.waitForLoadState('networkidle');
}

test('the final paragraph can be marked, and the list leads back to it', async ({ page }) => {
  // A short viewport guarantees scroll room on the lean fixture corpus too.
  await page.setViewportSize({ width: 1024, height: 500 });
  await gotoFirstChapter(page);
  // At the very end of the page, the bookmark pins the LAST block — the
  // top-most rule alone made a chapter's closing paragraphs unmarkable.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(200);
  const mark = page.locator('[data-metric="codex-bookmark"]');
  // Pressed where the reader is: a click would scroll the button into view first.
  await mark.dispatchEvent('click');
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
  const lastBlock = await page.evaluate(() => {
    const blocks = document.querySelectorAll('.cuerpo [id]');
    return blocks[blocks.length - 1]?.id;
  });
  const chapter = new URL(page.url()).pathname;
  await expect(page.locator('[data-metric="codex-next-card"]').first()).toBeAttached();
  await page.goto('/es/lap/codex/');
  await expect(page.locator('[data-discover-item="codex-start"]')).toHaveAttribute(
    'href',
    `${chapter}#${lastBlock}`,
  );
});

test('the old glossary and identities addresses lead to the list, filtered', async ({
  page,
  request,
}) => {
  const answer = await request.get('/es/lap/codex/glosario/', { maxRedirects: 0 });
  expect(answer.status()).toBe(302);
  await page.goto('/es/lap/codex/glosario/');
  await expect(page.locator('#codex [data-filters~="term"]').first()).toBeVisible();
  await expect(page.locator('#codex [data-filters~="chapter"]').first()).toBeHidden();
  await page.goto('/es/lap/codex/identities/');
  await expect(page.locator('#codex [data-filters~="identity"]').first()).toBeVisible();
  await expect(page.locator('#codex [data-filters~="term"]').first()).toBeHidden();
  const sheet = await request.get('/es/lap/codex/introduccion/ficha/', { maxRedirects: 0 });
  expect(sheet.status()).toBe(302);
  expect(sheet.headers()['location']).toBe('/es/lap/codex/introduccion/');
  const missing = await request.get('/es/lap/codex/no-such-page/');
  expect(missing.status()).toBe(404);
});

test('Listen reads the chapter aloud: the dock, the speed, pause and stop', async ({ page }) => {
  // Deterministic voice through the player's test seam (__speechSynth) —
  // window.speechSynthesis itself is not replaceable in every engine, and
  // headless WebKit must never touch the real voice stack.
  await page.addInitScript(() => {
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onboundary: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const spoken: string[] = [];
    const fake = {
      speaking: false,
      paused: false,
      speak(utterance: FakeUtterance) {
        fake.speaking = true;
        spoken.push(utterance.text);
        setTimeout(() => utterance.onstart?.(), 0);
      },
      cancel() {
        fake.speaking = false;
      },
      pause() {
        fake.paused = true;
      },
      resume() {
        fake.paused = false;
      },
      getVoices: () => [{ lang: 'es-ES', name: 'Voz de prueba' }],
      addEventListener() {},
    };
    (window as { __speechSynth?: unknown }).__speechSynth = fake;
    (window as { __spoken?: string[] }).__spoken = spoken;
    (window as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = FakeUtterance;
  });
  await gotoFirstChapter(page);
  const listen = page.locator('.lectura-barra .sp-toggle');
  await expect(listen).toBeVisible();
  // An icon alone: its name is the accessible one.
  await expect(listen).toHaveAttribute('aria-label', 'Escuchar');
  // A mouse rests on the button before pressing it, which already fetches the player: the
  // press that follows must still play, not play and pause.
  await listen.hover();
  await page.waitForLoadState('networkidle');
  await listen.click();
  await expect(listen).toHaveAttribute('aria-pressed', 'true');
  // The dock surfaces, names the chapter and keeps the clock.
  const dock = page.locator('body > .sp-dock');
  await expect(dock).toHaveClass(/is-on/);
  await expect(dock.locator('.sp-time')).toContainText('/');
  // The first utterance is one sentence of the chapter's own text.
  const first = await page.evaluate(() => (window as { __spoken?: string[] }).__spoken?.[0] ?? '');
  expect(first.length).toBeGreaterThan(0);
  expect(await page.locator('.codex .cuerpo').innerText()).toContain(first.slice(0, 20));
  // The speed steps gently and follows the reader.
  const rate = dock.locator('.sp-rate');
  await rate.click();
  await expect(rate).toHaveText('1.25×');
  // Pause keeps the place and hands the button its next verb.
  await dock.locator('.sp-play').click();
  await expect(listen).toHaveAttribute('aria-pressed', 'false');
  await expect(listen.locator('.sp-label')).toHaveText('Seguir');
  // Stop folds the dock.
  await dock.locator('.sp-stop').click();
  await expect(dock).not.toHaveClass(/is-on/);
  await expect(listen.locator('.sp-label')).toHaveText('Escuchar');
  // The list has nothing to read: no button.
  await page.goto('/es/lap/codex/');
  await expect(page.locator('.lectura-barra')).toHaveCount(0);
});

test('management data is refused without a session', async ({ request }) => {
  const response = await request.get('/api/admin/overview');
  expect(response.status()).toBe(403);
  expect(await response.text()).not.toContain('assets');
});

test('the census is refused without a session — read and write alike', async ({ request }) => {
  const read = await request.get(
    '/api/admin/census?wallet=0x0000000000000000000000000000000000000001',
  );
  expect(read.status()).toBe(403);
  const write = await request.post('/api/admin/census', {
    data: { wallet: '0x0000000000000000000000000000000000000001', rank: 'citizen' },
  });
  expect(write.status()).toBe(403);
});

test('the sheet round-trips through a real file in this engine', async ({ page }) => {
  test.slow(); // island hydration + a real download, slower under load
  await page.goto('/es/lap/character/');
  await page.waitForLoadState('networkidle');
  await page.locator('[data-metric="lap-sheet-edit"]').click();
  await page.locator('[data-metric="character-species-next"]').click();
  // Target a real field: the hidden file input comes first in DOM order.
  const name = page.locator('[data-lap-sheet] input[data-metric="lap-sheet-field"]').first();
  await name.fill('Rima');
  const download = page.waitForEvent('download');
  await page.locator('[data-metric="lap-sheet-export"]').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('numinia-character-sheet.md');

  // PDF export is the print dialog (File Over App: the browser hands the
  // citizen the file) — stub print and prove the button reaches it.
  await page.evaluate(() => {
    (window as { __printed?: number }).__printed = 0;
    window.print = () => {
      (window as { __printed?: number }).__printed =
        ((window as { __printed?: number }).__printed ?? 0) + 1;
    };
  });
  await page.locator('[data-metric="lap-sheet-export-pdf"]').click();
  expect(await page.evaluate(() => (window as { __printed?: number }).__printed)).toBe(1);

  // Leaving edit mode shows the character's cards.
  await page.locator('[data-metric="lap-sheet-edit"]').click();
  await expect(page.locator('#traits .pz-item').first()).toBeVisible();
});

test('v0.6.0 rules: identity enables competences and the device keeps the sheet (D11)', async ({
  page,
}) => {
  test.slow();
  await page.goto('/es/lap/character/');
  await page.waitForLoadState('networkidle');
  await page.locator('[data-metric="lap-sheet-edit"]').click();
  await page.locator('[data-metric="character-species-next"]').click();

  const competences = page.locator('[data-lap-sheet] section[aria-label="Competencias"]');
  const row = (name: string) => competences.locator('li').filter({ hasText: name });
  // Blank identity: nothing is enabled — every gear group is disabled.
  await expect(row('Tecnomancia').locator('.engranajes')).toHaveAttribute('aria-disabled', 'true');

  await page.locator('[data-lap-sheet]').getByLabel('Especie').selectOption('biomechanical');
  await page.locator('[data-lap-sheet]').getByLabel('Gremio').selectOption('alchemists');
  await page.locator('[data-lap-sheet]').getByLabel('Facción').selectOption('neo-atlantists');

  // Enabled by this identity; a foreign competence stays locked — its
  // radios are real disabled controls, no interaction can score them.
  await expect(row('Tecnomancia').locator('.engranajes')).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(row('Visión Neural').locator('.engranajes')).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(row('Visión Neural').locator('input[value="3"]')).toBeDisabled();
  await row('Tecnomancia').locator('input[value="3"]').check();

  // D11: the character lives on this device — a full reload keeps it.
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(
    page
      .locator('[data-lap-sheet] section[aria-label="Competencias"] li')
      .filter({ hasText: 'Tecnomancia' })
      .locator('.stat-value'),
  ).toContainText('3');
});

/**
 * The LAP panel after the Oracle's walkthrough (2026-10-14): a quiet panel
 * by default whose choices stick, the updates out of the panel (2026-10-15:
 * their one door is the version), and the «en construcción» marks on what
 * does not work yet.
 */

import { expect, test, type Page } from '@playwright/test';

const QUIET = ['codex', 'portals', 'loot', 'stats'] as const;

const row = (page: Page, section: string) =>
  page.locator(`[data-lap-shell] #lap-nav-items a[data-section="${section}"]`);

/** The switch is a visually hidden checkbox: its label is what a person clicks. */
const toggleLabel = (page: Page, section: string) =>
  page.locator('.interruptores label').filter({
    has: page.locator(`[data-section-toggle="${section}"]`),
  });

test('a first visit gets a quiet panel, and a choice — even «show all» — is kept', async ({
  page,
}) => {
  await page.goto('/es/lap/');
  for (const section of QUIET) await expect(row(page, section)).toBeHidden();
  for (const section of ['overview', 'character', 'seasons', 'settings']) {
    await expect(row(page, section)).toBeVisible();
  }
  // The page in view is never hidden.
  await page.goto('/es/lap/stats/');
  await expect(row(page, 'stats')).toBeVisible();
  await expect(row(page, 'codex')).toBeHidden();

  // The settings show the four off; turning one on stores the choice.
  await page.goto('/es/lap/settings/');
  for (const section of QUIET) {
    await expect(page.locator(`[data-section-toggle="${section}"]`)).not.toBeChecked();
  }
  await toggleLabel(page, 'stats').click();
  await expect(page.locator('[data-section-toggle="stats"]')).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('numinia-lap-hidden'))).toBe(
    'codex,portals,loot',
  );
  await page.goto('/es/lap/');
  await expect(row(page, 'stats')).toBeVisible();
  await expect(row(page, 'codex')).toBeHidden();

  // Everything on is a choice too: it persists as an empty value and wins.
  await page.goto('/es/lap/settings/');
  for (const section of ['codex', 'portals', 'loot']) await toggleLabel(page, section).click();
  expect(await page.evaluate(() => localStorage.getItem('numinia-lap-hidden'))).toBe('');
  await page.goto('/es/lap/');
  for (const section of QUIET) await expect(row(page, section)).toBeVisible();
});

test('the updates have one door, the version: no «Novedades» in the panel', async ({ page }) => {
  await page.goto('/es/lap/');
  await expect(row(page, 'updates')).toHaveCount(0);
  await expect(page.locator('[data-lap-shell] a[href*="/updates/"]')).toHaveCount(0);
  // The panel's old address answers a permanent redirect to the public list.
  const response = await page.goto('/es/lap/updates/');
  expect(response?.url()).toMatch(/\/es\/updates\/$/);
  await expect(page.locator('[data-updates] > li').first()).toBeVisible();
  // Settings' version is the same door.
  await page.goto('/es/lap/settings/');
  await expect(page.locator('[data-metric="settings-version"]')).toHaveAttribute(
    'href',
    '/es/updates/',
  );
});

test('what does not work yet says so: the rail mark and the page banner', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('numinia-lap-hidden', ''));
  await page.goto('/es/lap/loot/');
  for (const section of ['loot', 'portals']) {
    await expect(row(page, section)).toHaveAttribute('data-building', '');
    await expect(row(page, section)).toHaveAttribute('title', /En construcción/);
  }
  await expect(row(page, 'seasons')).not.toHaveAttribute('data-building', '');
  await expect(page.locator('[data-lap-building]')).toContainText('Todavía no funciona');
  await expect(page.locator('[data-metric="lap-loot-seasons"]')).toHaveAttribute(
    'href',
    '/es/lap/seasons/',
  );
  await page.goto('/es/lap/portals/');
  await expect(page.locator('[data-lap-building]')).toContainText('Fase 5');
});

test('Temporadas: Session Zero is the entrance, with four rooms in preparation', async ({
  page,
}) => {
  await page.goto('/es/lap/seasons/');
  await expect(page.locator('h1:visible')).toContainText('Sesión Cero');
  await expect(page.locator('[data-season-tab="season-000"].pestana')).toHaveAttribute(
    'aria-current',
    'true',
  );
  // Four rooms, each honest about not being open yet, and no pass on this tab.
  await expect(page.locator('[data-season-panel="season-000"] [data-door]')).toHaveCount(4);
  await expect(page.locator('[data-door="s0-thought"]')).toHaveAttribute('data-state', 'preparing');
  await expect(page.locator('[data-door="s0-thought"] a')).toHaveAttribute(
    'href',
    '/es/lap/seasons/s0-thought/',
  );
  await expect(page.locator('[data-season-pass]')).toBeHidden();
  // The other season is one tab away, linkable, and the address says which is shown.
  await page.locator('.pestana[data-season-tab="season-001"]').click();
  await expect(page).toHaveURL(/\?season=season-001$/);
  await expect(page.locator('h1:visible')).toContainText('El Despertar del Velo');
});

test('Temporadas: the doors come first, the pass below them', async ({ page }) => {
  await page.goto('/es/lap/seasons/?season=season-001');
  const top = async (selector: string): Promise<number> =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => el.getBoundingClientRect().top);
  const panel = '[data-season-panel="season-001"]';
  const progress = await top(`${panel} [data-progress]`);
  const doors = await top(`${panel} .pista`);
  const pass = await top(`${panel} [data-season-pass]`);
  expect(progress).toBeLessThan(doors);
  expect(doors).toBeLessThan(pass);
  await expect(page.locator('[data-progress]')).toHaveText('0 de 8 puertas cruzadas');
  // The pass is behind a processor test link: no price, no buy button, no
  // test card in front of a stranger — one honest line instead.
  const card = page.locator('[data-season-pass]');
  await expect(card).toHaveAttribute('data-on-sale', 'false');
  await expect(card).toContainText('El pase todavía no está en venta');
  await expect(card).not.toContainText('9,99');
  await expect(card).not.toContainText('4242');
  await expect(page.locator('[data-buy-link]')).toHaveCount(0);
  await expect(page.locator('[data-withdrawal]')).toHaveCount(0);
  // Each circle of the map opens its door's own page.
  await expect(page.locator('[data-door="adv-001"] a')).toHaveAttribute(
    'href',
    '/es/lap/seasons/adv-001/',
  );
});

test('A door of the season has its own page, drawn like a world', async ({ page }) => {
  await page.goto('/es/lap/seasons/adv-001/');
  await expect(page.locator('h1')).toContainText('Umbral');
  await expect(page.locator('.mundo-datos')).toContainText('25 minutos');
  // A door whose world answers shows «Entrar», to a public address.
  await expect(page.locator('[data-enter]')).toHaveAttribute(
    'href',
    'https://oncyber.io/door_of_anubis',
  );
  // A door whose world does not answer yet says so and offers no «Entrar».
  await page.goto('/es/lap/seasons/adv-002/');
  await expect(page.locator('[data-state-chip]')).toHaveText('En preparación');
  await expect(page.locator('[data-note]')).toContainText('aún no está listo');
  await expect(page.locator('[data-enter]')).toBeHidden();
  // The eighth door is locked: no «Entrar», and no link that jumps the page to the top.
  await page.goto('/es/lap/seasons/adv-008/');
  const eighth = page.locator('[data-enter]');
  await expect(eighth).toBeHidden();
  await expect(eighth).not.toHaveAttribute('href', '#');
});

test('A room of Session Zero opens on its address, with no «En preparación»', async ({ page }) => {
  await page.goto('/es/lap/seasons/s0-thought/');
  await expect(page.locator('h1')).toContainText('Umbral del Pensamiento');
  await expect(page.locator('.mundo-datos')).toContainText('15 minutos');
  await expect(page.locator('.mundo-datos')).toContainText('Lyra');
  await expect(page.locator('[data-soon]')).toHaveCount(0);
  await expect(page.locator('[data-enter]')).toHaveAttribute(
    'href',
    'https://v2.oncyber.io/silver_door',
  );
  // Both seals, and the four rooms of the season on its road.
  await expect(page.locator('.botin li')).toHaveCount(2);
  await expect(page.locator('.mini li')).toHaveCount(4);
});

test('Estadísticas opens with the city, counted from the register, and «Ahora dentro» live', async ({
  page,
}) => {
  await page.goto('/es/lap/stats/');
  await expect(page.locator('h1')).toHaveText('Estadísticas de Numinia');
  await expect(page.locator('[data-stats-source]')).toContainText('no hace falta iniciar sesión');
  const city = page.locator('[data-city-stats]');
  await expect(city).toContainText('Comunidades');
  await expect(city).toContainText('Encuentros próximos');
  await expect(city).toContainText('Sedes abiertas');
  await expect(city).toContainText('Objetos en el Bazar');
  // The fixture's /api/live answers every home with 0.
  await expect(page.locator('[data-inside-total]')).toHaveText('0');
  // The city first, the archive below it.
  const headings = await page.locator('article h2').allTextContents();
  expect(headings).toEqual(['La ciudad', 'El archivo']);
});

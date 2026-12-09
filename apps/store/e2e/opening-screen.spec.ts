/**
 * The opening screen (BaseLayout's head script + chrome/OpeningScreen.astro):
 * shown on the first page of a visit only — arriving from outside the site,
 * not a reload, not under automation — it never blocks the page beneath it
 * for assistive technology, and it leaves on its own.
 *
 * Automated browsers announce themselves (navigator.webdriver) and the screen
 * stays away from them, which keeps every other spec and the visual baselines
 * on the page itself. These checks pretend not to be a robot, like the cookie
 * notice's. Fonts are held back for a moment so the screen is on stage long
 * enough to look at.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const FROM_OUTSIDE = 'https://example.org/';

async function asVisitor(context: BrowserContext): Promise<void> {
  await context.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }),
  );
}

async function holdFonts(page: Page, ms: number): Promise<void> {
  await page.route('**/*.woff2', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

test.describe('opening screen', () => {
  test('shows on a first page, speaks, and leaves into the page', async ({ page, context }) => {
    await asVisitor(context);
    await holdFonts(page, 1200);
    await page.goto('/es/', { referer: FROM_OUTSIDE, waitUntil: 'commit' });
    const screen = page.locator('#apertura');
    await expect(screen).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-apertura', /on/);
    // A status landmark with a name; the page beneath stays reachable.
    await expect(screen).toHaveAttribute('role', 'status');
    await expect(screen).toHaveAttribute('aria-label', 'Abriendo Numinia');
    expect(await screen.getAttribute('aria-hidden')).toBeNull();
    expect(await page.locator('body').getAttribute('aria-hidden')).toBeNull();
    // Khepri comes in when the page is not ready at 300 ms.
    await expect(page.locator('html')).toHaveAttribute('data-apertura', /khepri/);
    // It leaves, and nothing of it stays in the page.
    await expect(screen).toHaveCount(0, { timeout: 8_000 });
    await expect(page.locator('html')).not.toHaveAttribute('data-apertura', /.*/);
    await expect(page.getByRole('main')).toBeVisible();
  });

  test('a page inside the visit never shows it', async ({ page, context }) => {
    await asVisitor(context);
    await holdFonts(page, 600);
    await page.goto('/es/', { referer: 'http://localhost:4321/es/bazaar/', waitUntil: 'commit' });
    await expect(page.locator('#apertura')).toBeHidden();
    await expect(page.locator('html')).not.toHaveAttribute('data-apertura', /.*/);
  });

  test('a reload never shows it', async ({ page, context }) => {
    await asVisitor(context);
    await page.goto('/es/', { referer: FROM_OUTSIDE });
    await expect(page.locator('#apertura')).toHaveCount(0, { timeout: 8_000 });
    await holdFonts(page, 600);
    await page.reload({ waitUntil: 'commit' });
    await expect(page.locator('html')).not.toHaveAttribute('data-apertura', /.*/);
  });

  test('automation never sees it', async ({ page }) => {
    await holdFonts(page, 600);
    await page.goto('/es/', { referer: FROM_OUTSIDE, waitUntil: 'commit' });
    await expect(page.locator('#apertura')).toBeHidden();
    await expect(page.locator('html')).not.toHaveAttribute('data-apertura', /.*/);
  });

  test('with reduced motion it only fades — Khepri does not scale', async ({ page, context }) => {
    await asVisitor(context);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await holdFonts(page, 1200);
    await page.goto('/es/', { referer: FROM_OUTSIDE, waitUntil: 'commit' });
    await expect(page.locator('html')).toHaveAttribute('data-apertura', /khepri/);
    const transform = await page
      .locator('.apertura-logo')
      .evaluate((el) => getComputedStyle(el).transform);
    expect(transform).toBe('none');
    await expect(page.locator('#apertura')).toHaveCount(0, { timeout: 8_000 });
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`no WCAG A/AA violation while it is on stage (${scheme})`, async ({ page, context }) => {
      await asVisitor(context);
      await page.emulateMedia({ colorScheme: scheme });
      await holdFonts(page, 1200);
      await page.goto('/es/', { referer: FROM_OUTSIDE, waitUntil: 'commit' });
      await expect(page.locator('html')).toHaveAttribute('data-apertura', /khepri/);
      // Waiting for the 8 s notice would take too long: it is the same
      // markup, so the sentence is put in by hand.
      await page.locator('.apertura-txt').evaluate((el) => {
        el.textContent = document.getElementById('apertura')?.getAttribute('data-t8') ?? '';
      });
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .include('#apertura')
        .analyze();
      const violations = results.violations.map((violation) => ({
        id: violation.id,
        nodes: violation.nodes.map((node) => node.target.join(' ')),
      }));
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });
  }

  test('the keyboard reaches the page while it is on stage', async ({ page, context }) => {
    await asVisitor(context);
    await holdFonts(page, 1200);
    await page.goto('/es/', { referer: FROM_OUTSIDE, waitUntil: 'commit' });
    await expect(page.locator('#apertura')).toBeVisible();
    const skip = page.getByRole('link', { name: 'Saltar al contenido' });
    await skip.focus();
    await expect(skip).toBeFocused();
    expect(await page.locator('#apertura').evaluate((el) => el.querySelector('a, button'))).toBe(
      null,
    );
  });
});

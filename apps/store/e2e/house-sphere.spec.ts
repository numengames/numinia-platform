/**
 * The house's public screens stay clean for axe on a phone and a desktop, by night and by day.
 *
 * The house's own sphere and page (v3 «La esfera y la casa») are no longer on these two
 * addresses: the index gives its corner to the shared «discover» corner (7dafb5f9: «Discover
 * corner shows one item at random per visit») and Numen Games is a community like any other,
 * drawn by CommunityPage with one menu per community (d421a72a). HousePage and its sphere
 * remain only for a community the till's card made (BornCommunityPage), which has no hermetic
 * address; the sphere's drag, keyboard, focus and touch tests and the house-page section test
 * went with the screens they drove.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const INDEX = '/es/communities/';
const HOUSE = '/es/communities/numen-games/';

const VIEWPORTS = [
  { name: 'desktop', width: 1600, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];
const MODES = [
  { name: 'night', colorScheme: 'dark' as const },
  { name: 'day', colorScheme: 'light' as const },
];

for (const viewport of VIEWPORTS) {
  for (const mode of MODES) {
    test.describe(`axe — ${viewport.name}, ${mode.name}`, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
        colorScheme: mode.colorScheme,
      });
      for (const path of [INDEX, HOUSE]) {
        test(`WCAG A/AA: ${path}`, async ({ page }) => {
          await page.goto(path);
          await page.waitForLoadState('networkidle');
          await page.evaluate(async () => {
            const step = Math.round(window.innerHeight * 0.8);
            for (let y = 0; y < document.body.scrollHeight; y += step) {
              window.scrollTo(0, y);
              await new Promise((resolve) => setTimeout(resolve, 60));
            }
            window.scrollTo(0, 0);
          });
          await expect(page.locator('main').first()).toBeVisible();
          const results = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .exclude('.binaria')
            .exclude('[data-metric="auth-connect"]')
            .analyze();
          const violations = results.violations.map((violation) => ({
            id: violation.id,
            nodes: violation.nodes.map((node) => node.target.join(' ')).slice(0, 5),
          }));
          expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
        });
      }
    });
  }
}

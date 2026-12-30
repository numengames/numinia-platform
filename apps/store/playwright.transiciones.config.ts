import { defineConfig, devices } from '@playwright/test';

/**
 * Runs e2e/transiciones-pantalla.spec.ts alone: it serves its own synthetic pages on a
 * loopback port (no dev server, no network). Playwright's default launch switches the
 * back/forward cache off, and the headless shell has none; this contract needs it on, to see a page
 * come back from it.
 *   npx playwright test -c playwright.transiciones.config.ts
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: 'transiciones-pantalla.spec.ts',
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    // Full Chromium (not the headless shell, which never caches pages) with the cache switched on.
    channel: 'chromium',
    launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] },
  },
});

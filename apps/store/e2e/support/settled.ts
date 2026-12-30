import type { Page } from '@playwright/test';

/**
 * Waits until every animation that ends has ended. Panels, dialogs and lists fade in
 * (styles/tx-controles.css), and axe would read their contrast half way through.
 */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)))
        .map((a) => a.finished),
    );
  });
}

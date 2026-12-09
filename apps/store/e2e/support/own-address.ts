import type { BrowserContext } from '@playwright/test';

/*
 * The doorman counts requests per address (lib/rate-limit.ts), and every test of a run reaches the
 * one server from the same one (`local`). A screen that reads the till on each page (the place's
 * menu, the strip, the panel, its settings) adds up to the limit of the balance reads within a
 * minute, and the test that comes next is refused ("La caja no ha respondido"). Each test comes
 * from its own address, the header the edge would set, so what one test reads never eats what
 * another is owed.
 */
let callers = 0;

/** Gives the context an address of its own: call it from a `test.beforeEach`. */
export async function takeAnAddress(context: BrowserContext, worker: number): Promise<void> {
  callers += 1;
  await context.setExtraHTTPHeaders({
    'cf-connecting-ip': `10.${worker & 255}.${(callers >> 8) & 255}.${callers & 255}`,
  });
}

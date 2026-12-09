/**
 * «Encuentros» in the organization panel (v3, carril 5), in a real browser
 * against the built site. The e2e server has no auth secrets, so the session
 * and the till's list of accounts are played by the browser (`page.route`),
 * as in panel-agentes.spec.ts; the encounters are the register's own, made
 * into the page when the site was built — what is under test is that each
 * organization finds its community's encounters: by the account in the
 * community's `team:` (Numen Games), by the one the house opens for it
 * (COMMIT, the id derived as lib/community-teams.ts derives it), and an
 * organization with no community page is told so. Plus the rail, the five
 * locales, the phone and axe.
 *
 * With SHOTS_DIR set, the screens are also saved as screenshots there.
 */

import { createHash } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { takeAnAddress } from './support/own-address';

const ME = '0x42e6000000000000000000000000000000ca26';

/** lib/community-teams.ts `communityAccountId`, in Node. */
const derived = (communityId: string) =>
  `acc_t_${createHash('sha256').update(`numinia-till community ${communityId}`).digest('hex').slice(0, 32)}`;

const GAMES = {
  id: 'acc_t_2e2dd18c880ba974da1512dc7cde2431',
  kind: 'team',
  name: 'Numen Games',
  role: 'owner',
  balanceCents: 0,
};
const COMMIT = {
  id: derived('commit-conf'),
  kind: 'team',
  name: 'COMMIT',
  role: 'admin',
  balanceCents: 0,
};
const LONE = { id: 'acc_t_lone', kind: 'team', name: 'Sin página', role: 'owner', balanceCents: 0 };

async function signedIn(page: Page): Promise<void> {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, json: { address: ME, rank: 'nomad' } }),
  );
  await page.route('**/api/saldo', (route) =>
    route.fulfill({ json: { accounts: [GAMES, COMMIT, LONE] } }),
  );
}

/**
 * What the panel lists for a community, read from the page: the rows with the state each one
 * wears («Próximos» or «Ya celebrados»), in the order they are drawn, and the figure of the
 * list's count line («N de M»). The list is the city's own (a bar with a filter, a grid and a
 * table, redrawn on the local line 2026-12-03). Which encounter is upcoming and which held moves
 * with the clock (the build settles an upcoming one whose end passed), so the specs compare the
 * page with itself and with the community's own calendar, never with a hand-kept list of ids.
 */
async function lists(
  page: Page,
  id: string,
): Promise<{ upcoming: string[]; held: string[]; shown: number; of: number }> {
  return page.locator(`[data-gatherings="${id}"]`).evaluate((section) => {
    const rows = Array.from(section.querySelectorAll('li[data-gathering]'));
    const pick = (when: string): string[] =>
      rows
        .filter((row) => row.querySelector(`[data-gathering-when="${when}"]`) !== null)
        .map((row) => row.getAttribute('data-gathering') ?? '');
    const numbers = (section.querySelector('[data-gatherings-count]')?.textContent ?? '').match(
      /\d+/g,
    );
    return {
      upcoming: pick('upcoming'),
      held: pick('held'),
      shown: Number(numbers?.[0]),
      of: Number(numbers?.[1]),
    };
  });
}

/** The community's calendar feed: each encounter's id and first day, in feed order. */
async function starts(page: Page, community: string): Promise<Map<string, string>> {
  const response = await page.request.get(`/communities/${community}/calendar.ics`);
  const found = new Map<string, string>();
  for (const event of (await response.text()).split('BEGIN:VEVENT').slice(1)) {
    const id = /UID:(.+?)@/.exec(event)?.[1];
    const day = /DTSTART[^:]*:(\d{8})/.exec(event)?.[1];
    if (id && day) found.set(id, day);
  }
  return found;
}

// The Numinia anniversary ended on 2026-11-03: held for good, whatever today is.
const ANNIVERSARY = 'numinia-anniversary-2026';

const panel = (page: Page) => page.locator('[data-org-panel]');

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(panel(page)).toHaveAttribute('data-state', 'ready');
}

async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env['SHOTS_DIR'];
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test.beforeEach(async ({ context }, testInfo) => {
  await takeAnAddress(context, testInfo.parallelIndex);
});

test.describe('the panel’s «Encuentros»', () => {
  test('is a link in the rail now, and leads to its own page with the organization kept', async ({
    page,
  }) => {
    await signedIn(page);
    await open(page, `/es/panel/?org=${GAMES.id}`);
    const link = page.locator('[data-org-rail] a[data-metric="panel-nav-gatherings"]');
    await expect(link).toHaveText('Encuentros');
    await expect(link).toHaveAttribute('href', `/es/panel/encuentros/?org=${GAMES.id}`);
    // The panel's own list is not drawn (the place's menu is the one a person sees): the line
    // of the menu leads there, and keeps the organization.
    await page
      .locator(
        '[data-place-menu][data-kind="org"][data-managing] a[data-metric="menu-org-encounters"]',
      )
      .click();
    await expect(page).toHaveURL(`/es/panel/encuentros/?org=${GAMES.id}`);
    await expect(page.locator('h1')).toHaveText('Encuentros');
    await expect(page.locator('[data-org-rail] a[aria-current="page"]')).toHaveAttribute(
      'data-metric',
      'panel-nav-gatherings',
    );
  });

  test('lists the community’s upcoming encounters, nearest first, with the ways to its page and its calendar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signedIn(page);
    await open(page, `/es/panel/encuentros/?org=${GAMES.id}`);
    const list = page.locator('[data-gatherings="numen-games"]');
    await expect(list.locator('[data-metric="panel-gatherings-community"]')).toHaveAttribute(
      'href',
      '/es/communities/numen-games/',
    );
    await expect(list.locator('[data-metric="panel-gatherings-subscribe"]')).toHaveAttribute(
      'href',
      '/communities/numen-games/calendar.ics',
    );
    const { upcoming, held, shown, of } = await lists(page, 'numen-games');
    // The count line is the rows drawn: «N de M», all of them with no filter.
    expect(shown).toBe(upcoming.length + held.length);
    expect(of).toBe(shown);
    // Each encounter is in exactly one state; the anniversary is over for good.
    expect(upcoming).not.toContain(ANNIVERSARY);
    expect(held).toContain(ANNIVERSARY);
    expect(new Set([...upcoming, ...held]).size).toBe(upcoming.length + held.length);
    // The filter narrows to one state, and «Todas» brings the rest back.
    await list.locator('[data-metric="panel-gatherings-filter-open"]').click();
    await list.locator('[data-when="held"]').click();
    await expect(list.locator('[data-gathering-when="upcoming"]')).toHaveCount(0);
    await expect(list.locator(`[data-gathering="${ANNIVERSARY}"]`)).toHaveCount(1);
    await list.locator('[data-when=""]').click();
    const anniversary = list.locator(`[data-gathering="${ANNIVERSARY}"]`);
    await expect(anniversary.locator('a')).toHaveAttribute('href', `/es/rituals/${ANNIVERSARY}/`);
    await expect(anniversary).toContainText('El Aniversario de Numinia');
    await expect(anniversary).toContainText('2026');
    // Upcoming nearest first, by the community's own calendar.
    const days = await starts(page, 'numen-games');
    const dayList = upcoming.map((id) => days.get(id) ?? '');
    expect(dayList.every((day) => day !== '')).toBe(true);
    expect(dayList).toEqual([...dayList].sort());
    // An empty list says so, not an empty box.
    await expect(list.locator('[data-gatherings-empty]')).toHaveCount(
      upcoming.length + held.length === 0 ? 1 : 0,
    );
    await shot(page, 'panel-encuentros-desktop');
  });

  test('finds a community by the account the house opens for it, and lists what it already held', async ({
    page,
  }) => {
    await signedIn(page);
    await open(page, `/es/panel/encuentros/?org=${COMMIT.id}`);
    const list = page.locator('[data-gatherings="commit-conf"]');
    // Two encounters, both held (the 2025 one the register keeps too); the list says «2 de 2», and
    // none is upcoming.
    await expect(list.locator('[data-gatherings-count]')).toHaveText('2 de 2');
    await expect(list.locator('[data-gathering-when="upcoming"]')).toHaveCount(0);
    await expect(list.locator('[data-gathering-when="held"]')).toHaveCount(2);
    await expect(list.locator('[data-gathering="commit-conf-2026"] a')).toHaveAttribute(
      'href',
      '/es/rituals/commit-conf-2026/',
    );
  });

  test('an organization with no page in Communities is told so, with no list', async ({ page }) => {
    await signedIn(page);
    await open(page, `/es/panel/encuentros/?org=${LONE.id}`);
    await expect(page.locator('[data-gatherings-none]')).toContainText(
      'Esta comunidad no tiene todavía página en Comunidades',
    );
    await expect(page.locator('[data-gathering]')).toHaveCount(0);
  });

  for (const [prefix, title, upcoming] of [
    ['', 'Gatherings', 'Coming'],
    // The list's bar words are Spanish and English only (i18n/list-head.ts): the others read English.
    ['/ja', '集まり', 'Coming'],
    ['/ko', '모임', 'Coming'],
    ['/pt-br', 'Encontros', 'Coming'],
  ] as const) {
    test(`speaks ${prefix || '/en'}`, async ({ page }) => {
      await signedIn(page);
      await open(page, `${prefix}/panel/encuentros/?org=${GAMES.id}`);
      await expect(page.locator('h1')).toHaveText(title);
      const { upcoming: coming, held, shown } = await lists(page, 'numen-games');
      expect(shown).toBe(coming.length + held.length);
      // The filter's «coming» option speaks the language.
      await page.locator('[data-metric="panel-gatherings-filter-open"]').click();
      await expect(page.locator('[data-when="upcoming"]')).toHaveText(upcoming);
      await expect(page.locator(`[data-gathering="${ANNIVERSARY}"] a`)).toHaveAttribute(
        'href',
        `${prefix}/rituals/${ANNIVERSARY}/`,
      );
    });
  }

  test('fits a phone, and axe finds nothing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signedIn(page);
    await open(page, `/es/panel/encuentros/?org=${GAMES.id}`);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
    await shot(page, 'panel-encuentros-mobile');
    const results = await new AxeBuilder({ page }).include('[data-org-content]').analyze();
    expect(results.violations).toEqual([]);
  });

  test('on a wide screen axe finds nothing either, for the page with no community', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signedIn(page);
    await open(page, `/es/panel/encuentros/?org=${LONE.id}`);
    await shot(page, 'panel-encuentros-sin-comunidad-desktop');
    const results = await new AxeBuilder({ page }).include('[data-org-content]').analyze();
    expect(results.violations).toEqual([]);
  });
});

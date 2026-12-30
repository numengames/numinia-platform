/**
 * The people of a community's organization (v0.96.0; STD-053 PRS-004), on its
 * members page, in a real browser against the built site. The e2e server has
 * the fixture desk and no auth secrets, so a visitor is a stranger and gets
 * the head count from the real route; a member's list is played by the browser
 * (`page.route`), shaped as the route sends it. What is under test is what
 * the page does with each answer: nothing invented, names only as text, and
 * nobody named or counted when the till says nothing.
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGE = '/es/communities/numen-games/miembros/';

const LIST = {
  view: 'list',
  members: 4,
  groups: [
    {
      id: 'role_0000000000000001',
      name: 'Oráculos',
      color: '#7c3aed',
      people: [{ short: '0x42e6…ca26', owner: true, you: true, color: '#7c3aed' }],
    },
    {
      id: 'rest',
      name: 'Guías <b>x</b>',
      color: null,
      people: [
        { short: '0xabab…abab', owner: false, you: false, color: null },
        { short: '0xcdcd…cdcd', owner: false, you: false, color: 'url(javascript:alert(1))' },
        {
          short: '0x1212…1212',
          owner: false,
          you: false,
          color: '#14b8a6',
          face: 'javascript:alert(1)',
        },
      ],
    },
  ],
};

test('a stranger is told how many, and the names are said to be for members', async ({ page }) => {
  await page.goto(PAGE);
  const visitor = page.locator('[data-members-visitor]');
  await expect(visitor).toBeVisible();
  await expect(visitor.locator('[data-members-count]')).toHaveText('3 miembros');
  await expect(visitor).toContainText('Los nombres solo los ve quien es miembro.');
  await expect(page.locator('#members > [data-id^="p-"]')).toHaveCount(0);
});

test('a member sees the people; a name or a role is only ever text', async ({ page }) => {
  await page.route('**/api/people?*', (route) => route.fulfill({ json: LIST }));
  await page.goto(PAGE);
  const people = page.locator('#members > [data-id^="p-"]');
  await expect(people).toHaveCount(4);
  await expect(page.locator('[data-members-visitor]')).toBeHidden();
  await expect(people.filter({ hasText: '0x42e6…ca26' })).toHaveCount(1);
  await expect(page.locator('#members')).toContainText('Guías <b>x</b>');
  await expect(page.locator('#members b')).toHaveCount(0);
  // Nothing the answer says becomes a style or an address.
  expect(await page.locator('#members').innerHTML()).not.toContain('javascript:');
  const axe = await new AxeBuilder({ page }).include('[data-miembros]').analyze();
  expect(axe.violations).toEqual([]);
});

test('a community with no organization linked names and counts nobody', async ({ page }) => {
  // The fixture desk has an organization for trgcon, and none for vic.
  await page.goto('/es/communities/vic/miembros/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-members-count]')).toHaveText('');
  await expect(page.locator('#members > [data-id^="p-"]')).toHaveCount(0);
});

test('when the till says nothing, nobody is named or counted', async ({ page }) => {
  for (const status of [404, 502, 503]) {
    await page.route('**/api/people?*', (route) =>
      route.fulfill({ status, json: { error: 'no-team' } }),
    );
    await page.goto(PAGE);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-members-visitor]')).toBeHidden();
    await expect(page.locator('[data-members-count]')).toHaveText('');
    await expect(page.locator('#members > [data-id^="p-"]')).toHaveCount(0);
    // A failed read is said; a community with no team is not a failure.
    await expect(page.locator('[data-members-error]')).toBeVisible({ visible: status !== 404 });
    await page.unroute('**/api/people?*');
  }
});

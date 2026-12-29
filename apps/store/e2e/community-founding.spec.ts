/**
 * Founding a community in the house's room, in a real browser against the built
 * site: from its name alone, with an Oracle in charge, and by an invitation whose
 * card is refused. The session and the store's answers are played by the browser
 * (`page.route`), shaped as the routes send them. What the tab keeps while a
 * founding runs never says who the Oracle is nor the invited person's email.
 */
import { expect, test, type Page } from '@playwright/test';
import { readCardBody } from '../src/lib/community-cards';

const HOUSE = `0x${'a1'.repeat(20)}`;
const KEPT = 'house-community-founding';
const EMAIL = 'someone@example.org';
const INVITATION = `inv_${'0'.repeat(32)}`;

interface Stand {
  readonly calls: { readonly what: string; readonly body: Record<string, unknown> }[];
}

async function stage(page: Page, cardStatus = 200): Promise<Stand> {
  const stand: Stand = { calls: [] };
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ json: { address: HOUSE, rank: 'oracle' } }),
  );
  await page.route('**/api/admin/community-*', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/').pop() ?? '';
    const method = request.method();
    if (method === 'GET') {
      if (path === 'community-stand-in') {
        return route.fulfill({ json: { oracles: [{ wallet: HOUSE, name: 'Ada', you: true }] } });
      }
      return route.fulfill({ json: { places: [], communities: [], invitations: [] } });
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    stand.calls.push({ what: `${method} ${path}`, body });
    if (path === 'community-invitation' && method === 'POST') {
      return route.fulfill({
        json: {
          token: 'A'.repeat(43),
          invitation: {
            id: INVITATION,
            communityId: body['community'],
            email: EMAIL,
            createdAt: '2026-12-28T10:00:00.000Z',
            expiresAt: '2027-01-11T10:00:00.000Z',
            state: 'open',
          },
        },
      });
    }
    if (path === 'community-card' && cardStatus !== 200) {
      return route.fulfill({ status: cardStatus, json: { ok: false, problem: 'refused' } });
    }
    // The built site has no archive for a community its register lacks yet.
    if (path === 'community-repository') return route.fulfill({ status: 404, json: { ok: false } });
    return route.fulfill({ json: { ok: true, id: body['id'] } });
  });
  return stand;
}

/** Open the form and give the community its name, up to «who runs it». */
async function nameIt(page: Page): Promise<void> {
  await page.goto('/lap/admin/communities/');
  await page.locator('[data-metric="house-communities-create"]').click();
  await page.locator('[data-hc-form] input[name="name"]').fill('The Quiet Lodge');
  await page.locator('[data-hc-submit]').click();
  await expect(page.locator('[data-hc-owner]')).toBeVisible();
}

const kept = (page: Page): Promise<string | null> =>
  page.evaluate((key) => sessionStorage.getItem(key), KEPT);

test('a community is founded from its name alone, unpublished', async ({ page }) => {
  const stand = await stage(page);
  await nameIt(page);
  await page.locator('input[name="owner"][value="none"]').check();
  await page.locator('[data-hc-submit]').click();
  await page.locator('[data-hc-submit]').click();
  await expect(page.locator('[data-hc-founded]')).toBeVisible();
  expect(stand.calls.map((call) => call.what)).toEqual([
    'POST community-card',
    'POST community-repository',
  ]);
  // The card is read by the very reader the built site's route uses.
  expect(readCardBody(stand.calls[0]?.body)).toMatchObject({ ok: true, create: true });
  expect(stand.calls[0]?.body).toMatchObject({
    name: 'The Quiet Lodge',
    create: true,
    published: false,
  });
  await page.locator('[data-hc-founded] [data-hc-founding-close]').click();
  await expect.poll(() => kept(page)).toBeNull();
});

test('an Oracle is put in charge after the card, and the tab never keeps who', async ({ page }) => {
  const stand = await stage(page);
  await nameIt(page);
  await expect(page.locator('[data-hc-oracle]')).toHaveValue(HOUSE);
  await page.locator('[data-hc-submit]').click();
  await page.locator('[data-hc-submit]').click();
  await expect(page.locator('[data-hc-founded]')).toBeVisible();
  expect(stand.calls.map((call) => call.what)).toEqual([
    'POST community-card',
    'POST community-repository',
    'POST community-stand-in',
  ]);
  expect(stand.calls.at(-1)?.body).toMatchObject({ wallet: HOUSE });
  const text = (await kept(page)) ?? '';
  expect(text).toContain('The Quiet Lodge');
  expect(text).not.toContain(HOUSE);
  expect(text).not.toContain('Ada');
});

/** The card of a community nobody runs yet, open to edit; once an Oracle is put in charge, its standing says so. */
async function openUnrun(page: Page, stand: Awaited<ReturnType<typeof stage>>): Promise<void> {
  const entry = {
    id: 'quiet-lodge',
    name: 'The Quiet Lodge',
    kind: { es: 'Logia', en: 'Lodge' },
    places: ['madrid'],
    summary: { es: 'Una logia.', en: 'A lodge.' },
    links: [],
    published: false,
    founder: false,
    image: null,
  };
  await page.route('**/api/admin/community-cards', (route) =>
    route.fulfill({ json: { places: [{ id: 'madrid', label: 'Madrid' }], communities: [entry] } }),
  );
  await page.route('**/api/community-request?*', (route) => {
    const run = stand.calls.some((call) => call.what === 'POST community-stand-in');
    const standing = { member: false, hasOwner: run, ...(run ? { heldByStandIn: true } : {}) };
    return route.fulfill({ json: { ok: true, requests: [], standing } });
  });
  await page.goto('/lap/admin/communities/#editar-quiet-lodge');
  // The choice shows once the standing and the Oracles are read.
  await expect(page.locator('[data-hc-owner]')).toBeVisible();
  await page.locator('input[name="owner"][value="oracle"]').check();
  await page.locator('[data-hc-form] input[name="published"]').check();
}

test('a card published with an Oracle chosen puts the Oracle in charge first', async ({ page }) => {
  const stand = await stage(page);
  await openUnrun(page, stand);
  await page.locator('[data-hc-submit]').click();
  await expect(page.locator('[data-hc-dialog]')).toBeHidden();
  expect(stand.calls.map((call) => call.what)).toEqual([
    'POST community-stand-in',
    'POST community-card',
  ]);
  expect(stand.calls[0]?.body).toMatchObject({ community: 'quiet-lodge', wallet: HOUSE });
  expect(stand.calls[1]?.body).toMatchObject({ id: 'quiet-lodge', published: true });
});

test('a card refused after the Oracle is in charge does not appoint them twice', async ({
  page,
}) => {
  const stand = await stage(page, 400);
  await openUnrun(page, stand);
  await page.locator('[data-hc-submit]').click();
  await expect(page.locator('[data-hc-held]')).toBeVisible();
  await page.locator('[data-hc-submit]').click();
  await expect
    .poll(() => stand.calls.map((call) => call.what))
    .toEqual(['POST community-stand-in', 'POST community-card', 'POST community-card']);
});

test('a refused card withdraws the invitation made for it', async ({ page }) => {
  const stand = await stage(page, 400);
  await nameIt(page);
  await page.locator('input[name="owner"][value="outside"]').check();
  await page.locator('[data-hc-form] input[name="email"]').fill(EMAIL);
  await page.locator('[data-hc-submit]').click();
  await page.locator('[data-hc-submit]').click();
  await expect(page.locator('[data-hc-retry-row]')).toBeVisible();
  expect(stand.calls.map((call) => call.what)).toEqual([
    'POST community-invitation',
    'POST community-card',
    'DELETE community-invitation',
  ]);
  expect(stand.calls[2]?.body).toEqual({ id: INVITATION });
  const text = (await kept(page)) ?? '';
  expect(text).not.toContain(EMAIL);
  expect(text).not.toContain('A'.repeat(43));
});

/** A community that is not public (`visibility: house`) is named in no page a visitor can ask for. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const FILES = fileURLToPath(new URL('../src/content/communities/', import.meta.url));

/** The ids on file that only the house sees, as the menu's data would write them. */
const hidden = readdirSync(FILES)
  .filter((file) => file.endsWith('.md'))
  .filter((file) => /^visibility: house$/m.test(readFileSync(`${FILES}${file}`, 'utf8')))
  .map((file) => file.replace(/\.md$/, ''));

const PAGES = ['/', '/es/legal/', '/es/mundos/', '/es/panel/', '/es/lap/', '/es/lap/admin/census/'];

test('the menu, the strip and the census name no hidden community', async ({ request }) => {
  expect(hidden.length).toBeGreaterThan(0);
  for (const path of PAGES) {
    const html = (await (await request.get(path)).text()).replaceAll('&quot;', '"');
    for (const id of hidden) expect(html, `${path} carries ${id}`).not.toContain(`"${id}"`);
  }
});

test('the address of a hidden community says no more than one that does not exist', async ({
  request,
}) => {
  for (const id of hidden) {
    const answer = await request.get(`/es/communities/${id}/`);
    expect(answer.status(), id).toBe(404);
    const name = /^name: (.+)$/m.exec(readFileSync(`${FILES}${id}.md`, 'utf8'))?.[1];
    const label = name?.replace(/^['"]|['"]$/g, '') ?? id;
    expect(await answer.text(), id).not.toContain(`>${label}<`);
  }
});

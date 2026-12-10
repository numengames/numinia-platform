/**
 * Step definitions for «La esfera y la casa» (features/house.feature, v3 cut
 * B): the built pages of /communities/ and of Numen Games in the five
 * locales. Kept in their own file so the shared acceptance.steps.mjs stays
 * as it is.
 */
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Then } from '@cucumber/cucumber';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMUNITY_FILES = path.join(repoRoot, 'apps', 'store', 'src', 'content', 'communities');
const PREFIXES = ['', 'es', 'ja', 'ko', 'pt-br'];
const HOUSE = 'numen-games';

/** The ids of the published communities other than the house. */
function otherCommunities() {
  return readdirSync(COMMUNITY_FILES)
    .filter((name) => name.endsWith('.md'))
    .filter((name) => {
      const text = readFileSync(path.join(COMMUNITY_FILES, name), 'utf8');
      return !/^visibility:\s*house\s*$/m.test(text) && !/^state:\s*founder\s*$/m.test(text);
    })
    .map((name) => name.replace(/\.md$/, ''));
}

/** The slice of a page from an opening marker to the next closing tag of `tag`. */
function blockFrom(html, marker, end) {
  const start = html.indexOf(marker);
  assert.ok(start !== -1, `no ${marker}`);
  return html.slice(start, html.indexOf(end, start));
}

Then(
  'the communities index in every locale lists the other communities in its grid and leaves the house to the footer',
  async function () {
    const others = otherCommunities();
    for (const prefix of PREFIXES) {
      const where = prefix || 'en';
      const html = await readFile(
        path.join(this.distDir, prefix, 'communities', 'index.html'),
        'utf8',
      );
      const grid = blockFrom(html, 'id="communities"', 'id="none"');
      assert.ok(!grid.includes(`/communities/${HOUSE}/`), `${where}: the house is in the grid`);
      for (const id of others) {
        assert.ok(grid.includes(`/communities/${id}/`), `${where}: ${id} is not in the grid`);
      }
      // The local line retired the sphere: the house is one click away in the footer's signature.
      assert.ok(!html.includes('data-house-sphere'), `${where}: the sphere is still drawn`);
      const signature = /<a\b[^>]*data-metric="footer-numen-signature"[^>]*>/.exec(html);
      assert.ok(
        signature?.[0].includes(`/communities/${HOUSE}/`),
        `${where}: the footer's signature does not lead to the house`,
      );
    }
  },
);

Then(
  'the page of Numen Games in every locale is a community page of the founder that closes on the epitaph',
  async function () {
    for (const prefix of PREFIXES) {
      const where = prefix || 'en';
      const html = await readFile(
        path.join(this.distDir, prefix, 'communities', HOUSE, 'index.html'),
        'utf8',
      );
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${where}: one h1`);
      assert.ok(html.includes('class="chip ambar"'), `${where}: the founder is not marked`);
      assert.ok(!html.includes('data-house-sphere'), `${where}: still a sphere page`);
      assert.ok(html.includes('id="encuentros"'), `${where}: no gatherings`);
      assert.ok(html.includes('data-people="numen-games"'), `${where}: no people`);
      assert.ok(html.includes('They dreamed and experimented life'), `${where}: no epitaph`);
      assert.ok(html.includes('#i-khepri'), `${where}: no Khepri`);
    }
  },
);

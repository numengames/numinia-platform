/**
 * Step definitions for «The house among the communities» (features/house.feature):
 * the built pages of /communities/ and of Numen Games in the five locales. Kept
 * in their own file so the shared acceptance.steps.mjs stays as it is.
 */
import { strict as assert } from 'node:assert';
import { readFile, redirectOf } from './served-pages.mjs';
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

/** Whether the house still has a gathering ahead: a past one is no longer offered on its cover. */
function houseGatheringAhead() {
  const dir = path.join(COMMUNITY_FILES, 'rituals');
  const today = new Date().toISOString().slice(0, 10);
  return readdirSync(dir).some((name) => {
    const head = readFileSync(path.join(dir, name), 'utf8');
    if (!new RegExp(`^community:\\s*${HOUSE}\\s*$`, 'm').test(head)) return false;
    if (/^every:\s*year\s*$/m.test(head)) return true;
    const last =
      /^end:\s*"?(\d{4}-\d{2}-\d{2})/m.exec(head) ?? /^start:\s*"?(\d{4}-\d{2}-\d{2})/m.exec(head);
    return last !== null && last[1] >= today;
  });
}

/** The slice of a page from an opening marker to the next closing tag of `tag`. */
function blockFrom(html, marker, end) {
  const start = html.indexOf(marker);
  assert.ok(start !== -1, `no ${marker}`);
  return html.slice(start, html.indexOf(end, start));
}

/** A built page of a locale, without the data and templates a script reads. */
async function page(distDir, prefix, ...segments) {
  const html = await readFile(path.join(distDir, prefix, ...segments, 'index.html'), 'utf8');
  return html.replace(/<(script|template)\b[\s\S]*?<\/\1[^>]*>/gi, ' ');
}

/** Both footers (the menu's foot and the page's) sign with the door to the house. */
function assertSignature(html, prefix, where) {
  const links = html.match(/<a\b[^>]*data-metric="footer-numen-signature"[^>]*>/g) ?? [];
  assert.equal(links.length, 2, `${where}: ${links.length} signatures`);
  const href = `${prefix ? `/${prefix}` : ''}/communities/${HOUSE}/`;
  for (const link of links)
    assert.ok(link.includes(`href="${href}"`), `${where}: the signature does not lead to ${href}`);
}

Then(
  'the communities index in every locale lists every community, the house among them, and the footer leads to it',
  async function () {
    const others = otherCommunities();
    assert.ok(others.length > 0, 'no other communities');
    for (const prefix of PREFIXES) {
      const where = prefix || 'en';
      const html = await page(this.distDir, prefix, 'communities');
      const grid = blockFrom(html, 'id="communities"', 'id="none"');
      const base = prefix ? `/${prefix}` : '';
      for (const id of [...others, HOUSE]) {
        assert.ok(
          grid.includes(`href="${base}/communities/${id}/"`),
          `${where}: ${id} is not in the grid`,
        );
      }
      assert.ok(!html.includes('data-house-sphere'), `${where}: the sphere is still drawn`);
      assertSignature(html, prefix, where);
    }
  },
);

Then(
  'the page of Numen Games in every locale is a community page like any other, with nothing to claim',
  async function () {
    for (const prefix of PREFIXES) {
      const where = prefix || 'en';
      const base = prefix ? `/${prefix}` : '';
      const html = await page(this.distDir, prefix, 'communities', HOUSE);
      const main = blockFrom(html, '<main', '</main>');
      assert.equal(
        (main.match(/<h1\b[^>]*>\s*Numen Games\s*<\/h1>/g) ?? []).length,
        1,
        `${where}: not headed by its name`,
      );
      assert.ok(!main.includes('data-house-sphere'), `${where}: still a sphere page`);
      assert.ok(!main.includes('data-claim-strip'), `${where}: the house asks to be claimed`);
      assert.ok(!main.includes('data-claim-ask'), `${where}: the house offers a way to ask in`);
      // Its rooms, one menu per community.
      for (const room of ['miembros', 'encuentros', 'mundos', 'bazar', 'archivo', 'normas']) {
        assert.ok(
          html.includes(`href="${base}/communities/${HOUSE}/${room}/"`),
          `${where}: no door to ${room}`,
        );
      }
      // Its gatherings, its world and its archive, on the cover's list.
      const kinds = houseGatheringAhead()
        ? ['encounter', 'world', 'document']
        : ['world', 'document'];
      for (const kind of kinds) {
        assert.ok(
          new RegExp(`data-filters="[^"]*\\b${kind}\\b`).test(main),
          `${where}: no ${kind} on the cover`,
        );
      }
      assert.ok(html.includes('They dreamed and experimented life'), `${where}: no epitaph`);
    }
  },
);

Then(
  'its worlds page lets a visitor enter and its old inventory address leads to the Bazar',
  async function () {
    for (const prefix of PREFIXES) {
      const base = prefix ? `/${prefix}` : '';
      const worlds = await page(this.distDir, prefix, 'communities', HOUSE, 'mundos');
      assert.ok(/data-metric="worlds-card-enter"/.test(worlds), `${base}: no way into its world`);
      const inventory = await redirectOf(
        path.join(this.distDir, prefix, 'communities', HOUSE, 'inventario', 'index.html'),
      );
      assert.equal(inventory, `${base}/communities/${HOUSE}/bazar/`, `${base}: not the Bazar`);
    }
  },
);

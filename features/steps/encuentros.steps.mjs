/**
 * Step definitions for «Encuentros» (features/encuentros.feature, v3 lane 2):
 * the built /calendar/ pages read as HTML. The upcoming encounters are taken
 * from the register's own files (status not «held», and its end not yet past:
 * the build settles one whose end passed, lib/communities.ts `settle`), so a
 * new file in src/content/communities/rituals/ is checked without touching
 * this file and the check does not age.
 * Kept apart so the shared acceptance.steps.mjs stays untouched.
 */
import { strict as assert } from 'node:assert';
import { readdir } from 'node:fs/promises';
import { readFile } from './served-pages.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Then } from '@cucumber/cucumber';
import { parse as parseYaml } from 'yaml';

const ritualsDir = fileURLToPath(
  new URL('../../apps/store/src/content/communities/rituals/', import.meta.url),
);
const PREFIXES = ['', 'es', 'ja', 'ko', 'pt-br'];

/** The instant a ritual file is over: the day after its last day, or its end. */
function endMs(front) {
  const start = String(front.start);
  const end = String(front.end ?? front.start);
  return /^\d{4}-\d{2}-\d{2}$/.test(start)
    ? Date.parse(`${end}T00:00:00Z`) + 86_400_000
    : Date.parse(end);
}

/** The communities kept for the house: their encounters are on file and on no public page. */
async function preparedIds() {
  const dir = path.dirname(ritualsDir);
  const ids = new Set();
  for (const file of (await readdir(dir)).filter((name) => name.endsWith('.md'))) {
    const front = parseYaml((await readFile(path.join(dir, file), 'utf8')).split(/^---$/m)[1]);
    if (front.visibility === 'house') ids.add(file.replace(/\.md$/, ''));
  }
  return ids;
}

/** The upcoming public encounters on file, nearest first: [id, start]. */
export async function upcomingOnFile(now = Date.now()) {
  const files = (await readdir(ritualsDir)).filter((file) => file.endsWith('.md'));
  const prepared = await preparedIds();
  const rows = [];
  for (const file of files) {
    const text = await readFile(path.join(ritualsDir, file), 'utf8');
    const front = parseYaml(text.split(/^---$/m)[1]);
    if (front.status === 'held' || prepared.has(front.community)) continue;
    const id = file.replace(/\.md$/, '');
    if (endMs(front) > now) {
      rows.push([id, String(front.start)]);
      continue;
    }
    // A yearly encounter that is over comes back: its next edition is ahead,
    // the same days whole years later, under the id of its year.
    if (front.every !== 'year') continue;
    const start = String(front.start);
    const end = String(front.end ?? front.start);
    for (let years = 1; ; years += 1) {
      const shift = (text) => `${Number(text.slice(0, 4)) + years}${text.slice(4)}`;
      if (endMs({ start: shift(start), end: shift(end) }) <= now) continue;
      rows.push([`${id.replace(/-\d{4}$/, '')}-${shift(start).slice(0, 4)}`, shift(start)]);
      break;
    }
  }
  return rows.sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
}

async function encuentrosHtml(distDir, prefix) {
  return readFile(path.join(distDir, prefix, 'calendar', 'index.html'), 'utf8');
}

/** The rows of one list of the page: [id, filters]. */
function itemsOf(html, listId) {
  const start = html.indexOf(`id="${listId}" class="pz-lista"`);
  assert.ok(start >= 0, `no list #${listId}`);
  const next = html.indexOf('class="pz-lista"', start + listId.length + 25);
  const body = html.slice(start, next < 0 ? undefined : next);
  return [
    ...body.matchAll(/class="pz-item[^"]*" data-id="([^"]+)"[^>]*data-filters="([^"]*)"/g),
  ].map(([, id, filters]) => [id, filters.split(' ')]);
}

Then(
  'the Encuentros page of every locale lists each upcoming encounter once, nearest first',
  async function () {
    const coming = (await upcomingOnFile()).map(([id]) => id);
    assert.ok(coming.length > 0, 'no upcoming encounter on file to check against');
    const prepared = await preparedIds();
    const ofPrepared = [];
    for (const file of (await readdir(ritualsDir)).filter((name) => name.endsWith('.md'))) {
      const front = parseYaml(
        (await readFile(path.join(ritualsDir, file), 'utf8')).split(/^---$/m)[1],
      );
      if (prepared.has(front.community)) ofPrepared.push(file.replace(/\.md$/, ''));
    }
    for (const prefix of PREFIXES) {
      const where = prefix || 'en';
      const html = await encuentrosHtml(this.distDir, prefix);
      const all = itemsOf(html, 'encuentros');
      const marked = all.filter(([, filters]) => filters.includes('coming')).map(([id]) => id);
      assert.deepEqual([...marked].sort(), [...coming].sort(), `${where}: not the upcoming ones`);
      assert.deepEqual(
        itemsOf(html, 'proximos').map(([id]) => id),
        coming,
        `${where}: the next ones are not in date order`,
      );
      assert.ok(
        !all.some(([id]) => ofPrepared.includes(id)),
        `${where}: an encounter of a house not yet open goes out`,
      );
      const base = prefix ? `/${prefix}` : '';
      for (const id of coming) {
        assert.ok(
          html.includes(`href="${base}/rituals/${id}/"`),
          `${where}: ${id} does not link to its page`,
        );
      }
    }
  },
);

Then('the Encuentros page also carries the month grid and the city feed', async function () {
  for (const prefix of PREFIXES) {
    const where = prefix || 'en';
    const html = await encuentrosHtml(this.distDir, prefix);
    assert.ok(
      /data-view="month"[^>]*hidden/.test(html) || /hidden[^>]*data-view="month"/.test(html),
      `${where}: the month grid is not built hidden`,
    );
    assert.ok(html.includes('data-view-default="month"'), `${where}: the month is not first`);
    assert.ok(/class="cal[" ]/.test(html), `${where}: no month grid`);
    assert.ok(html.includes('href="/calendar-live.ics"'), `${where}: no city feed`);
    assert.ok(html.includes('data-metric="encuentros-view-month"'), `${where}: no «Mes» switch`);
  }
});

/**
 * Step definitions for «Cómo te ven los demás» (features/profile-name.feature,
 * cut «Tu nombre y tu cara», 2026-10-16): each person's own page
 * (/personas/…#editar) as the built server answers it, in every locale. Kept in their own file so the shared acceptance.steps.mjs
 * stays untouched. The Bazar's avatars are read from the committed catalogue
 * and the baked thumbnails' manifest, as the build reads them.
 */
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { readFile } from './served-pages.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AfterAll, Then } from '@cucumber/cucumber';
import { startFixtureStore } from '../support/store.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const store = path.join(repoRoot, 'apps', 'store');

const LOCALES = [
  { prefix: 'es', title: 'Cómo te ven los demás', nobody: 'Nadie más.' },
  { prefix: '', title: 'How others see you', nobody: 'Nobody else.' },
  { prefix: 'ja', title: 'ほかの人からの見え方', nobody: 'それ以外の人には見えません。' },
  { prefix: 'ko', title: '다른 사람에게 보이는 모습', nobody: '그 밖의 누구도 볼 수 없습니다.' },
  { prefix: 'pt-br', title: 'Como os outros veem você', nobody: 'Mais ninguém.' },
];

const WALLETS = { Oracle: `0x${'ab'.repeat(20)}`, citizen: `0x${'cd'.repeat(20)}` };
let desk;
let own;

AfterAll(async function () {
  await (await desk)?.stop();
});

/** A locale's own page of the signed-in person, asked for as `who`. */
async function sheetAs(who, prefix) {
  desk ??= startFixtureStore(WALLETS);
  const store = await desk;
  const base = prefix ? `/${prefix}` : '';
  own ??= fetch(`${store.origin}/personas/me/`, {
    headers: { cookie: store.cookieOf('citizen') },
    redirect: 'manual',
  }).then((response) => response.headers.get('location'));
  const address = `${base}${await own}`;
  const response = await fetch(store.origin + address, {
    headers: who ? { cookie: store.cookieOf(who) } : {},
    redirect: 'manual',
  });
  const html = await response.text();
  return {
    status: response.status,
    cache: response.headers.get('cache-control'),
    html: html
      .replace(/<script\b[\s\S]*?<\/script[^>]*>/gi, ' ')
      .replace(/<template\b[\s\S]*?<\/template[^>]*>/gi, ' '),
  };
}

async function settingsHtml(prefix) {
  const { status, cache, html } = await sheetAs('citizen', prefix);
  assert.equal(status, 200, `${prefix || 'en'}: the person's own page does not answer`);
  assert.equal(cache, 'private, no-store', `${prefix || 'en'}: the page may be stored`);
  return html;
}

/** The opening tag of the first element carrying `marker`. */
function tagWith(html, marker) {
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const start = html.lastIndexOf('<', at);
  return html.slice(start, html.indexOf('>', at) + 1);
}

function attr(tag, name) {
  const match = new RegExp(`\\s${name}(?:="([^"]*)")?[\\s>/]`).exec(tag ?? '');
  return match ? (match[1] ?? '') : null;
}

/** The section «Cómo te ven los demás», from its opening tag to its own end. */
function sectionOf(html, where) {
  const open = tagWith(html, 'id="nombre"');
  assert.ok(open?.startsWith('<section'), `${where}: no <section id="nombre">`);
  const start = html.indexOf(open);
  const end = html.indexOf('</section>', start);
  return { open, start, body: html.slice(start, end) };
}

/** The Bazar's avatars a person may choose: public, not drafts, with a baked thumbnail. */
async function bazaarAvatars() {
  const catalogs = JSON.parse(
    await readFile(path.join(store, 'fixtures', 'catalogs.json'), 'utf8'),
  );
  const baked = new Set(
    JSON.parse(await readFile(path.join(store, 'src', 'generated', 'local-thumbs.json'), 'utf8')),
  );
  return catalogs.avatars
    .filter((asset) => asset.is_public === true && asset.is_draft !== true && baked.has(asset.id))
    .map((asset) => asset.id);
}

Then(
  "every locale's own sheet has the section «Cómo te ven los demás» at #nombre, first under #editar",
  async function () {
    for (const { prefix, title } of LOCALES) {
      const html = await settingsHtml(prefix);
      const where = `${prefix || 'en'}/personas/me/`;
      const { open, start } = sectionOf(html, where);
      assert.equal(attr(open, 'aria-labelledby'), 's-nombre', `${where}: not labelled by its h2`);
      const heading = tagWith(html, 'id="s-nombre"');
      assert.ok(heading?.startsWith('<h2'), `${where}: the label is not an h2`);
      const after = html.slice(html.indexOf(heading) + heading.length);
      assert.ok(after.startsWith(`${title}<`), `${where}: the title is not «${title}»`);
      const face = html.indexOf('id="editar"');
      assert.ok(face > 0 && face < start, `${where}: not under #editar`);
      assert.ok(!html.slice(face, start).includes('<section'), `${where}: another section first`);
      // The settings page, where this section lived, leads to the sheet.
      const settings = await readFile(
        path.join(this.distDir, prefix, 'lap', 'settings', 'index.html'),
        'utf8',
      );
      const base = prefix ? `/${prefix}` : '';
      assert.ok(settings.includes(`href="${base}/personas/me/"`), `${where}: no way from settings`);
      // Nobody else is handed the form: a guest, or someone who shares no community.
      for (const who of [null, 'Oracle']) {
        const other = await sheetAs(who, prefix);
        assert.ok(
          !other.html.includes('data-profile-name'),
          `${where}: ${who ?? 'a guest'} gets it`,
        );
      }
    }
  },
);

Then(
  'each section says who will see the name before it asks for one, and stays hidden until there is a session',
  async function () {
    for (const { prefix, nobody } of LOCALES) {
      const html = await settingsHtml(prefix);
      const where = `${prefix || 'en'}/personas/me/`;
      const { open, body } = sectionOf(html, where);
      assert.notEqual(attr(open, 'data-session-in'), null, `${where}: not tied to the session`);
      assert.notEqual(attr(open, 'hidden'), null, `${where}: shown before the session is known`);
      const who = body.indexOf('data-profile-who');
      assert.ok(who > 0, `${where}: nobody is told who will see it`);
      const sentence = body.slice(who, body.indexOf('</p>', who));
      assert.ok(sentence.includes(nobody), `${where}: the sentence does not end «${nobody}»`);
      const input = body.indexOf('id="profile-name"');
      assert.ok(input > who, `${where}: the name is asked before saying who sees it`);
    }
  },
);

Then(
  "every locale's section offers the Bazar's avatars with their baked thumbnails, no avatar first and chosen",
  async function () {
    const expected = await bazaarAvatars();
    assert.ok(expected.length >= 2, 'the Bazar offers fewer than two avatars');
    for (const { prefix } of LOCALES) {
      const html = await settingsHtml(prefix);
      const where = `${prefix || 'en'}/personas/me/`;
      const { body } = sectionOf(html, where);
      const radios = [...body.matchAll(/<input\b[^>]*\bname="avatar"[^>]*>/g)].map((m) => m[0]);
      assert.equal(attr(radios[0], 'value'), '', `${where}: «no avatar» is not first`);
      assert.notEqual(attr(radios[0], 'checked'), null, `${where}: «no avatar» is not chosen`);
      for (const radio of radios)
        assert.equal(attr(radio, 'type'), 'radio', `${where}: not a radio`);
      assert.deepEqual(
        radios.slice(1).map((radio) => attr(radio, 'value')),
        expected,
        `${where}: not the Bazar's avatars`,
      );
      for (const id of expected) {
        const face = `/thumbs/1x/${id}.webp`;
        const img = tagWith(body, `src="${face}"`);
        assert.ok(img?.startsWith('<img'), `${where}: no thumbnail for ${id}`);
        assert.equal(attr(img, 'alt'), '', `${where}: ${id}'s thumbnail is not decorative`);
        assert.ok(
          existsSync(path.join(this.distDir, face)),
          `${where}: ${face} is not in the build`,
        );
      }
      assert.ok(!/<input\b[^>]*type="file"/.test(body), `${where}: a picture can be uploaded`);
    }
  },
);

Then('every control of the section carries a data-metric', async function () {
  for (const { prefix } of LOCALES) {
    const html = await settingsHtml(prefix);
    const where = `${prefix || 'en'}/personas/me/`;
    const { body } = sectionOf(html, where);
    const controls = [...body.matchAll(/<(?:a|button|input|select|textarea)\b[^>]*>/g)].map(
      (m) => m[0],
    );
    assert.ok(controls.length >= 4, `${where}: too few controls`);
    for (const control of controls) {
      assert.ok(attr(control, 'data-metric'), `${where}: no data-metric on ${control}`);
    }
  }
});

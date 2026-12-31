import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
import { landingJs } from './landing-js.mjs';

const site = (files) => async (name) => {
  if (!(name in files)) throw new Error(`missing ${name}`);
  return Buffer.from(files[name]);
};
const gz = (text) => gzipSync(Buffer.from(text)).length;
const tag = (src) => `<script type="module" src="${src}"></script>`;

test('weighs each own script once, with everything it statically imports', async () => {
  const files = {
    'a.js': 'import{x}from"./shared.js";import"./side.js";x();',
    'b.js': "import {x} from './shared.js';x();",
    'shared.js': 'export{y as x}from"./deep.js";',
    'side.js': 'console.log(1);',
    'deep.js': 'export const y=()=>1;',
  };
  const got = await landingJs(tag('/_astro/a.js') + tag('/_astro/b.js'), site(files));
  assert.deepEqual(got.foreign, []);
  assert.equal(got.files, 5);
  assert.equal(
    got.gzip,
    Object.values(files).reduce((sum, text) => sum + gz(text), 0),
  );
});

test('leaves out what only loads later', async () => {
  const files = { 'a.js': 'const go=()=>import("./later.js");', 'later.js': 'export{}' };
  assert.equal((await landingJs(tag('/_astro/a.js'), site(files))).files, 1);
});

test('ignores inline scripts', async () => {
  const got = await landingJs('<script>let a = 1;</script>', site({}));
  assert.deepEqual(got, { foreign: [], files: 0, gzip: 0 });
});

test('names every script that is not the site’s own bundle, however it is written', async () => {
  const sources = [
    'https://evil.test/_astro/a.js',
    '//evil.test/_astro/a.js',
    '/other/a.js',
    '/_astro/../a.js',
    '/_astro/a.js?x=1',
  ];
  const got = await landingJs(sources.map(tag).join(''), site({}));
  assert.deepEqual(got.foreign, sources);
  const odd =
    "<script src='https://evil.test/q.js'></script><SCRIPT\nsrc = https://evil.test/u.js></SCRIPT>";
  assert.deepEqual((await landingJs(odd, site({}))).foreign, [
    'https://evil.test/q.js',
    'https://evil.test/u.js',
  ]);
});

test('names a foreign module imported from an own script', async () => {
  const files = { 'a.js': 'import"https://evil.test/m.js";' };
  assert.deepEqual((await landingJs(tag('/_astro/a.js'), site(files))).foreign, [
    'https://evil.test/m.js',
  ]);
});

test('fails when an own script is missing from the build', async () => {
  await assert.rejects(landingJs(tag('/_astro/gone.js'), site({})), /missing gone\.js/);
});

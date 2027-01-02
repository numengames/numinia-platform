// Opt-in check: the map's chunk (its JS, its CSS, one of the chunks only it imports) fails to download on the first
// press of M; once the network is back, one more press opens it, styled, in the same page. Real page, temporary build,
// isolated Chromium: every request is answered from disk or cut, none reaches a network or a server.
// Usage (repo root): ../../../scripts/navegador.sh node test/mapa-diferido.browser.mjs
import assert from 'node:assert/strict';
import { mkdtempDisposable, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, resolve } from 'node:path';
import { build } from 'vite';
import { chromium } from 'playwright-core';

await using dir = await mkdtempDisposable(`${tmpdir()}/mapa-`);
await build({ configFile: resolve('apps/plaza/vite.config.mjs'), logLevel: 'error', build: { outDir: dir.path, emptyOutDir: true } });
const assets = await readdir(`${dir.path}/assets`);
const leer = (f) => readFile(`${dir.path}/assets/${f}`, 'utf8');
let trozo;
for (const f of assets) if (/^mapa-.*\.js$/.test(f) && (await leer(f)).includes('mapa-sitios')) trozo = f;
assert.ok(trozo, 'the map chunk');
const importados = [...(await leer(trozo)).matchAll(/(?:from|import)\s*["`']\.\/([\w.-]+\.js)["`']/g)].map((m) => m[1]);
const tipos = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

const browser = await chromium.launch({ headless: true, args: ['--disable-background-networking'] });
let fallidos = 0;
for (const caso of ['chunk', 'css', 'css twice', 'dependency']) {
  const page = await browser.newPage({ locale: 'en-US' });
  let corta = null, cortados = 0;
  const vistos = new Set(), errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.host !== 'motor.test') return r.abort();
    const p = u.pathname === '/' ? '/index.html' : u.pathname;
    if (corta?.(p)) { cortados++; return r.abort('internetdisconnected'); }
    vistos.add(p.replace('/assets/', ''));
    try { return await r.fulfill({ body: await readFile(dir.path + p), contentType: tipos[extname(p)] ?? 'application/octet-stream' }); }
    catch { return r.fulfill({ status: 404, body: '' }); }
  });
  try {
    await page.goto('https://motor.test/', { waitUntil: 'networkidle' });
    await page.evaluate(() => { window.sameDocument = true; });
    assert.ok(!vistos.has(trozo), 'the map chunk is still unasked before M');
    const victima = caso === 'chunk' ? trozo : caso.startsWith('css') ? assets.find((f) => /^mapa-.*\.css$/.test(f)) : importados.find((f) => !vistos.has(f));
    assert.ok(victima, `${caso}: something to cut`);
    corta = (p) => p === `/assets/${victima}`;
    await page.keyboard.press('m');
    await page.waitForTimeout(1500);
    const alFallar = cortados;
    assert.ok(alFallar > 0, 'the download really failed');
    await page.waitForTimeout(2500);
    assert.equal(cortados, alFallar, 'nothing asks again by itself');
    assert.equal(await page.locator('#minimapa').count(), 0, 'no half-mounted map');
    if (caso === 'css twice') { await page.keyboard.press('m'); await page.waitForTimeout(1500); assert.ok(cortados > alFallar, 'the second try asks for the stylesheet again'); assert.equal(await page.locator('#minimapa').count(), 0, 'still no unstyled map'); }
    corta = null;
    await page.keyboard.press('m');
    await page.locator('#mapa-buscar').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.locator('#minimapa').evaluate((e) => getComputedStyle(e).position), 'fixed', 'the map arrives with its stylesheet');
    assert.equal(await page.evaluate(() => window.sameDocument), true, 'no reload');
    assert.deepEqual(errores, []);
    console.log(`ok ${caso}: ${victima}, ${alFallar} failed request(s), then one M`);
  } catch (e) { fallidos++; console.log(`FAIL ${caso}: ${e.message.split('\n')[0]}`); }
  await page.close();
}
// The other doors with a stylesheet of their own: the sheet «Tú», the Bag, «Gente», the photo mode (asked for after the first
// frame by themselves) and the reader of the dialogue box (asked for by «Listen»).
const puertas = [
  { caso: 'you', hoja: 'ficha-estilo', pulsa: (p) => p.keyboard.press('c'), abierta: (p) => p.locator('#ficha').isVisible() },
  { caso: 'bag', hoja: 'bolsa-estilo', pulsa: (p) => p.keyboard.press('i'), abierta: (p) => p.locator('#inventario').isVisible() },
  { caso: 'people', hoja: 'gente', pulsa: (p) => p.keyboard.press('Tab'), abierta: (p) => p.evaluate(() => { const v = document.getElementById(document.querySelector('[aria-keyshortcuts="Tab"]').getAttribute('aria-controls')); return !!v && v.getClientRects().length > 0; }) },
  { caso: 'photo', hoja: 'foto', pulsa: (p) => p.evaluate(() => document.getElementById('foto-abrir').click()), abierta: (p) => p.evaluate(() => document.body.classList.contains('modo-foto')) },
  { caso: 'dialogue listen', hoja: 'lector', dialogo: true, pulsa: (p) => p.evaluate(() => document.querySelector('#dialogo .dlg-leer').click()), abierta: async (p) => (await p.locator('#dialogo .lec-barra').count()) > 0 },
];
for (const d of puertas) {
  const page = await browser.newPage({ locale: 'en-US' });
  const victima = assets.find((f) => new RegExp(`^${d.hoja}-[\\w-]{8}\\.css$`).test(f));
  let corta = true, cortados = 0, soltar;
  const retenido = new Promise((r) => { soltar = r; });
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.host !== 'motor.test') return r.abort();
    const p = u.pathname === '/' ? '/index.html' : u.pathname;
    if (corta && p === `/assets/${victima}`) { cortados++; return r.abort('internetdisconnected'); }
    if (d.dialogo && /^\/assets\/dialogo-.*\.js$/.test(p)) await retenido; // until the made-up conversation is in place
    try { return await r.fulfill({ body: await readFile(dir.path + p), contentType: tipos[extname(p)] ?? 'application/octet-stream' }); }
    catch { return r.fulfill({ status: 404, body: '' }); }
  });
  const conHoja = () => page.evaluate((f) => [...document.styleSheets].some((s) => { try { return !!s.href?.endsWith(f) && s.cssRules.length > 0; } catch { return false; } }), victima);
  try {
    assert.ok(victima, 'a stylesheet to cut');
    await page.goto('https://motor.test/', { waitUntil: d.dialogo ? 'load' : 'networkidle' });
    await page.evaluate(() => { window.sameDocument = true; });
    if (d.dialogo) {
      await page.waitForFunction(() => window.__numinia?.misiones, null, { timeout: 10000 });
      await page.evaluate(() => { window.__numinia.misiones.dialogo = () => ({ pnj: 'x', nombre: 'Tester', texto: 'A made-up line to read aloud.', opciones: ['Bye'] }); });
      soltar();
      await page.locator('#dialogo .dlg-leer').waitFor({ state: 'visible', timeout: 25000 }); // the box lands after the first frame, or its 15 s fallback
    }
    await page.waitForTimeout(1500);
    await d.pulsa(page);
    await page.waitForTimeout(1500);
    assert.ok(cortados > 0, 'the stylesheet really failed');
    assert.equal(await d.abierta(page), false, 'nothing opens unstyled');
    const antes = cortados;
    await page.waitForTimeout(1500);
    assert.equal(cortados, antes, 'nothing asks again by itself');
    await d.pulsa(page); // still offline: a second try must not mount it bare either
    await page.waitForTimeout(1500);
    assert.ok(cortados > antes, 'the next try asks for the stylesheet again');
    assert.equal(await d.abierta(page), false, 'still nothing unstyled');
    corta = false;
    await d.pulsa(page);
    await page.waitForTimeout(1500);
    assert.equal(await d.abierta(page), true, 'one more press opens it (once)');
    assert.equal(await conHoja(), true, 'with its stylesheet');
    assert.equal(await page.evaluate(() => window.sameDocument), true, 'no reload');
    assert.deepEqual(errores, []);
    console.log(`ok ${d.caso}: ${victima}, ${cortados} failed request(s), then one press`);
  } catch (e) { fallidos++; console.log(`FAIL ${d.caso}: ${e.message.split('\n')[0]} (failed requests ${cortados}, sheet ${await conHoja()})`); }
  await page.close();
}
console.log('chromium', browser.version());
await browser.close();
process.exit(fallidos ? 1 : 0);

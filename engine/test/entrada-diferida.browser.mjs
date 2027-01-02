// Opt-in check: the first press of «Tú», Q and a code lock while their chunks are still downloading. The real façades,
// synthetic data, isolated Chromium: every request is answered from a temporary build, none reaches a network.
// Usage: ../../scripts/navegador.sh node test/entrada-diferida.browser.mjs
import assert from 'node:assert/strict';
import { mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, basename, extname } from 'node:path';
import { build } from 'vite';
import { chromium } from 'playwright-core';

const src = resolve('apps/plaza');
await using dir = await mkdtempDisposable(`${tmpdir()}/entrada-`);
await writeFile(`${dir.path}/banco.js`, `
import { montarFichaPuerta } from '${src}/ficha-puerta.ts';
import { montarDialogoPuerta } from '${src}/dialogo-puerta.ts';
import { montarCerraduraPuerta } from '${src}/cerca-puerta.ts';
import { montarInteraccion } from '${src}/interactuar.ts';
import { primerCuadroDado } from '${src}/primer-cuadro.ts';
import { teclado, MUNDO } from '${src}/teclado.ts';
const nada = () => {};
window.cuenta = { q: 0, elegir: [] };
let d = null; const oyentes = [];
const ctl = { dialogo: () => d, elegir: (n) => { cuenta.elegir.push(n); return { ok: true }; }, adios: () => ({ ok: true }), estado: { ultimoRechazo: '' }, alCambiar: (f) => { oyentes.push(f); return nada; } };
window.hablar = () => { d = { pnj: 'alma', nombre: 'Alma', texto: 'Hi', opciones: ['Yes', 'No'] }; for (const f of oyentes) f('dialogo'); };
window.callar = () => { d = null; for (const f of oyentes) f('dialogo'); };
const view = { renderer: { domElement: document.getElementById('lienzo') } };
const session = { entity: 1, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: { reachable: () => [], use: () => ({ ok: true }), stateOf: () => new Map() } };
montarFichaPuerta({ session, miNombre: () => 'Ana', ponerNombre: nada, view, desde: () => 0, otros: () => ({}), avatar: () => null, mundo: () => 'QA' }, document.getElementById('tu'));
montarDialogoPuerta(ctl, document.getElementById('dialogo'), view);
const cerraduras = { cerraduras: () => [{ id: 'c1', metodo: 'codigo', abierta: false, nombre: 'Vault', x: 1, y: 0, z: 0 }], abrir: () => ({ ok: true }), estado: { ultimoRechazo: '' }, alCambiar: () => nada };
const cerca = montarCerraduraPuerta({ cerradura: cerraduras });
const inter = montarInteraccion({ session, view, boton: document.getElementById('interactuar'), ofrece: cerca.ofrece, ocupado: () => !!d, locales: (x, z) => cerca.cerca(x, z) });
// stands for what Q does in the world (voice, drop): it must not hear a Q said to someone
teclado.escuchar({ id: 'mundo-q', capa: MUNDO, accion: 'soltar', pulsar: () => { cuenta.q++; } });
window.actual = () => inter.actual()?.key ?? null;
primerCuadroDado();
`);
const salida = await build({ configFile: false, root: dir.path, publicDir: false, logLevel: 'error',
  build: { outDir: `${dir.path}/dist`, minify: false, rollupOptions: { input: `${dir.path}/banco.js` } } });
const entrada = (Array.isArray(salida) ? salida : [salida]).flatMap((r) => r.output).find((c) => c.type === 'chunk' && c.isEntry).fileName;
const tipos = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const css = await Promise.all(['tema', 'marco-casa', 'cerrar'].map((n) => readFile(`${src}/${n}.css`, 'utf8')));

const browser = await chromium.launch({ headless: true, args: ['--disable-background-networking'] });
const fallos = [];
/** A page whose downloads of the chunks named by `retenidos` wait until `soltar()`. */
async function pagina(retenidos) {
  const page = await browser.newPage({ locale: 'en-US' });
  page.setDefaultTimeout(4000);
  const errores = [], pedidos = []; page.on('pageerror', (e) => errores.push(e.message));
  let soltar; const puerta = new Promise((r) => { soltar = r; });
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><style>${css.join('\n')}</style><canvas id="lienzo"></canvas><button id="tu" type="button">You</button><button id="interactuar" type="button" hidden></button><div id="dialogo" hidden></div><script type="module" src="/${entrada}"></script>` });
    const nombre = basename(u.pathname);
    if (retenidos.test(nombre)) { pedidos.push(nombre); await puerta; }
    try { await route.fulfill({ contentType: tipos[extname(nombre)] ?? 'application/octet-stream', body: await readFile(`${dir.path}/dist${u.pathname}`) }); } catch { await route.abort(); }
  });
  await page.goto('https://localhost/');
  await page.waitForFunction(() => 'hablar' in window);
  return { page, errores, pedidos, soltar };
}
async function caso(nombre, retenidos, f) {
  const p = await pagina(retenidos);
  try { await f(p); assert.deepEqual(p.errores, []); console.log(`ok   ${nombre}`); }
  catch (e) { fallos.push(nombre); console.log(`FAIL ${nombre}: ${e.message.split('\n').slice(0, 6).join(' | ')}`); }
  finally { p.soltar(); await p.page.close(); }
}
/** The sheet is open once, dressed, and its button says so. */
async function fichaAbierta(page) {
  await page.locator('dialog#ficha[open]').waitFor();
  assert.equal(await page.locator('dialog#ficha').count(), 1);
  assert.equal(await page.locator('#tu').getAttribute('aria-expanded'), 'true');
}
const vestida = (page) => page.evaluate(() => !!getComputedStyle(document.getElementById('ficha')).getPropertyValue('--r-coral').trim()); // set by ficha.css

try {
  for (const [via, pulsar] of [['click', (p) => p.click('#tu')], ['key C', (p) => p.keyboard.press('c')], ['Enter', async (p) => { await p.focus('#tu'); await p.keyboard.press('Enter'); }]]) {
    await caso(`Tú, first ${via} during the download`, /^ficha-(?!puerta)|^ficha\.|^ficha-estilo/, async ({ page, soltar }) => {
      await pulsar(page);
      assert.equal(await page.locator('dialog#ficha').count(), 0);
      soltar();
      await fichaAbierta(page);
      assert.equal(await vestida(page), true);
      await page.click('#ficha .cerrar');
      await page.locator('dialog#ficha[open]').waitFor({ state: 'detached' });
      if (via === 'Enter') assert.equal(await page.evaluate(() => document.activeElement?.id), 'tu');
    });
  }
  await caso('Tú opens dressed when only its style is slow', /\.css$|^ficha-estilo/, async ({ page, soltar }) => {
    await page.click('#tu');
    await page.waitForTimeout(700);
    const antes = await page.locator('dialog#ficha[open]').count();
    assert.ok(antes === 0 || await vestida(page), 'the sheet is open without its stylesheet');
    soltar();
    await fichaAbierta(page);
    assert.equal(await vestida(page), true);
  });
  await caso('Q during a conversation whose box is downloading', /^dialogo[-.](?!puerta)/, async ({ page, soltar }) => {
    await page.keyboard.press('q');
    assert.equal(await page.evaluate(() => cuenta.q), 1, 'with nobody talking Q belongs to the world');
    await page.evaluate(() => hablar());
    await page.keyboard.press('q');
    assert.deepEqual(await page.evaluate(() => [cuenta.q, cuenta.elegir]), [1, []], 'unseen options: nothing is chosen, nothing leaks to the world');
    soltar();
    await page.locator('#dialogo button').first().waitFor();
    await page.keyboard.press('q');
    assert.deepEqual(await page.evaluate(() => [cuenta.q, cuenta.elegir]), [1, [2]]);
    await page.evaluate(() => callar());
    await page.keyboard.press('q');
    assert.equal(await page.evaluate(() => cuenta.q), 2);
  });
  await caso('code lock, first E during the download', /^cerradura[-.](?!logica)/, async ({ page, soltar }) => {
    await page.waitForFunction(() => actual() === 'c1');
    await page.keyboard.press('e');
    await page.keyboard.press('e');
    soltar();
    await page.locator('#cerradura-teclado').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#cerradura-teclado').count(), 1);
    assert.equal(await page.evaluate(() => !!document.activeElement?.closest('#cerradura-teclado')), true);
  });
  await caso('code lock, prompt pressed before the download', /^cerradura[-.](?!logica)/, async ({ page, soltar }) => {
    await page.click('#interactuar');
    soltar();
    await page.locator('#cerradura-teclado').waitFor({ state: 'visible' });
  });
} finally { await browser.close(); }
assert.deepEqual(fallos, []);

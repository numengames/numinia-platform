// Opt-in browser check of the visual laws of zones (light, solar clock, ground scale): crossing the edges, coming back
// on leaving and world edits made while inside, read from what is really drawn. No server, world files or live instance.
// From the repository root, under a browser slot:  navegador.sh node test/leyes-visuales.browser.mjs [--trace]
import assert from 'node:assert/strict';
import { mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { build } from 'vite';
import { chromium } from 'playwright-core';
import { resolveChrome } from '../tools/e2e-chrome.mjs';

const result = await build({ configFile: false, publicDir: false, logLevel: 'error',
  build: { write: false, minify: false, lib: { entry: 'test/util/banco-leyes-visuales.ts', name: 'bench', formats: ['iife'] } } });
const code = (Array.isArray(result) ? result : [result]).flatMap(r => r.output).find(c => c.type === 'chunk' && c.isEntry).code;

const box = { x: 0, z: 0, ancho: 4, fondo: 4 };
const WORLD = { suelo: { tipo: 'hierba' }, sol: { sigueAlReal: true } };
// A [-2,2]: light. B [0,4]: light (second in the file), solar clock, ground scale.
const RULES = { zonas: [{ ...box, exposicion: 0.4, ambiente: 0.1 }, { ...box, x: 2, exposicion: 2.5, hora: 22, sueloEscala: 4 }] };
const SWITCHED = { zonas: [{ ...RULES.zonas[1], iniciar: 'on', restaurar: 'off' }] };

const trace = process.argv.includes('--trace'), log = [];
await using home = await mkdtempDisposable(`${tmpdir()}/leyes-`);
const browser = await chromium.launch({ executablePath: resolveChrome(), headless: true,
  env: { PATH: process.env.PATH, HOME: home.path, TMPDIR: home.path },
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-networking'] });
const failures = [];
try {
  async function open(rules, { holdTextures = false } = {}) {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 }, locale: 'en-US' });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    let release; const held = new Promise(r => { release = r; }); if (!holdTextures) release();
    let png;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://localhost') return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0">' });
      if (!url.pathname.startsWith('/a/')) return route.abort();
      await held; return route.fulfill({ contentType: 'image/png', body: png });
    });
    await page.goto('https://localhost/');
    png = Buffer.from(await page.evaluate(() => { // a synthetic checkerboard for every ground file
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#304030'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
      return c.toDataURL().split(',')[1];
    }), 'base64');
    await page.addScriptTag({ content: code });
    await page.evaluate(async ([w, r]) => { window.b = await bench.banco(w, r); }, [WORLD, rules]);
    const call = (name, ...args) => page.evaluate(([n, a]) => window.b[n](...a), [name, args]);
    const shot = async label => { const s = await call('foto'); log.push({ label, ...s }); return s; };
    const go = async (x, label = `x=${x}`) => { await call('va', x); return shot(label); };
    return { page, call, shot, go, release, errors };
  }
  const check = (name, fn) => { try { fn(); } catch (e) { failures.push(`${name}: ${e.message.split('\n')[0]} ${JSON.stringify([e.actual, e.expected])}`); } };
  const near = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
  // The sky is rebaked after leaving, so pixels are compared with a small tolerance (0..255 mean).
  const same = (a, b) => { const { luz: x, ...p } = a, { luz: y, ...q } = b; assert.deepEqual(p, q); near(x, y, 1); };
  const reps = m => Math.round(1000 / m * 100) / 100;

  { // edges and restore
    const t = await open(RULES);
    const out = await t.go(20, 'outside'), a = await t.go(-1.99, 'A just in'), before = await t.go(-2.02, 'A just out');
    check('edge', () => { near(a.exposicion, 0.4); same(before, out); assert.ok(a.luz < out.luz - 10, `${a.luz} < ${out.luz}`); });
    const both = await t.go(1, 'A+B'), b = await t.go(3, 'B only'), back = await t.go(20, 'left');
    check('overlap', () => { near(both.exposicion, 0.4); near(b.exposicion, 2.5); assert.ok(both.sol < 0 && b.sol < 0); near(both.metros, out.metros * 4, 0.05); });
    check('ground drawn', () => { near(out.repite, reps(out.metros), 0.1); near(b.repite, reps(b.metros), 0.1); });
    check('restore', () => same(back, out));
    for (let i = 0; i < 10; i++) { await t.call('va', 1); await t.call('va', 20); }
    const again = await t.shot('after 10 crossings');
    check('repeat crossings', () => same(again, out));
    check('no page errors', () => assert.deepEqual(t.errors, []));
    await t.page.close();
  }
  { // the world changes while the person is inside
    const t = await open(RULES);
    await t.go(20, 'edit: outside'); const in0 = await t.go(3, 'edit: inside');
    await t.call('ajustar', { exposicion: 1.7, sueloEscala: 2, solHora: false, solAltura: 10, solRumbo: 90 });
    const in1 = await t.shot('edit: inside after world edit');
    check('edit inside keeps the zone', () => { near(in1.exposicion, 2.5); near(in1.sol, in0.sol); near(in1.repite, in0.repite); });
    const out1 = await t.go(20, 'edit: left');
    check('edit shows on leaving', () => { near(out1.exposicion, 1.7); near(out1.sol, 10, 0.5); near(out1.repite, reps(out1.metros), 0.1); near(out1.metros, in0.metros / 2, 0.05); });
    await t.call('va', 3); await t.call('ajustar', { suelo: 'liso' }); await t.call('ajustar', { suelo: 'hierba' });
    const swapped = await t.shot('edit: ground swapped inside');
    check('ground swap inside', () => near(swapped.repite, reps(swapped.metros), 0.1));
    await t.call('preset', 'noche'); const nightIn = await t.shot('edit: preset inside');
    const nightOut = await t.go(20, 'edit: preset, left');
    check('preset inside', () => { near(nightIn.exposicion, 2.5); near(nightOut.repite, reps(nightOut.metros), 0.1); });
    await t.call('va', 3); await t.call('restaurar'); const restIn = await t.shot('edit: restore-all inside');
    // «Restore all» switches the profile off, and zones without their own switch follow it (server rule, as for gravity).
    check('restore-all inside turns the zone off', () => { near(restIn.exposicion, 1); near(restIn.repite, reps(restIn.metros), 0.1); });
    await t.page.close();
  }
  { // a switched zone goes on and off under the person's feet
    const t = await open(SWITCHED);
    const off = await t.go(3, 'switch: inside, off');
    await t.call('pulsa', 'on'); const on = await t.shot('switch: on');
    await t.call('ajustar', { exposicion: 1.3 }); await t.call('pulsa', 'off'); const offAgain = await t.shot('switch: off after edit');
    check('switch', () => { near(on.exposicion, 2.5); near(offAgain.exposicion, 1.3); near(offAgain.sol, off.sol, 0.5); near(offAgain.repite, off.repite); });
    await t.page.close();
  }
  { // the visitor's real sun comes back the moment they leave a clock zone
    const t = await open(RULES);
    await t.go(20, 'real sun: world'); await t.call('solReal'); const real = await t.shot('real sun: on, outside');
    await t.call('va', 3); await t.call('revisarSol'); const inside = await t.shot('real sun: inside clock zone');
    const out = await t.go(20, 'real sun: left, before any periodic check');
    check('zone clock wins', () => assert.ok(inside.sol < 0, `${inside.sol} < 0`));
    check('real sun restored on leaving', () => near(out.sol, real.sol, 0.1));
    await t.page.close();
  }
  for (const tier of ['A', 'B']) { // the baked sky and its light follow the visitor's real sun (B also bakes the background)
    const t = await open(RULES);
    await t.call('nivel', tier); const world = await t.go(20, `bake ${tier}: world`);
    const count = () => t.call('horneados'), n0 = await count();
    await t.call('solReal'); const real = await t.shot(`bake ${tier}: real sun on`), n1 = await count();
    await t.call('va', 3); await t.shot(`bake ${tier}: zone`); const out = await t.go(20, `bake ${tier}: rebaked after zone`), n2 = await count();
    check(`${tier} bake on activation`, () => { assert.equal(n1, n0 + 1); near(real.luz, out.luz, 1); });
    for (let i = 0; i < 5; i++) await t.call('revisarSol');
    await t.shot(`bake ${tier}: same sun`); const n3 = await count();
    check(`${tier} no bake for the same sun`, () => assert.equal(n3, n2));
    await t.call('minutos', 360); const later = await t.shot(`bake ${tier}: six hours later`), n4 = await count();
    check(`${tier} bake when the real sun moves`, () => { assert.ok(later.sol < real.sol - 10); assert.equal(n4, n3 + 1); });
    await t.call('sinSolReal'); const off = await t.shot(`bake ${tier}: real sun off`), n5 = await count();
    check(`${tier} bake on switching off`, () => { assert.equal(n5, n4 + 1); same(off, world); });
    check(`${tier} no page errors`, () => assert.deepEqual(t.errors, []));
    await t.page.close();
  }
  { // arriving inside a zone while the ground's file is still downloading
    const t = await open(RULES, { holdTextures: true });
    await t.call('va', 3); await t.shot('slow ground: inside, loading'); t.release();
    const loaded = await t.shot('slow ground: loaded');
    check('ground scale after a late load', () => near(loaded.repite, reps(loaded.metros), 0.1));
    const out = await t.go(20, 'slow ground: left');
    check('ground scale restored after a late load', () => near(out.repite, reps(out.metros), 0.1));
    await t.page.close();
  }
} finally { await browser.close(); }
if (trace) console.log(log.map(l => JSON.stringify(l)).join('\n'));
assert.deepEqual(failures, [], failures.join('\n'));
console.log(`visual zone laws: ${log.length} readings, all checks passed`);

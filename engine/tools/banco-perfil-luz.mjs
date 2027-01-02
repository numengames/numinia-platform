// Run from the repository root with Node 24 and an existing Playwright Chromium.
// Local modules only: no HTTP server, world files, texture downloads or live instance.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from 'playwright-core';
import { profile } from '../test/util/perfil-luz.ts';
import { baseDelMundo } from '../features/entorno/server.ts';

const output = process.argv[2] ?? '.run/perfil-luz';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  const imports = {
    'three/webgpu': '/node_modules/three/build/three.webgpu.js',
    'three/tsl': '/node_modules/three/build/three.tsl.js',
    'three/addons/': '/node_modules/three/examples/jsm/',
  };
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bench.invalid') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
      body: `<script type="importmap">${JSON.stringify({ imports })}</script>` });
    if (!/^\/(packages\/render\/src|node_modules\/three)\/[\w./-]+\.(js|ts)$/.test(url.pathname)) return route.abort();
    const src = await readFile('.' + url.pathname, 'utf8');
    await route.fulfill({ contentType: 'text/javascript', body: url.pathname.endsWith('.ts') ? stripTypeScriptTypes(src) : src });
  });
  await page.goto('https://bench.invalid');
  const profiles = [baseDelMundo(undefined), profile().read()];
  for (const tier of ['A', 'C']) {
    const { image, rows, changed } = await page.evaluate(async ({ profiles, tier }) => {
      const T = await import('three/webgpu');
      const { crearEntorno } = await import('/packages/render/src/entorno.ts');
      const renderer = new T.WebGPURenderer({ forceWebGL: true });
      const w = 480, h = 300;
      renderer.setSize(w, h);
      await renderer.init();
      const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, w / h, 0.1, 600);
      camera.position.set(-5, 3.2, -5); camera.lookAt(0, 0.9, 0);
      const world = new T.Group(), hemi = new T.HemisphereLight(), sun = new T.DirectionalLight();
      const ground = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial());
      ground.rotation.x = -Math.PI / 2;
      scene.add(world, hemi, sun); world.add(ground);
      const env = crearEntorno({ renderer, scene, world, camera, hemi, sun, ground, grid: new T.Group(), hitos: [],
        aparato: { mobile: tier === 'C' }, fichero: () => { throw Error('unexpected asset'); }, foco: () => ({ x: 0, z: 0 }) });
      env.simularNivel(tier); env.nubesQuietas(true);
      await import('three/addons/objects/SkyMesh.js');
      await new Promise(resolve => setTimeout(resolve, 0));
      function add(geometry, material, x, y, z) {
        const mesh = new T.Mesh(geometry, material); mesh.position.set(x, y, z);
        mesh.castShadow = mesh.receiveShadow = true; world.add(mesh); return mesh;
      }
      const matte = new T.MeshStandardMaterial({ color: 0xbcbcbc, roughness: 1 });
      add(new T.BoxGeometry(1.7, 2, 1.7), matte, 0, 1, 0);
      add(new T.SphereGeometry(0.85, 48, 32), matte, 1.5, 0.85, -1.5);
      const black = add(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0, metalness: 1 }), -1.5, 0.5, 1.5);
      const sheet = document.createElement('canvas'); sheet.width = 2*w; sheet.height = h;
      const ctx = sheet.getContext('2d', { willReadFrequently: true });
      const rows = [], frames = [];
      renderer.info.autoReset = false;
      for (const p of profiles) {
        env.aplicar(p); env.actualizar();
        // Light colour and intensity nodes refresh once per animation frame.
        await new Promise(requestAnimationFrame);
        renderer.render(scene, camera);
        await new Promise(requestAnimationFrame);
        renderer.info.reset(); renderer.render(scene, camera);
        const offset = rows.length*w;
        ctx.drawImage(renderer.domElement, offset, 0);
        const pixels = ctx.getImageData(offset, 0, w, h).data; frames.push(pixels);
        function luma(point) {
          const q = point.clone().project(camera);
          const x = Math.round((1+q.x)*w/2), y = Math.round((1-q.y)*h/2);
          let sum = 0;
          for (let j = y-4; j <= y+4; j++) for (let i = x-4; i <= x+4; i++) {
            const k = 4*(j*w+i); sum += pixels[k]*0.2126 + pixels[k+1]*0.7152 + pixels[k+2]*0.0722;
          }
          return +(sum/81).toFixed(2);
        }
        const a = luma(new T.Vector3(-0.85, 1, 0)), b = luma(new T.Vector3(0, 1, -0.85));
        const top = luma(new T.Vector3(0, 2, 0));
        const state = env.estado();
        rows.push({ tier, fill: state.relieve, light: state.luzEntorno, exposure: state.exposicion,
          calls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles,
          faces: [a,b,top], sideGap: +Math.abs(a-b).toFixed(2),
          topGap: +(top-(a+b)/2).toFixed(2), black: luma(black.position) });
      }
      let changed = 0;
      for (let i = 0; i < frames[0].length; i += 4) {
        if ([0,1,2].some(c => Math.abs(frames[0][i+c]-frames[1][i+c]) >= 3)) changed++;
      }
      renderer.dispose();
      return { rows, changed, image: sheet.toDataURL() };
    }, { profiles, tier });
    console.log(JSON.stringify({ rows, changed, errors }));
    await writeFile(`${output}/${tier}.png`, Buffer.from(image.split(',')[1], 'base64'));
    const [before, after] = rows;
    assert.deepEqual(errors, []);
    assert.equal(after.light, tier === 'A' ? 'cielo' : 'no');
    assert.ok(after.calls > 0 && changed > 0);
    // The sky map already separates the two walls. Check the lit cap against
    // their mean there, and the two otherwise identical shaded walls without it.
    if (tier === 'A') assert.ok(after.topGap > before.topGap && after.sideGap >= before.sideGap * 0.8);
    else assert.ok(after.sideGap > before.sideGap && after.faces[0] >= before.faces[0]);
    assert.ok(after.black <= before.black && after.black < 1);
    for (const key of ['calls', 'triangles', 'exposure', 'light']) assert.equal(after[key], before[key], key);
  }
} finally { await browser.close(); }

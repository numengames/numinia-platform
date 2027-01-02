// Opt-in check (MIS-040): one browser shares a picture on a video screen, a second, isolated one receives it and declares it.
// The real built page and the real server on an ephemeral loopback port, on a throwaway world with synthetic data; the
// "screen" is a canvas drawn by the test and its sound a 1237 Hz oscillator (no desktop, camera or microphone capture). The sound is
// measured on an analyser tapped off whatever the page connects to its audio output: the signal, not a person hearing it.
// Usage: npm run build && ../../../scripts/navegador.sh node test/media-recepcion.browser.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { resolveChrome } from '../tools/e2e-chrome.mjs';
import { pantallaVacia } from '../apps/plaza/pantalla-vacia.ts';
import { objetos } from '../features/objetos/feature.ts';

const TONE_HZ = 1237, AUDIBLE_DB = -80, SILENT_DB = -90; // not a musical note
const root = resolve('.'), code = randomBytes(18).toString('hex');
await using dir = await mkdtempDisposable(`${tmpdir()}/recepcion-`);
const world = `${dir.path}/mundo`;
const port = await new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const env = { PATH: process.env.PATH, HOME: dir.path, TMPDIR: dir.path, PORT: String(port), HOST: '127.0.0.1', MOTOR_MUNDO: world,
  MOTOR_PLANTILLA: 'blank-world', MOTOR_HABITANTES: 'no', MOTOR_ADMIN: code, MOTOR_SECRET: randomBytes(24).toString('hex'), WWW_DIR: `${root}/dist/plaza` };

// ---------- the synthetic world: one video screen, one guide, two two-step quests ----------
const clip = Buffer.from(await pantallaVacia('clip', () => false).arrayBuffer()), sha = createHash('sha256').update(clip).digest('hex');
const row = { modelo: sha, x: 0, y: 0, z: -3, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, nombre: 'QA screen', decorado: false, fijado: true, animar: true, tipo: 'video', ext: 'webm', oculto: false, volumen: 1,
  solido: false, colision: 'ninguna', bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: 'burbuja', radio: 8, grupo: 'auto', huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: '' };
const mission = (id, accion) => ({ formato: 'mision@1', id, titulo: id, descripcion: 'Synthetic check.',
  pasos: ['a', 'b'].map((p) => ({ id: p, tipo: 'hace', texto: `${accion} ${p}`, accion, cual: 'o1' })) });
const guide = { formato: 'pnj@1', id: 'guia', nombre: 'Guide', posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: 'n' }], nodos: { n: { texto: 'Pick.', opciones: [
  { texto: 'Send', accion: { tipo: 'dar_mision', mision: 'emit' } }, { texto: 'Receive', accion: { tipo: 'dar_mision', mision: 'receive' } }] } } } };
const put = async (path, data) => { await mkdir(resolve(world, path, '..'), { recursive: true }); await writeFile(`${world}/${path}`, data); };

let server, browser; const log = [];
async function stop() {
  if (!server || server.exitCode !== null) return;
  const out = new Promise((r) => server.once('exit', r)); server.kill('SIGTERM'); await out;
}
async function start() {
  server = spawn(process.execPath, ['packages/server/src/main.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [server.stdout, server.stderr]) s.on('data', (d) => log.push(String(d)));
  for (let i = 0; i < 300; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) return; } catch { /* not up yet */ }
    if (server.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`the server did not start:\n${log.join('')}`);
}
const done = (t) => console.log(`✔ ${t}`);
try {
  await start(); await stop(); // the first start makes the world from the template
  await put('aventura/misiones/emit.json', JSON.stringify(mission('emit', 'emite_confirmado')));
  await put('aventura/misiones/receive.json', JSON.stringify(mission('receive', 'confirma_directo')));
  await put('aventura/pnj/guia.json', JSON.stringify(guide));
  await put(`datos/activos/${sha}.webm`, clip);
  await put('datos/objetos.jsonl', `${JSON.stringify({ t: '2026-01-01T00:00:00.000Z', v: objetos.version, op: 's', key: 'o1', value: row })}\n`);
  await start();

  browser = await chromium.launch({ executablePath: resolveChrome(), args: ['--no-sandbox', '--disable-background-networking', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  const open = async (option) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', serviceWorkers: 'block' });
    // nothing leaves loopback
    await context.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    await context.addInitScript((hz) => {
      const connect = AudioNode.prototype.connect, taps = new Map();
      AudioNode.prototype.connect = function (target, ...rest) {
        if (target instanceof AudioDestinationNode) {
          let tap = taps.get(this.context);
          if (!tap) { tap = this.context.createAnalyser(); tap.fftSize = 8192; tap.smoothingTimeConstant = 0; taps.set(this.context, tap); }
          connect.call(this, tap);
        }
        return connect.call(this, target, ...rest);
      };
      // level in dB of the test tone at the page's output, -1000 = no tone. The world makes its own sounds, some with narrow
      // lines close to the tone (the quest jingle has one under 3 Hz away), so only a line that stands 25 dB above the median of
      // the bins around it AND sits within 1.5 Hz of the oscillator counts (parabolic fit on the peak; the tone reads within 0.1 Hz).
      globalThis.__tone = () => Math.max(-1000, ...[...taps].map(([ctx, tap]) => {
        const bins = new Float32Array(tap.frequencyBinCount); tap.getFloatFrequencyData(bins);
        const width = ctx.sampleRate / tap.fftSize, i = Math.round(hz / width), near = [...bins.slice(i - 2, i + 3)];
        const peak = Math.max(...near), k = i - 2 + near.indexOf(peak), [l, m, r] = bins.slice(k - 1, k + 2);
        const at = (k + (l - r) / 2 / (l - 2 * m + r)) * width, around = [...bins.slice(i - 60, i - 12), ...bins.slice(i + 13, i + 61)].sort((a, b) => a - b);
        const over = peak - around[around.length >> 1];
        if (!(ctx.state === 'running' && over > 25 && Math.abs(at - hz) < 1.5)) return -1000;
        globalThis.__heard = `${at.toFixed(2)} Hz, ${peak.toFixed(1)} dB, ${over.toFixed(0)} dB over its surroundings`;
        return peak;
      }));
    }, TONE_HZ);
    const page = await context.newPage(), errors = []; page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${port}/?webgl2`);
    await page.waitForFunction(() => globalThis.__numinia?.session?.entity >= 0 && globalThis.__numinia.probe?.done, null, { timeout: 40000 });
    await page.waitForFunction(() => globalThis.__numinia.view.pantallas().some((s) => s.key === 'o1'));
    await page.keyboard.press('Shift'); // the person's gesture: without it no sound starts
    await page.evaluate(() => globalThis.__numinia.session.features.send('pnj', 'hablar', { pnj: 'guia' }));
    await page.waitForTimeout(400);
    await page.evaluate((n) => globalThis.__numinia.session.features.send('pnj', 'elegir', { pnj: 'guia', opcion: n }), option);
    await page.waitForFunction(() => globalThis.__numinia.misiones.libro().length === 1);
    await page.evaluate(() => globalThis.__numinia.session.features.send('pnj', 'adios', { pnj: 'guia' }));
    return Object.assign(page, { errors, ctx: context });
  };
  const step = (page) => page.evaluate(() => { const q = globalThis.__numinia.misiones.libro()[0]; return q.estado === 'hecha' ? -1 : q.paso; });
  const stats = (page) => page.evaluate(() => ({ ...globalThis.__numinia.pantallaRed.estado }));
  const wait = (page, ms = 1200) => page.waitForTimeout(ms);
  const panel = async (page) => { await page.evaluate(() => document.getElementById('pantalla-panel-abrir').click()); await page.locator('#pantalla-panel').waitFor(); };

  const audible = async (page) => {
    await page.waitForFunction((db) => globalThis.__tone() > db, AUDIBLE_DB);
    // the first reading above the line has the analyser window half filled: let it fill before reporting a level
    await page.waitForTimeout(1500);
    assert.ok(await page.evaluate(() => globalThis.__tone()) > AUDIBLE_DB, 'the tone did not hold');
    console.log(`  tone ${(await page.evaluate(() => globalThis.__tone())).toFixed(1)} dB`);
  };
  const silent = async (page) => {
    await page.waitForFunction((db) => globalThis.__tone() < db, SILENT_DB);
    for (let i = 0; i < 8; i++) { await page.waitForTimeout(150); const db = await page.evaluate(() => globalThis.__tone()); assert.ok(db < SILENT_DB, `the tone came back: ${await page.evaluate(() => globalThis.__heard)}`); }
  };
  const drawing = async (page) => { const n = (await stats(page)).tramasVistas; await page.waitForFunction((k) => globalThis.__numinia.pantallaRed.estado.tramasVistas > k + 3, n); };
  const goTo = async (page, x, z) => {
    const here = () => page.waitForFunction(([px, pz]) => { const p = globalThis.__numinia.session.selfPosition(1); return Math.hypot(p.x - px, p.z - pz) < 3; }, [x, z], { timeout: 8000 }).then(() => true, () => false);
    for (let i = 0, trip; i < 6; i++) { // a second trip may have to wait its turn
      trip = await page.evaluate(([px, pz]) => globalThis.__numinia.viajar.irAPunto(px, pz), [x, z]);
      if (await here()) return;
    }
    throw new Error(`could not get to ${x},${z}: ${JSON.stringify(trip)}`);
  };

  const sender = await open(1), receiver = await open(2);
  await sender.evaluate((c) => globalThis.__numinia.session.features.send('chat', 'decir', { texto: `/dueño ${c}` }), code);
  await sender.waitForFunction(() => globalThis.__numinia.ajustesMundo.estado.compartir === true);
  const share = async () => {
    await sender.evaluate((hz) => {
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 180;
      const ctx = canvas.getContext('2d'); let n = 0;
      setInterval(() => { ctx.fillStyle = n++ % 2 ? '#c22' : '#22c'; ctx.fillRect(0, 0, 320, 180); }, 100);
      navigator.mediaDevices.getDisplayMedia = async () => {
        const audio = window.toneContext ??= new AudioContext(), tone = audio.createOscillator(), out = audio.createMediaStreamDestination();
        await audio.resume();
        tone.frequency.value = hz; tone.connect(out); tone.start();
        return (window.synthetic = new MediaStream([...canvas.captureStream(10).getTracks(), ...out.stream.getTracks()]));
      };
      return globalThis.__numinia.compartir.compartirPantalla('o1');
    }, TONE_HZ);
    await receiver.waitForFunction(() => globalThis.__numinia.pantallaRed.liveAt('o1')?.reception()?.drawn === true);
  };
  await silent(receiver);
  // the detector itself, on signals played in the receiving page: how many of the readings during each one count as the tone
  const probe = (signal) => receiver.evaluate(async ({ hz, file, gate }) => {
    const ctx = new AudioContext(), out = ctx.createGain(); await ctx.resume(); out.connect(ctx.destination);
    let source, seconds = 0.8;
    if (file) { source = ctx.createBufferSource(); source.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(file), (c) => c.charCodeAt(0)).buffer); seconds = source.buffer.duration + 0.2; out.gain.value = 0.16; }
    else { source = ctx.createOscillator(); source.frequency.value = hz; out.gain.value = 0.002; }
    if (gate) for (let t = 0; t < seconds; t += 0.025) { out.gain.setValueAtTime(0.002, ctx.currentTime + t); out.gain.setValueAtTime(0, ctx.currentTime + t + 0.02); }
    source.connect(out); source.start();
    let hits = 0;
    for (const end = performance.now() + seconds * 1000; performance.now() < end;) { await new Promise((r) => setTimeout(r, 25)); if (globalThis.__tone() > -90) hits++; }
    await ctx.close();
    return hits;
  }, signal);
  const jingle = (await readFile('activos/sonidos/ui-logro/ui-logro-01.opus')).toString('base64');
  assert.ok(await probe({ hz: TONE_HZ }) > 5, 'a faint tone must count');
  assert.ok(await probe({ hz: TONE_HZ, gate: true }) > 5, 'a faint tone full of holes must count');
  assert.equal(await probe({ hz: TONE_HZ + 3 }), 0, 'a line 3 Hz off must not count');
  assert.equal(await probe({ file: jingle }), 0, 'the world\'s quest jingle must not count');
  done('the detector hears a faint or broken test tone and ignores a line 3 Hz off and the world\'s jingle');
  await share();
  await audible(receiver);
  await silent(sender);
  assert.ok((await stats(sender)).sonidoEnviado > 0 && (await stats(receiver)).sonidoOido > 0);
  done('the synthetic tone reaches the receiving page\'s audio output inside the screen radius, not the sender\'s');
  const first = await stats(receiver);
  assert.ok(first.tramasVistas > 0 && (await stats(sender)).tramasEnviadas > 0);
  await wait(receiver);
  assert.deepEqual([await step(sender), await step(receiver)], [0, 0]);
  done('the second browser draws the live picture; receiving alone advances neither quest');

  await panel(receiver);
  const button = receiver.getByRole('button', { name: 'Confirm I receive this live video for missions' });
  await button.click();
  await sender.waitForFunction(() => globalThis.__numinia.misiones.libro()[0].paso === 1);
  await receiver.waitForFunction(() => globalThis.__numinia.misiones.libro()[0].paso === 1);
  await button.waitFor({ state: 'hidden' });
  assert.equal((await receiver.evaluate(() => globalThis.__numinia.pantallaRed.liveAt('o1').reception())).declarationSent, true);
  done('the declaration in the second browser advances one step on each side, and the button goes away');

  const again = await receiver.evaluate(() => {
    const api = globalThis.__numinia, id = api.pantallaRed.liveAt('o1').id;
    const page = api.pantallaRed.confirmar(id);
    // a page that skips its own guard: the server has to hold
    const raw = api.session.features.send('misiones', 'confirmarDirecto', { emision: id }).ok;
    return { id, page, raw };
  });
  assert.equal(again.page, false); assert.equal(again.raw, true);
  await wait(receiver);
  assert.deepEqual([await step(sender), await step(receiver)], [1, 1]);
  done('a repeated declaration, from the page or straight to the server, advances nothing');

  await panel(receiver);
  await receiver.getByRole('button', { name: 'Mute', exact: true }).click();
  await silent(receiver); await drawing(receiver);
  await receiver.getByRole('button', { name: /Mute$/, pressed: true }).click(); // pressed, the style prefixes «✓» to its name
  await audible(receiver);
  done('muting this output silences the tone and keeps the picture; unmuting brings it back');
  await receiver.keyboard.press('Escape');

  // outside the screen's 8 m bubble, still within the relay's reach
  await goTo(receiver, 0, 17);
  await silent(receiver); await drawing(receiver);
  const heard = (await stats(receiver)).sonidoOido;
  await receiver.waitForFunction((n) => globalThis.__numinia.pantallaRed.estado.sonidoOido > n, heard);
  await goTo(receiver, 0, 0);
  await audible(receiver); await drawing(receiver);
  done('outside the radius the picture goes on and the tone is silent (packets still arrive); inside it sounds again');

  // beyond the relay's reach (40 m + 5): neither picture nor sound, and both return without a new press
  await goTo(receiver, 0, 57);
  await receiver.waitForFunction(() => !globalThis.__numinia.pantallaRed.liveAt('o1') && globalThis.__numinia.pantallaRed.estado.viendo === 0);
  await silent(receiver);
  await goTo(receiver, 0, 0);
  await receiver.waitForFunction(() => globalThis.__numinia.pantallaRed.liveAt('o1')?.reception()?.drawn === true);
  await audible(receiver);
  done('beyond the relay\'s reach picture and tone both end, and both return on coming back');

  // the receiver leaves and comes back (same person): a new reception, the sender is not credited again
  await receiver.reload();
  await receiver.waitForFunction(() => globalThis.__numinia?.pantallaRed?.liveAt('o1')?.reception()?.drawn === true, null, { timeout: 40000 });
  assert.equal((await receiver.evaluate(() => globalThis.__numinia.pantallaRed.liveAt('o1').reception())).declarationSent, false);
  await receiver.keyboard.press('Shift');
  await audible(receiver); await drawing(receiver);
  await wait(receiver);
  assert.deepEqual([await step(sender), await step(receiver)], [1, 1]);
  done('a reconnected receiver draws again and nothing advances by itself');

  // by design (no viewer history is kept): a new declaration counts for the receiver's own next step, never again for the sender's
  await panel(receiver);
  await button.click();
  await receiver.waitForFunction(() => globalThis.__numinia.misiones.libro()[0].estado === 'hecha');
  await wait(receiver);
  assert.equal(await step(sender), 1);
  done('declaring again after reconnecting advances the receiver only, not the sender');

  // the server goes away and returns: captures close, nothing is shared again without a new press
  await stop();
  await sender.waitForFunction(() => window.synthetic.getTracks().every((t) => t.readyState === 'ended') && !globalThis.__numinia.compartir.estado.compartiendo);
  await receiver.waitForFunction(() => !globalThis.__numinia.pantallaRed.liveAt('o1') && globalThis.__numinia.pantallaRed.estado.viendo === 0);
  await silent(receiver);
  await start();
  for (const p of [sender, receiver]) await p.waitForFunction(() => globalThis.__numinia.conexion().estado === 'conectada' && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await wait(sender, 2500);
  assert.equal((await stats(sender)).enviando, null);
  assert.equal(await receiver.evaluate(() => !!globalThis.__numinia.pantallaRed.liveAt('o1')), false);
  done('a lost connection stops capture and reception; reconnecting does not share again');

  await share();
  await audible(receiver);
  await sender.ctx.close();
  await receiver.waitForFunction(() => !globalThis.__numinia.pantallaRed.liveAt('o1') && globalThis.__numinia.pantallaRed.estado.viendo === 0);
  await silent(receiver);
  done('closing the sender ends picture and tone in the other browser');
  assert.deepEqual([...sender.errors, ...receiver.errors], []);
} catch (e) {
  console.error(log.join('').split(code).join('***').slice(-3000));
  throw e;
} finally {
  await browser?.close(); await stop();
}

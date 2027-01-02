// Opt-in check: does a video screen still sound after the page places it again (what a reconnection does)?
// A synthetic page bundled in memory runs the real screen loader, video medium and audio graph. No server, port, world,
// microphone or capture: the file is recorded from a canvas and an oscillator, and the live share is built the same way.
// Measured on an analyser tapped off whatever connects to the audio output.
// Usage: NAVEGADOR_CPU=1 <lab>/scripts/navegador.sh node test/media-reconnect-audio.browser.mjs
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { rolldown } from 'rolldown';
import { resolveChrome } from '../tools/e2e-chrome.mjs';

const ENTRY = '\0synthetic', root = resolve('.'), src = `${root}/packages/render/src`;
const build = await rolldown({
  input: ENTRY, platform: 'browser',
  plugins: [{ name: 'entry', resolveId: (id) => (id === ENTRY ? id : null), load: (id) => (id === ENTRY ? `
    import * as THREE from ${JSON.stringify(`${root}/node_modules/three/build/three.webgpu.js`)};
    import { crearCargaMedios } from ${JSON.stringify(`${src}/vista/carga-medios.ts`)};
    import { audio } from ${JSON.stringify(`${src}/audio/nucleo.ts`)};
    globalThis.lib = { THREE, crearCargaMedios, audio };` : null) }],
});
const { output } = await build.generate({ format: 'iife', codeSplitting: false });
await build.close();

function page() {
  const connect = AudioNode.prototype.connect, taps = new Map();
  AudioNode.prototype.connect = function (target, ...rest) {
    if (target instanceof AudioDestinationNode) {
      let tap = taps.get(this.context);
      if (!tap) { tap = this.context.createAnalyser(); tap.fftSize = 16384; taps.set(this.context, tap); }
      connect.call(this, tap);
    }
    return connect.call(this, target, ...rest);
  };
  // amplitude of one tone at the output
  globalThis.level = (hz) => Math.max(0, ...[...taps].map(([ctx, tap]) => {
    const x = new Float32Array(tap.fftSize); tap.getFloatTimeDomainData(x);
    let c = 0, s = 0;
    for (let i = 0; i < x.length; i++) { const w = 2 * Math.PI * hz * i / ctx.sampleRate; c += x[i] * Math.cos(w); s += x[i] * Math.sin(w); }
    return 2 * Math.hypot(c, s) / x.length;
  }));

  let tones;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function feed(hz) {
    tones ??= new AudioContext();
    void tones.resume();
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 90;
    const g = canvas.getContext('2d'); let n = 0;
    const timer = setInterval(() => { g.fillStyle = n++ % 2 ? '#246' : '#642'; g.fillRect(0, 0, 160, 90); }, 66);
    const osc = tones.createOscillator(), out = tones.createMediaStreamDestination();
    osc.frequency.value = hz; osc.connect(out); osc.start();
    const stream = canvas.captureStream(15);
    stream.addTrack(out.stream.getAudioTracks()[0]);
    return { stream, stop() { clearInterval(timer); osc.stop(); for (const t of stream.getTracks()) t.stop(); } };
  }

  globalThis.setup = async () => {
    const source = feed(660), recorder = new MediaRecorder(source.stream, { mimeType: 'video/webm;codecs=vp8,opus' }), parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.start(); await sleep(4000);
    await new Promise((r) => { recorder.onstop = r; recorder.stop(); });
    source.stop();
    const url = URL.createObjectURL(new Blob(parts, { type: 'video/webm' }));
    const { THREE, crearCargaMedios } = globalThis.lib;
    const things = new Map(), ear = () => ({ x: 0, y: 1.6, z: 0 });
    const media = crearCargaMedios({ things, assetUrl: () => url, nivel: () => 'A', verOcultos: () => false,
      radioDe: () => 1, persona: ear, empieza() {}, acaba() {} });
    const listener = new THREE.Object3D(); listener.position.set(0, 1.6, 0);
    // What the view does every frame.
    setInterval(() => { for (const s of things.values()) s.medio?.actualizar(s.group, listener, { volume: 1, radius: 8, reach: 'burbuja' }); media.revisarDirectos(); }, 30);
    function place(key, link) {
      const group = new THREE.Group(); group.position.set(0, 1.6, -2);
      const s = { want: { kind: 'video', model: 'screen.glb', ext: 'webm', sx: 1, ...(link ? { fuenteVideo: link } : {}) },
        model: 'screen.glb', group, loaded: false, failed: false, radio: 1 };
      things.set(key, s); media.cargarMedio(key, s);
      return s;
    }
    // A deleted thing, as the objects feature drops it before placing it again.
    const remove = (key) => { const s = things.get(key); media.retirarSalida(s); s.medio?.soltar(); things.delete(key); };
    const loaded = async (key) => { for (let i = 0; i < 300 && !things.get(key).loaded; i++) await sleep(20); return things.get(key).loaded; };
    let live;
    const results = {};
    async function measure(name, hz) {
      await sleep(900);
      let best = 0;
      for (let i = 0; i < 4; i++) { best = Math.max(best, globalThis.level(hz)); await sleep(150); }
      results[name] = +best.toFixed(5);
    }
    globalThis.run = async () => {
      // calibration: the meter must hear a plain tone, or no reading below means anything
      const cal = new AudioContext(), osc = cal.createOscillator(), gain = cal.createGain();
      await cal.resume(); osc.frequency.value = 880; gain.gain.value = 0.1; osc.connect(gain); gain.connect(cal.destination); osc.start();
      await measure('calibration', 880); osc.stop(); await cal.close(); taps.delete(cal);
      // 1. a file, placed twice
      place('file'); await loaded('file'); await measure('file.before', 660);
      remove('file'); place('file'); await loaded('file'); await measure('file.after', 660);
      things.get('file').medio.controlVideo.alternarSilencio(); await measure('file.muted', 660);
      remove('file'); place('file'); await loaded('file'); await measure('file.mutedAfter', 660);
      things.get('file').medio.controlVideo.alternarSilencio(); await measure('file.unmuted', 660);
      remove('file');
      // 2. a live share: closed on the cut, offered again while the new screen is still loading
      for (const [key, link] of [['live', undefined], ['mirror', { id: 'one', espejo: false }]]) {
        live = feed(1237); place(key, link); await loaded(key);
        media.pantallaEnVivo(key, live.stream, true); await measure(`${key}.before`, 1237);
        media.pantallaEnVivo(key, null); live.stop(); await measure(`${key}.cut`, 1237);
        remove(key); live = feed(1237); place(key, link);
        let accepted = media.pantallaEnVivo(key, live.stream, true);
        for (let i = 0; i < 20 && !accepted; i++) { await sleep(1000); accepted = media.pantallaEnVivo(key, live.stream, true); }
        results[`${key}.accepted`] = accepted;
        await measure(`${key}.after`, 1237);
        media.pantallaEnVivo(key, null); live.stop(); await measure(`${key}.fileAgain`, 660);
        remove(key);
      }
      // 3. the same stream object handed to the new screen, placed before the old one is gone
      live = feed(1237); place('same'); await loaded('same');
      media.pantallaEnVivo('same', live.stream, true); await measure('same.before', 1237);
      remove('same'); place('same'); await loaded('same');
      media.pantallaEnVivo('same', live.stream, true); await measure('same.after', 1237);
      media.pantallaEnVivo('same', null); live.stop(); remove('same');
      return results;
    };
  };
}

const browser = await chromium.launch({ executablePath: resolveChrome(), args: ['--disable-background-networking', '--disable-gpu'] });
try {
  const context = await browser.newContext();
  await context.route('**/*', (r) => (r.request().url() === 'https://synthetic.test/'
    ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>synthetic</title><body style="height:100vh"></body>' })
    : r.abort()));
  const tab = await context.newPage(), errors = [];
  tab.on('pageerror', (e) => errors.push(String(e)));
  tab.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') errors.push(m.text()); });
  await tab.goto('https://synthetic.test/');
  await tab.addScriptTag({ content: `(${page})();` });
  await tab.addScriptTag({ content: output[0].code });
  await tab.mouse.click(10, 10); // the person's first gesture
  await tab.evaluate(() => globalThis.setup());
  const r = await tab.evaluate(() => globalThis.run());
  console.log(JSON.stringify({ browser: browser.version(), levels: r, errors }, null, 1));
  const heard = (k) => assert.ok(r[k] > 0.01, `${k} is silent: ${r[k]}`);
  const silent = (k) => assert.ok(r[k] < 0.001, `${k} sounds: ${r[k]}`);
  ['calibration', 'file.before', 'file.after', 'file.unmuted', 'live.before', 'live.after', 'live.fileAgain', 'mirror.before', 'mirror.after', 'mirror.fileAgain', 'same.before', 'same.after'].forEach(heard);
  ['file.muted', 'file.mutedAfter', 'live.cut', 'mirror.cut'].forEach(silent);
  console.log('ok');
} finally { await browser.close(); }

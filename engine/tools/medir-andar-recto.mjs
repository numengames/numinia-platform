// medir-andar-recto (AND1): does walking look straight? Real key presses at the normal pace in one tab (A); a second tab (B) watches A,
// as everybody else does (network snapshots, interpolated). Every drawn frame samples the avatar (`view.avatares().lista`: where it is drawn,
// where it faces, which clip, its speed) and, for A, the prediction's correction count. Scenarios: the 8 directions held, a chord whose two
// keys go down / up 40 ms apart (the way fingers do it), a reversal (A then D, W then S, …), a zig-zag of short taps.
// Per scenario and per viewer: the body's facing against its path (100 ms windows, steady part), the biggest turn of the facing that the path
// did not ask for, how long the body takes to face a new path within 10°, the clips seen and how many times the clip changed while the key
// was held (after the start), and the corrections made.
// Env: BASE (page with ?webgl2&server=ws://…), OUT (json path), LABEL, GPU=1 (Vulkan flags: the real GPU; default SwiftShader), HOLD_MS (1800).
// Usage: BASE='http://127.0.0.1:9601/?webgl2&server=ws://127.0.0.1:9600' GPU=1 OUT=/tmp/x.json node tools/medir-andar-recto.mjs
import { createRequire } from "node:module";
import { existsSync, writeFileSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "./e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const HOLD = Number(process.env.HOLD_MS ?? 1800);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const args = process.env.GPU ? ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
const browser = await chromium.launch({ executablePath: CHROME, args });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const deg = (r) => (r * 180) / Math.PI;
const DIRS = {
  adelante: ["KeyW"], atras: ["KeyS"], izquierda: ["KeyA"], derecha: ["KeyD"],
  adelante_izquierda: ["KeyW", "KeyA"], adelante_derecha: ["KeyW", "KeyD"], atras_izquierda: ["KeyS", "KeyA"], atras_derecha: ["KeyS", "KeyD"],
};
const errors = [];
const out = { etiqueta: process.env.LABEL ?? "", gpu: null, escenarios: {} };

async function abrir(ctx) {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
  return p;
}
// one sample per animation frame of one avatar (`quien`: "yo" or the entity number) into page.__muestras
const grabar = (p, quien) => p.evaluate((q) => {
  const n = globalThis.__numinia; globalThis.__muestras = []; globalThis.__corre = true;
  const t0 = performance.now();
  const f = () => { if (!globalThis.__corre) return; const a = n.view.avatares().lista.find((x) => x.id === q); if (a) globalThis.__muestras.push({ t: performance.now() - t0, x: a.x, z: a.z, rumbo: a.rumbo, clip: a.clip, estado: a.estado, v: a.velocidad, c: n.session.stats.corrections }); requestAnimationFrame(f); };
  requestAnimationFrame(f);
  globalThis.__marca = () => performance.now() - t0;
}, quien);
const marca = (p) => p.evaluate(() => globalThis.__marca());
const muestras = (p) => p.evaluate(() => globalThis.__muestras.slice());

// the path's direction over 100 ms windows of the drawn position
function ventanas(m) {
  const w = [];
  for (let i = 0; i < m.length; i++) {
    let j = i; while (j < m.length && m[j].t - m[i].t < 100) j++;
    if (j >= m.length) break;
    const dx = m[j].x - m[i].x, dz = m[j].z - m[i].z;
    w.push({ t: m[i].t, mov: Math.hypot(dx, dz) >= 0.12, ruta: Math.atan2(dx, dz), rumbo: m[j].rumbo });
  }
  return w;
}
function medir(m, tPulsa, tSuelta, tCambio) {
  const dentro = m.filter((q) => q.t >= tPulsa && q.t <= tSuelta + 150);
  const estable = dentro.filter((q) => q.t >= tPulsa + 450 && q.t <= tSuelta - 100);
  const w = ventanas(estable).filter((x) => x.mov);
  const err = w.map((x) => Math.abs(deg(wrap(x.rumbo - x.ruta))));
  // heading wobble: a window where the facing turned more than the path did (steady part)
  let meneo = 0; for (let i = 1; i < w.length; i++) { const dr = Math.abs(deg(wrap(w[i].rumbo - w[i - 1].rumbo))), dp = Math.abs(deg(wrap(w[i].ruta - w[i - 1].ruta))); meneo = Math.max(meneo, dr - dp); }
  let cambios = 0, cambiosEstables = 0;
  for (let i = 1; i < dentro.length; i++) if (dentro[i].clip !== dentro[i - 1].clip) { cambios++; if (dentro[i].t >= tPulsa + 600 && dentro[i].t <= tSuelta) cambiosEstables++; }
  const v = estable.map((q) => q.v), vm = v.length ? v.reduce((s, q) => s + q, 0) / v.length : 0;
  const r = {
    fotogramas: dentro.length, velocidadMedia: R(vm), velocidadDesvio: R(v.length ? Math.sqrt(v.reduce((s, q) => s + (q - vm) ** 2, 0) / v.length) : 0, 3),
    errorRumboMedio: err.length ? R(err.reduce((s, q) => s + q, 0) / err.length, 1) : null, errorRumboMax: err.length ? R(Math.max(...err), 1) : null, meneoDelRumboMax: R(meneo, 1),
    clips: [...new Set(dentro.map((q) => q.clip))], cambiosDeClip: cambios, cambiosDeClipConLaTeclaSujeta: cambiosEstables,
  };
  if (tCambio !== undefined) { // time from the change of key until the body faces its new path within 10°, the new path read from the end of the hold
    const fin = m.filter((q) => q.t >= tSuelta - 500 && q.t <= tSuelta - 100);
    if (fin.length > 5) {
      const dir = Math.atan2(fin.at(-1).x - fin[0].x, fin.at(-1).z - fin[0].z);
      const q = m.find((s) => s.t >= tCambio && Math.abs(deg(wrap(s.rumbo - dir))) < 10);
      r.segundosHastaMirarLaNuevaRuta = q ? R((q.t - tCambio) / 1000, 3) : null;
      r.velocidadMinimaTrasCambiar = R(Math.min(...m.filter((s) => s.t >= tCambio && s.t <= tCambio + 400).map((s) => s.v)));
    }
  }
  return r;
}

try {
  const pa = await abrir(await browser.newContext({ viewport: { width: 640, height: 400 } }));
  const pb = await abrir(await browser.newContext({ viewport: { width: 640, height: 400 } }));
  await pa.bringToFront();
  out.gpu = await pa.evaluate(() => { const c = document.createElement("canvas").getContext("webgl2"); const e = c?.getExtension("WEBGL_debug_renderer_info"); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; });
  const idA = await pa.evaluate(() => globalThis.__numinia.session.entity);
  await pa.waitForFunction(() => { const l = globalThis.__numinia.view.avatares().lista.find((a) => a.id === "yo"); return l && l.dibujado && l.clip === "quieto"; }, null, { timeout: 60000 });
  await pb.waitForFunction((id) => { const l = globalThis.__numinia.view.avatares().lista.find((a) => a.id === id); return l && l.dibujado; }, idA, { timeout: 60000 });
  await sleep(1500);
  await grabar(pa, "yo"); await grabar(pb, idA);
  // each scenario: a list of [ms from the start, "down"|"up", key]
  const escenario = async (nombre, pasos, { cambioEn } = {}) => {
    await sleep(900);
    const c0 = await pa.evaluate(() => globalThis.__numinia.session.stats.corrections);
    const tt = Date.now(); const reloj = [];
    for (const [ms, que, k] of pasos) {
      const espera = ms - (Date.now() - tt); if (espera > 0) await sleep(espera);
      if (que === "down") await pa.keyboard.down(k); else await pa.keyboard.up(k);
      reloj.push([await marca(pa), await marca(pb)]);
    }
    await sleep(900);
    const primero = pasos.findIndex((s) => s[1] === "down"), ultimo = pasos.length - 1 - [...pasos].reverse().findIndex((s) => s[1] === "up");
    const pulsa = reloj[primero], suelta = reloj[ultimo], cambio = cambioEn !== undefined ? reloj[cambioEn] : undefined;
    const ma = await muestras(pa), mb = await muestras(pb), c1 = await pa.evaluate(() => globalThis.__numinia.session.stats.corrections);
    if (process.env.RAW) (out.crudo ??= {})[nombre] = { yo: ma.map((q) => [R(q.t, 0), R(q.x, 3), R(q.z, 3), R(q.rumbo, 3), q.clip, R(q.v, 2)]), visto: mb.map((q) => [R(q.t, 0), R(q.x, 3), R(q.z, 3), R(q.rumbo, 3), q.clip, R(q.v, 2)]), reloj };
    out.escenarios[nombre] = { yo: { ...medir(ma, pulsa[0], suelta[0], cambio?.[0]), correcciones: c1 - c0 }, visto: medir(mb, pulsa[1] + 100, suelta[1] + 100, cambio ? cambio[1] + 100 : undefined) };
  };
  for (const [nombre, teclas] of Object.entries(DIRS)) await escenario(nombre, [...teclas.map((k) => [0, "down", k]), ...teclas.map((k) => [HOLD, "up", k])]);
  // chords whose keys do not go down / up together
  await escenario("acorde_desfasado_W_D", [[0, "down", "KeyW"], [40, "down", "KeyD"], [HOLD, "up", "KeyW"], [HOLD + 40, "up", "KeyD"]]);
  await escenario("acorde_desfasado_S_A", [[0, "down", "KeyS"], [40, "down", "KeyA"], [HOLD, "up", "KeyS"], [HOLD + 40, "up", "KeyA"]]);
  await escenario("acorde_desfasado_W_A_suelta_a_la_vez", [[0, "down", "KeyW"], [60, "down", "KeyA"], [HOLD, "up", "KeyW"], [HOLD, "up", "KeyA"]]);
  // reversals with no pause (the second key goes down as the first goes up)
  for (const [nombre, a, b] of [["inversion_A_D", "KeyA", "KeyD"], ["inversion_W_S", "KeyW", "KeyS"], ["inversion_W_A", "KeyW", "KeyA"], ["inversion_D_W", "KeyD", "KeyW"]])
    await escenario(nombre, [[0, "down", a], [1100, "up", a], [1100, "down", b], [2300, "up", b]], { cambioEn: 2 });
  // a zig-zag of short taps: left, right, left, right
  const zig = []; let t = 0; for (const k of ["KeyA", "KeyD", "KeyA", "KeyD", "KeyA", "KeyD"]) { zig.push([t, "down", k]); zig.push([t + 350, "up", k]); t += 350; }
  await escenario("zigzag_toques_350ms", zig);
  out.erroresPagina = errors;
} catch (e) { out.fallo = String(e?.stack ?? e); } finally { await browser.close(); }
const txt = JSON.stringify(out, null, 1);
if (process.env.OUT) writeFileSync(process.env.OUT, txt);
console.log(process.env.OUT ? `escrito ${process.env.OUT}` : txt);
process.exit(out.fallo ? 1 : 0);

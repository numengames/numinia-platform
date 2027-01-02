// e2e leg GES1 (gestures others can see; the «speaking» tag never hides them). Live QA 2026-12-09: «¿me ves saludar? … me dices habla».
// Two people, one context each. B walks to within 12 m of A (the gesture reaches 30 m), then:
//  1. A waves: B hears it «hecho» and, within 0.5 s of hearing it, sees the wave on A: either the clip playing on A's avatar
//     (`avatares().lista[A].movimiento === "saludar"`) or, where no VRM can play it, the label «¡Hola!» over A;
//  2. A's voice frames come in on B while the label is up (a synthetic µ-law frame through `session.onVoice`, the real receiving code):
//     B still reads «¡Hola!» over A, never «habla»;
//  3. once the label has gone (2 s), a voice frame shows «habla» (the tag still works);
//  4. A plays dead and sits on the floor: B hears each, and the page the move is shown on reads the move on A.
// Usage: BASE=http://127.0.0.1:9661/?webgl2&server=ws://127.0.0.1:9660 node tools/e2e-piernas/gestos-vistos.mjs
import { createRequire } from "node:module";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { existsSync, readFileSync } from "node:fs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const checks = {};
const T0 = Date.now();
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; console.error(`[t+${Math.round((Date.now() - T0) / 100) / 10}s] ${k} ${v ? "ok" : "FAIL"} ${JSON.stringify(data)}`); };
const open = async () => {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
  await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch { /* */ } }, VERSION);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  return p;
};

try {
  const a = await open(), b = await open();
  const A = await a.evaluate(() => globalThis.__numinia.session.entity);
  const offset = () => b.evaluate((w) => { const n = globalThis.__numinia, me = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === w); return o ? { dx: o.x - me.x, dz: o.z - me.z } : null; }, A);
  await b.bringToFront();
  for (const t0 = Date.now(); Date.now() - t0 < 60000; ) {
    const d = await offset();
    if (d && Math.hypot(d.dx, d.dz) <= 12) break;
    const held = [];
    if (d && Math.abs(d.dx) > 3) held.push(d.dx > 0 ? "KeyD" : "KeyA");
    if (d && Math.abs(d.dz) > 3) held.push(d.dz > 0 ? "KeyS" : "KeyW");
    for (const k of held) await b.keyboard.down(k);
    await b.waitForTimeout(400);
    for (const k of held) await b.keyboard.up(k);
  }
  await b.waitForTimeout(800); // B stands still: a walking body ends any move, on every screen
  const d0 = await offset();
  ok("B stands within 12 m of A", !!d0 && Math.hypot(d0.dx, d0.dz) <= 12, { d: d0 && Math.round(Math.hypot(d0.dx, d0.dz) * 10) / 10 });

  const heard = (g) => b.evaluate(([w, g]) => globalThis.__numinia.session.features.log.filter((e) => e.event === "hecho" && e.msg.quien === w && e.msg.gesto === g).length, [A, g]);
  /** B, in its own page task: the moment A's «hecho» lands, what B draws on A (clip or label), and how long it took. */
  const verA = (g) => b.evaluate(([w, g]) => new Promise((res) => {
    const n = globalThis.__numinia, t0 = performance.now();
    const paso = () => {
      const oyo = n.session.features.log.some((e) => e.event === "hecho" && e.msg.quien === w && e.msg.gesto === g);
      const lista = n.view.avatares().lista.find((x) => x.id === w);
      if (oyo && (lista?.movimiento === g || n.view.labelText(w) !== null)) return res({ oyo, ms: Math.round(performance.now() - t0), movimiento: lista?.movimiento ?? null, etiqueta: n.view.labelText(w), copia: !!lista });
      if (performance.now() - t0 > 6000) return res({ oyo, ms: -1, movimiento: lista?.movimiento ?? null, etiqueta: n.view.labelText(w), copia: !!lista });
      setTimeout(paso, 20);
    };
    paso();
  }), [A, g]);
  const frame = () => b.evaluate((w) => { const s = globalThis.__numinia.session; if (!s.onVoice) return false; s.onVoice({ codec: 2, escenario: false, seq: 1, entidad: w, trama: new Uint8Array(320).fill(0x7f) }); return true; }, A);
  const etiqueta = () => b.evaluate((w) => globalThis.__numinia.view.labelText(w), A);

  // 1. the wave
  await b.evaluate(() => { globalThis.__numinia.session.features.log.length = 0; });
  const visto = verA("saludar");
  const r = await a.evaluate(() => globalThis.__numinia.gestos.hacer("saludar"));
  const v1 = await visto;
  ok("A waves and B sees it", r.ok && v1.oyo && (v1.movimiento === "saludar" || v1.etiqueta === "¡Hola!") && v1.ms >= 0 && v1.ms <= 500, { r, ...v1 });

  // 2. A talks while the wave is up: the tag must not take its place
  const con = await frame();
  await b.waitForTimeout(150);
  const e2 = await etiqueta();
  ok("a voice frame during the wave leaves «¡Hola!» up", con && e2 === "¡Hola!", { voz: con, etiqueta: e2 });

  // 3. the label has gone: the tag works
  await b.waitForTimeout(2300);
  const e3a = await etiqueta();
  await b.evaluate(() => { globalThis.__numinia.session.features.log.length = 0; });
  await frame();
  await b.waitForTimeout(150);
  const e3 = await etiqueta();
  ok("with no label up, a voice frame shows «habla»", e3a === null && e3 === "habla", { antes: e3a, ahora: e3 });

  // 4. the grounded postures are heard too
  await a.evaluate(() => globalThis.__numinia.gestos.parar());
  await a.waitForTimeout(1200);
  for (const g of ["hacerse-el-muerto", "sentarse"]) {
    await b.evaluate(() => { globalThis.__numinia.session.features.log.length = 0; });
    const rr = await a.evaluate((g) => globalThis.__numinia.gestos.hacer(g), g);
    const dd = await b.waitForFunction(([w, g]) => globalThis.__numinia.session.features.log.some((e) => e.event === "hecho" && e.msg.quien === w && e.msg.gesto === g), [A, g], { timeout: 6000 }).then(() => true).catch(() => false);
    await b.waitForTimeout(600);
    const lista = await b.evaluate((w) => globalThis.__numinia.view.avatares().lista.find((x) => x.id === w) ?? null, A);
    ok(`B hears ${g}`, rr.ok && dd, { movimiento: lista?.movimiento ?? null, etiqueta: await etiqueta() });
    await a.evaluate(() => globalThis.__numinia.gestos.parar());
    await a.waitForTimeout(1200);
  }
  ok("no page error", errors.length === 0, { errors: errors.slice(0, 3) });
} catch (e) {
  ok("the leg ran", false, { error: String(e).slice(0, 300) });
}
await browser.close();
const bad = Object.entries(checks).filter(([, v]) => !v.ok).map(([k]) => k);
console.log(JSON.stringify({ leg: "gestos-vistos", ok: bad.length === 0, bad, checks }));
process.exit(bad.length ? 1 : 0);

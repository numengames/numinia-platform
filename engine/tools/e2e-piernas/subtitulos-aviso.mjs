// e2e leg V13 slice 2 (subtitulos-aviso): two people (two browser contexts = two guests). A has a FAKE microphone (Chromium's own beep
// generator); B turns on «Subtítulos de voz» in the settings. The server (which decides who hears whom) counts B as a reader of A's
// voice and tells A, and only A, that someone reads their words:
//   1) before anybody has captions on, A opens the microphone and speaks: A gets no notice and no «CC» badge;
//   2) B turns captions on: A is told («Alguien cerca lee subtítulos de tu voz»: the page's polite region `#avisos`) and the «CC» badge
//      beside A's microphone shows (with its reader text); B is told nothing;
//   3) B sees the caption box of A: A's name and «[habla · sin subtítulos]» in `#subtitulos`, and `#subtitulos-lector` reads it;
//   4) B turns captions off: nothing new reaches A's column and, after the forgetting time (10 s), the badge goes away.
// Prints JSON; exit 0 only when everything is right. Receives BASE (tools/e2e-piernas/README.md).
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const errors = [];
const open = async (ctx) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 30000 });
  return p;
};
const ctxA = await browser.newContext({ viewport: { width: 480, height: 300 }, permissions: ["microphone"] });
const ctxB = await browser.newContext({ viewport: { width: 480, height: 300 } });
const out = { errors };
const checks = {};
try {
  const a = await open(ctxA), b = await open(ctxB);
  const A = await a.evaluate(() => ({ entity: globalThis.__numinia.session.entity, who: globalThis.__numinia.session.who }));
  Object.assign(out, { a: A });

  // B walks until it stands within 14 m of A (voice reaches 30 m, but near keeps A in B's area of interest)
  const offset = () => b.evaluate((w) => { const n = globalThis.__numinia, me = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === w); return o ? { dx: o.x - me.x, dz: o.z - me.z } : null; }, A.entity);
  await b.waitForFunction((id) => globalThis.__numinia.session.remotePositions().some((r) => r.id === id), A.entity, { timeout: 10000 }).catch(() => {});
  await b.bringToFront();
  for (const t0 = Date.now(); Date.now() - t0 < 45000; ) {
    const d = await offset();
    if (d && Math.hypot(d.dx, d.dz) <= 14) break;
    const held = [];
    if (d && Math.abs(d.dx) > 2) held.push(d.dx > 0 ? "KeyD" : "KeyA");
    if (d && Math.abs(d.dz) > 2) held.push(d.dz > 0 ? "KeyS" : "KeyW");
    for (const k of held) await b.keyboard.down(k);
    await b.waitForTimeout(d ? Math.min(1500, Math.max(250, (Math.hypot(d.dx, d.dz) - 10) * 220)) : 400);
    for (const k of held) await b.keyboard.up(k);
  }
  const d0 = await offset();
  out.distanciaAB = d0 ? Math.round(Math.hypot(d0.dx, d0.dz) * 10) / 10 : null;
  checks.cerca = out.distanciaAB !== null && out.distanciaAB <= 18;

  // 1) nobody has captions on: A speaks, nothing happens
  await a.bringToFront();
  await a.click("#microfono");
  checks.microAbierto = await a.waitForFunction(() => document.getElementById("microfono")?.getAttribute("aria-pressed") === "true", null, { timeout: 10000 }).then(() => true, () => false);
  await sleep(3500);
  checks.sinAvisoAntes = await a.evaluate(() => !/subtítulos de tu voz|captions of your voice/.test(document.getElementById("avisos")?.textContent ?? "") && !document.getElementById("subtitulos-cc"));

  // 2) B turns captions on → A is told
  await b.bringToFront();
  await b.evaluate(() => globalThis.__numinia.ajustes.set("accesibilidad.subtitulosVoz", true));
  await a.bringToFront();
  checks.avisoEnA = await a.waitForFunction(() => /subtítulos de tu voz|captions of your voice/.test(document.getElementById("avisos")?.textContent ?? ""), null, { timeout: 15000 }).then(() => true, () => false);
  checks.insigniaCC = await a.waitForFunction(() => { const e = document.getElementById("subtitulos-cc"); return !!e && !e.hidden && e.parentElement?.id === "microfono" && /CC/.test(e.textContent ?? ""); }, null, { timeout: 8000 }).then(() => true, () => false);
  out.avisosA = await a.evaluate(() => [...document.querySelectorAll("#avisos p")].map((p) => p.textContent));
  checks.bSinAviso = await b.evaluate(() => !/subtítulos de tu voz|captions of your voice/.test(document.getElementById("avisos")?.textContent ?? ""));

  // 3) B sees A's caption box (name + «[habla · sin subtítulos]») and its screen reader region carries it
  await b.bringToFront();
  checks.cajaEnB = await b.waitForFunction((n) => [...document.querySelectorAll("#subtitulos .sub")].some((c) => (c.querySelector(".sub-quien")?.textContent ?? "") === n.slice(0, 24) && /habla/.test(c.querySelector(".sub-texto")?.textContent ?? "")), A.who.nombre, { timeout: 15000 }).then(() => true, () => false);
  out.cajasB = await b.evaluate(() => [...document.querySelectorAll("#subtitulos .sub")].map((c) => c.textContent));
  out.lectorB = await b.evaluate(() => document.getElementById("subtitulos-lector")?.textContent ?? "");
  checks.lectorEnB = out.lectorB.includes(A.who.nombre.slice(0, 24));
  checks.columnaOculta = await b.evaluate(() => document.getElementById("subtitulos")?.getAttribute("aria-hidden") === "true");

  // 4) B turns captions off: the badge goes away once nobody has read A for the forgetting time
  await b.evaluate(() => globalThis.__numinia.ajustes.set("accesibilidad.subtitulosVoz", false));
  await a.bringToFront();
  checks.insigniaSeVa = await a.waitForFunction(() => { const e = document.getElementById("subtitulos-cc"); return !e || e.hidden; }, null, { timeout: 25000 }).then(() => true, () => false);
} catch (e) {
  errors.push(`leg: ${e?.stack ?? e}`);
} finally {
  await browser.close();
}
out.checks = checks;
out.ok = Object.values(checks).length > 0 && Object.values(checks).every(Boolean) && errors.length === 0;
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);

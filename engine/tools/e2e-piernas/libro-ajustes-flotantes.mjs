// e2e leg «libro-ajustes-flotantes»: on a computer the adventure book (J) and Settings (O) float over the world and move by their head,
// like every other panel; the spot is kept as fractions (numinia.panel.<id>) and comes back; a double click on the head puts it back;
// Escape closes both; the world's layer (capa-mundo.ts, injected here as a server would) places a window nobody moved, the player's
// own spot wins over it, and a double click brings the world's back. On a phone Settings stays a modal sheet.
// Gets BASE (?webgl2&server=…) like the other legs; SHOTS=<dir> saves photos.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const abrir = async (ctx) => {
  const p = await ctx.newPage();
  await p.addInitScript(() => performance.setResourceTimingBufferSize(5000)); // so the page's own module addresses stay listed
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await p.waitForSelector("#ajustes-abrir", { state: "attached", timeout: 20000 });
  await sleep(1500);
  return p;
};
const caja = (p, id) => p.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }, id);
const cerca = (a, b, m) => Math.abs(a.x - b.x) <= 3 && Math.abs(a.y - b.y) <= 3 ? true : (mal(`${m}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`), false);
const cabeza = (p, id) => p.evaluate((i) => { const b = document.querySelector(`#${i} h2`).getBoundingClientRect(); return { x: b.left + 10, y: b.top + b.height / 2 }; }, id);
const arrastrar = async (p, id, dx, dy) => {
  const h = await cabeza(p, id);
  await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + dx / 2, h.y + dy / 2, { steps: 5 }); await p.mouse.move(h.x + dx, h.y + dy, { steps: 5 }); await p.mouse.up();
  await sleep(100);
};
const guardado = (p, id) => p.evaluate((i) => JSON.parse(localStorage.getItem(`numinia.panel.${i}`) ?? "null"), id);
const mundo = (p, paneles) => p.evaluate(async (pn) => {
  // the very module the page loaded (vite may serve it with a ?t= stamp after an edit; a second copy would be another, empty layer)
  const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => /\/capa-mundo\.ts(\?|$)/.test(n)) ?? "/capa-mundo.ts";
  const m = await import(url);
  if (!globalThis.__capaFalsa) {
    const oyentes = []; globalThis.__capaFalsa = { capa: {}, oyentes };
    m.conectarCapaMundo({ actual: () => globalThis.__capaFalsa.capa, puede: () => true, guardar: () => ({ ok: true }), alCambiar: (fn) => { oyentes.push(fn); return () => {}; } });
  }
  globalThis.__capaFalsa.capa = { paneles: pn }; for (const fn of globalThis.__capaFalsa.oyentes) fn();
}, paneles);
const abrirLibro = async (p) => { await p.evaluate(() => globalThis.__numinia.libro.abrir("aventuras")); await p.waitForFunction(() => !document.getElementById("libro").hidden, null, { timeout: 8000 }); await sleep(300); };
const abrirAjustes = async (p) => { await p.evaluate(() => document.getElementById("ajustes-abrir").click()); await p.waitForFunction(() => document.getElementById("ajustes")?.open, null, { timeout: 8000 }); await sleep(300); };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let p = await abrir(ctx);
  // ---- the book ----
  await abrirLibro(p);
  const l0 = await caja(p, "libro");
  r.libro = { centro: l0 };
  await arrastrar(p, "libro", -100, 40);
  const l1 = await caja(p, "libro");
  cerca(l1, { x: l0.x - 100, y: l0.y + 40 }, "the book did not move by (-100, +40)");
  const g = await guardado(p, "libro");
  r.libro.guardado = g;
  if (!g || typeof g.fx !== "number" || typeof g.fy !== "number" || "x" in g) mal(`the book's spot is not kept as fractions: ${JSON.stringify(g)}`);
  await p.keyboard.press("Escape"); await sleep(200);
  if (!(await p.evaluate(() => document.getElementById("libro").hidden))) mal("Escape did not close the book");
  await abrirLibro(p);
  cerca(await caja(p, "libro"), l1, "the book did not come back where it was left");
  await p.mouse.dblclick(...Object.values(await cabeza(p, "libro")));
  await sleep(100);
  cerca(await caja(p, "libro"), l0, "a double click on the book's head did not centre it again");
  if (await guardado(p, "libro")) mal("a double click left the player's spot kept");
  if (process.env.SHOTS) { await arrastrar(p, "libro", -100, 40); await p.screenshot({ path: `${process.env.SHOTS}/libro-flotante.png` }); await p.mouse.dblclick(...Object.values(await cabeza(p, "libro"))); }
  await p.evaluate(() => globalThis.__numinia.libro.cerrar());
  // ---- Settings ----
  await abrirAjustes(p);
  const a = await p.evaluate(() => { const d = document.getElementById("ajustes"); return { modal: d.matches(":modal"), pos: getComputedStyle(d).position }; });
  r.ajustes = a;
  if (a.modal) mal("Settings is modal on a computer: the world beneath cannot be clicked");
  if (!(await p.evaluate(() => { const e = document.elementFromPoint(innerWidth - 20, innerHeight / 2); return !!e && e.tagName === "CANVAS" && !document.querySelector("dialog:modal"); }))) mal("a click outside Settings does not reach the world");
  const a0 = await caja(p, "ajustes");
  await arrastrar(p, "ajustes", -200, 60);
  const a1 = await caja(p, "ajustes");
  cerca(a1, { x: a0.x - 200, y: a0.y + 60 }, "Settings did not move by (-200, +60)");
  await p.keyboard.press("Escape"); await sleep(200);
  if (await p.evaluate(() => document.getElementById("ajustes").open)) mal("Escape did not close Settings");
  await p.reload(); await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await p.waitForSelector("#ajustes-abrir", { state: "attached", timeout: 20000 }); await sleep(1500);
  await abrirAjustes(p);
  cerca(await caja(p, "ajustes"), a1, "Settings did not come back where it was left after a reload");
  r.ajustes.guardado = await guardado(p, "ajustes");
  await p.mouse.dblclick(...Object.values(await cabeza(p, "ajustes")));
  await sleep(100);
  cerca(await caja(p, "ajustes"), a0, "a double click on Settings' head did not centre it again");
  await p.click("#ajustes .mc-cab .cerrar"); await sleep(200);
  if (await p.evaluate(() => document.getElementById("ajustes").open)) mal("the X did not close Settings");
  // ---- the world's layer (injected as a server would say it) ----
  await mundo(p, { ajustes: { fx: 0, fy: 0 } });
  await abrirAjustes(p);
  cerca(await caja(p, "ajustes"), { x: 0, y: 0 }, "the world's spot did not place Settings");
  await mundo(p, { ajustes: { fx: 1, fy: 0 } }); await sleep(100); // the world changes while it is open
  const w = await caja(p, "ajustes");
  cerca(w, { x: 1280 - w.w, y: 0 }, "an open Settings did not follow a change of the world's layer");
  await arrastrar(p, "ajustes", -300, 100);
  const j = await caja(p, "ajustes");
  await mundo(p, { ajustes: { fx: 0, fy: 1 } }); await sleep(100);
  cerca(await caja(p, "ajustes"), j, "the world's change moved a window the player had placed");
  await p.mouse.dblclick(...Object.values(await cabeza(p, "ajustes"))); await sleep(100);
  const w2 = await caja(p, "ajustes");
  cerca(w2, { x: 0, y: 720 - w2.h }, "a double click did not bring the world's spot back");
  await mundo(p, {}); await sleep(100);
  cerca(await caja(p, "ajustes"), a0, "with no world's spot Settings did not go back to the middle");
  await ctx.close();
  // ---- phone: Settings stays a modal sheet; the book stays as it was ----
  const ctm = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const m = await abrir(ctm);
  r.movil = await m.evaluate(async () => { document.getElementById("ajustes-abrir")?.click(); await new Promise((ok) => setTimeout(ok, 500)); const d = document.getElementById("ajustes"); return { abierto: d.open, modal: d.matches(":modal") }; });
  if (!r.movil.abierto || !r.movil.modal) mal(`on a phone Settings should stay a modal sheet: ${JSON.stringify(r.movil)}`);
  await ctm.close();
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

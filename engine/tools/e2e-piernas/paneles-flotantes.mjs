// e2e leg «paneles-flotantes»: on a computer a panel (Phrases) floats over the world instead of locking it: the world
// beneath still takes clicks, the close control is the house one (an X alone, the word «Close» for screen readers only),
// the panel moves by its title bar and comes back where you left it, a double click on the bar centres it again, and Escape closes it.
// On a phone the same panel stays a full sheet (modal). Gets BASE (?webgl2&server=…) from tools/auto.sh e2e.
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync } from "node:fs";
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
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await sleep(1500);
  return p;
};
const caja = (p) => p.evaluate(() => { const b = document.getElementById("frases").getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; });
try {
  // ---- computer ----
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await abrir(ctx);
  await p.click("#frases-abrir");
  await p.waitForFunction(() => document.getElementById("frases")?.open, null, { timeout: 5000 });
  const v = await p.evaluate(() => {
    const d = document.getElementById("frases"), x = d.querySelector("header .cerrar");
    const palabra = x.querySelector(".cierre-texto"), tecla = x.querySelector(".cierre-tecla"), pw = palabra ? palabra.getBoundingClientRect() : null;
    return { modal: d.matches(":modal"), texto: x.textContent.trim(), nombre: x.getAttribute("aria-label"), atajos: x.getAttribute("aria-keyshortcuts"), svg: !!x.querySelector("svg"), ancho: Math.round(x.getBoundingClientRect().width),
      palabra: palabra?.textContent ?? null, palabraVisible: !!pw && pw.width > 2 && pw.height > 2, tecla: tecla?.textContent ?? null };
  });
  r.escritorio = v;
  if (v.modal) mal("the panel is modal on a computer: the world beneath cannot be clicked");
  // the house close control (cerrar.ts): an X alone (no key cap; the control carries the Escape key) and the word «Close» as its accessible name only
  if (!v.svg) mal("the close control shows no X");
  if (v.tecla !== null) mal(`the close control still shows a key cap («${v.tecla}»)`);
  if (!/\bEscape\b/.test(v.atajos ?? "")) mal(`the close control does not declare the Escape key (aria-keyshortcuts «${v.atajos}»)`);
  if (v.palabraVisible) mal("the word «Close» must not be painted: the X carries it as its accessible name only");
  if (v.texto !== "") mal(`the close control shows text: «${v.texto}»`);
  if (!v.nombre) mal("the close control has no accessible name");
  const antes = await caja(p);
  // the world beneath takes the click: a point beside the panel is the world's canvas, and nothing is modal (inert)
  r.mundoClicable = await p.evaluate(() => { const e = document.elementFromPoint(innerWidth - 200, innerHeight / 2 + 120); return !!e && e.tagName === "CANVAS" && !e.closest("[inert]") && !document.querySelector("dialog:modal"); });
  if (!r.mundoClicable) mal("a click outside the panel does not reach the world");
  // drag by the title bar, 300 px left and 60 px down (a spot is kept as fractions of the room left around the panel, so it settles inside the screen: this panel has 186 px of room, 93 below its centre)
  const h = await p.evaluate(() => { const b = document.querySelector("#frases header h2").getBoundingClientRect(); return { x: b.left + 10, y: b.top + b.height / 2 }; });
  await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x - 150, h.y + 30, { steps: 5 }); await p.mouse.move(h.x - 300, h.y + 60, { steps: 5 }); await p.mouse.up();
  const movida = await caja(p);
  r.arrastre = { antes, movida };
  if (Math.abs(movida.x - (antes.x - 300)) > 3 || Math.abs(movida.y - (antes.y + 60)) > 3) mal(`the drag did not move the panel by (-300, +60): ${JSON.stringify(r.arrastre)}`);
  await p.keyboard.press("Escape");
  await sleep(200);
  if (await p.evaluate(() => document.getElementById("frases").open)) mal("Escape did not close the floating panel");
  await p.click("#frases-abrir");
  await p.waitForFunction(() => document.getElementById("frases")?.open, null, { timeout: 5000 });
  const vuelta = await caja(p);
  r.vuelta = vuelta;
  if (Math.abs(vuelta.x - movida.x) > 2 || Math.abs(vuelta.y - movida.y) > 2) mal("the panel did not come back where it was left");
  await p.mouse.dblclick(vuelta.x + 20, vuelta.y + 16);
  await sleep(100);
  const centro = await caja(p);
  r.centro = centro;
  if (Math.abs(centro.x - antes.x) > 2 || Math.abs(centro.y - antes.y) > 2) mal("a double click on the title bar did not centre it again");
  // the X closes it
  await p.click("#frases header .cerrar");
  await sleep(200);
  if (await p.evaluate(() => document.getElementById("frases").open)) mal("the X did not close the panel");
  if (process.env.SHOTS) { await p.click("#frases-abrir"); await sleep(300); await p.screenshot({ path: `${process.env.SHOTS}/paneles-escritorio.png` }); }
  await ctx.close();
  // ---- phone: still a full sheet ----
  const ctm = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const m = await abrir(ctm);
  r.movil = await m.evaluate(async () => {
    const d = document.getElementById("frases");
    document.getElementById("frases-abrir")?.click();
    await new Promise((ok) => setTimeout(ok, 300));
    const x = d.querySelector("header .cerrar").getBoundingClientRect();
    return { abierto: d.open, modal: d.matches(":modal"), x: Math.round(x.width), y: Math.round(x.height) };
  });
  if (r.movil.abierto && !r.movil.modal) mal("on a phone the panel should stay a full sheet (modal)");
  if (r.movil.abierto && (r.movil.x < 44 || r.movil.y < 44)) mal("the X on a phone is under 44 px");
  if (process.env.SHOTS) await m.screenshot({ path: `${process.env.SHOTS}/paneles-movil.png` });
  await ctm.close();
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

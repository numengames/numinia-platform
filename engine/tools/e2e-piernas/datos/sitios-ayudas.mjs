// Shared helpers of the legs about screen spots (fijar-mundo.mjs, sitios-pantallas.mjs): the headless browser, the pages with
// «Edit interface» ready, boxes and the «where does this spot come from» label. It lives in datos/ because the e2e loop only
// runs the *.mjs files of tools/e2e-piernas/ itself. Nothing here decides pass or fail: the leg passes its own `mal`.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../../e2e-chrome.mjs";

export const entorno = () => {
  const PW = process.env.PW_CORE ?? new URL("../../../node_modules/playwright-core", import.meta.url).pathname;
  const CHROME = resolveChrome();
  const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
  const ADMIN = process.env.ADMIN ?? "codigo-de-administracion-largo";
  const SHOTS = process.env.SHOTS;
  if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
  const { chromium } = createRequire(import.meta.url)(PW);
  return { chromium, CHROME, BASE, ADMIN, SHOTS };
};

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// `mal(message)` is the leg's own failure recorder; `BASE` the page address
export const ayudas = ({ browser, mal, BASE, viewport = { width: 1280, height: 720 } }) => {
  const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.edicion, null, { timeout: 40000 });
  const abrir = async (ctx, nombre) => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => mal(`${nombre}: page error: ${String(e).split("\n")[0]}`));
    await p.goto(BASE);
    await listo(p);
    await p.waitForSelector("#ajustes-abrir", { state: "attached", timeout: 20000 });
    await sleep(1200);
    return p;
  };
  const nuevoCtx = () => browser.newContext({ viewport });
  const caja = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }, id);
  const cerca = (a, b, t, m) => { if (!a || !b || Math.abs(a.x - b.x) > t || Math.abs(a.y - b.y) > t) mal(`${m}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
  const origen = (p, id) => p.evaluate((i) => document.querySelector(`#editar-ventanas li[data-ventana="${i}"] .v-origen`)?.dataset.origen ?? null, id);
  const hay = (p, sel) => p.evaluate((s) => !!document.querySelector(s), sel);
  const abrirEditor = async (p) => { await p.evaluate(() => { globalThis.__numinia.edicion.cerrar(); globalThis.__numinia.edicion.abrir(); }); await sleep(250); };
  const cerrarEditor = (p) => p.evaluate(() => globalThis.__numinia.edicion.cerrar());
  const estilo = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { translate: c.translate, display: c.display }; }, sel);
  // the notice box keeps three lines and a fight can fill it: record everything that is ever said in it
  const vigilar = (p) => p.evaluate(() => { globalThis.__dicho = []; new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) globalThis.__dicho.push(n.textContent ?? ""); }).observe(document.getElementById("avisos"), { childList: true }); });
  const avisos = (p) => p.evaluate(() => (globalThis.__dicho ?? []).join(" | "));
  const aviso = (p) => p.evaluate(() => document.getElementById("editar-aviso")?.textContent ?? "");
  const pulsar = async (p, sel) => { await p.focus(sel); await p.keyboard.press("Enter"); await sleep(150); };
  return { listo, abrir, nuevoCtx, caja, cerca, origen, hay, abrirEditor, cerrarEditor, estilo, vigilar, avisos, aviso, pulsar };
};

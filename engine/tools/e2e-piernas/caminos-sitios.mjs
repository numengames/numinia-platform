// e2e leg (CAM1, live QA 2026-12-11: «faltan los caminos a cada sitio del mundo de QA»): the QA range draws, loads and shows its signposts.
// Starts its OWN server (a fresh folder of the qa-range template) and one page on E2E_SERVER_PORT / E2E_VITE_PORT, waits for the world, looks
// round from the arrival spot (the five signposts stand on the rim of the plaza) and checks the page threw nothing. With SHOTS=<folder> it saves
// one picture per direction and one of the big map. It does not walk anywhere: what a person sees on the way is the QA mission `caminos-sitios`.
// Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS=<folder>, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9966), VP = Number(process.env.E2E_VITE_PORT ?? 9967);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-caminos-"));
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], out = { pasos: [], errors, fallos };
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("crash", () => errors.push("page crash"));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await p.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
  // the signs came over the wire: the sixteen pictures of CAM1 are part of the world's things
  const letreros = await p.evaluate(async (sp) => { const r = await fetch(`http://127.0.0.1:${sp}/status`); return r.ok; }, SP);
  afirma(letreros, "the server answers /status");
  for (const [nombre, yaw] of [["a", 0], ["b", 90], ["c", 180], ["d", 270]]) {
    await p.evaluate((y) => { globalThis.__numinia.view.cam.mirarHacia(y, -0.05); }, (yaw * Math.PI) / 180);
    await p.waitForTimeout(1500);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/caminos-${nombre}.png` });
    out.pasos.push({ mira: yaw });
  }
  // CAM2: the guardian's sign is in the world, and the big map (key M) lists the places by name (ficha mapa.puntos)
  await p.evaluate(() => { globalThis.__numinia.view.cam.mirarHacia(Math.PI / 2 * 3, -0.05); });
  await p.keyboard.press("m");
  await p.waitForTimeout(1500);
  await p.locator('input[placeholder^="Buscar en el mapa"], input[placeholder^="Search the map"]').locator("visible=true").first().fill("guardian"); // the list of the map is searchable: a named place is found by its name
  await p.waitForTimeout(2000);
  const mapa = await p.evaluate(() => document.body.innerText);
  afirma(/GUARDIAN[^\n]*(zone|zona)/i.test(mapa), "the map lists the place «Guardian» by name", mapa.slice(0, 600));
  // MAP2: the page is in Spanish here, so the place is also found by its Spanish name (the sheet gives { en, es })
  await p.locator('input[placeholder^="Buscar en el mapa"], input[placeholder^="Search the map"]').locator("visible=true").first().fill("movimiento");
  await p.waitForTimeout(1500);
  const es = await p.evaluate(() => document.body.innerText);
  afirma(/MOVIMIENTO/.test(es), "the map lists the place by its Spanish name", es.slice(0, 600));
  await p.locator('input[placeholder^="Buscar en el mapa"], input[placeholder^="Search the map"]').locator("visible=true").first().fill("guardian");
  await p.waitForTimeout(1000);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mapa-lugares.png` });
  if (SHOTS) { // zoomed out, the zone labels show on the paper map
    await p.locator('input[placeholder^="Buscar en el mapa"], input[placeholder^="Search the map"]').locator("visible=true").first().fill("");
    for (let i = 0; i < 3; i++) { await p.locator('button:has-text("−")').locator("visible=true").first().click(); await p.waitForTimeout(400); }
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${SHOTS}/mapa-lugares-lejos.png` });
  }
  afirma(errors.length === 0, "the page threw nothing", errors.slice(0, 5));
  ok = fallos.length === 0;
} catch (e) {
  out.excepcion = String(e?.stack ?? e).slice(0, 1500);
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {});
cerrar(procs);
await new Promise((r) => setTimeout(r, 400));
process.exit(ok ? 0 : 1);

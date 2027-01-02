// e2e-ritmo (FPS1): the frame pacing probe runs in a real page, its verdict reaches the live meter and the pulse.
// Env: BASE (page url with ?server=…), CHROME. Argument: png path for one screenshot. Smoke values only in headless: the number a browser delivers there says
// nothing about a person's screen; what is checked is that the probe ran, the rule gave an answer, and the text is where it should be.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "./e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?server=ws://127.0.0.1:8790";
const BASE = (BASE0.includes("webgl2") ? BASE0 : BASE0.replace("?", "?webgl2&")) + "&medidor&pulso=1000";
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  await a.waitForFunction(() => !document.getElementById("carga") || getComputedStyle(document.getElementById("carga")).display === "none" || document.getElementById("carga").classList.contains("oculta"), null, { timeout: 60000 }).catch(() => {});
  // the module loads after the first frame; the first probe starts ~3 s later and lasts 120 frames
  await a.waitForFunction(() => globalThis.__numinia?.ritmo?.ultima()?.medida, null, { timeout: 120000 });
  const r = await a.evaluate(async () => {
    const n = globalThis.__numinia, u = n.ritmo.ultima(), v = n.ritmo.veredicto();
    return { medida: u.medida, entorno: u.entorno, veredicto: v };
  });
  console.log("probe", JSON.stringify(r.medida), "·", r.veredicto.causa, "regla", r.veredicto.regla);
  console.log("texto:", r.veredicto.texto);
  console.log("entorno:", JSON.stringify(r.entorno));
  if (!r.medida || r.medida.n < 100) throw new Error(`the probe measured too few intervals (${r.medida?.n})`);
  if (!(r.medida.fps > 0 && r.medida.p50 > 0)) throw new Error("the probe gave no rate");
  if (!r.veredicto.texto.includes("el navegador entrega")) throw new Error("the verdict has no sentence");
  // a second probe on demand
  const m2 = await a.evaluate(async () => (await globalThis.__numinia.ritmo.medir())?.medida?.n ?? 0);
  if (m2 < 100) throw new Error("the on-demand probe failed");
  // the live meter shows the sentence after the next pulse
  await a.waitForFunction(() => document.getElementById("medidor")?.textContent?.includes("el navegador entrega"), null, { timeout: 20000 });
  const meter = await a.evaluate(() => document.getElementById("medidor").textContent);
  console.log("meter:", meter.split("\n").slice(0, 3).join(" | "));
  if (process.argv[2]) await a.screenshot({ path: process.argv[2] });
  if (errors.length) throw new Error(`page errors: ${errors.slice(0, 2).join(" / ")}`);
  ok = true;
} catch (e) {
  console.error("FAIL", e?.message ?? e);
} finally {
  await browser.close();
}
process.exit(ok ? 0 : 1);

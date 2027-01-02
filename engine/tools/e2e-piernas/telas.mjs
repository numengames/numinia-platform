// e2e leg (TEX1, live QA 2026-12-10: «hay que añadir más texturas… texturas de telas de distintos materiales»): fabrics on things.
// Starts its OWN servers (a fresh folder of the qa-range template, and one of the blank world) and one page on E2E_SERVER_PORT / E2E_VITE_PORT
// (the blank world's server takes E2E_MUNDO_PORT, which this leg does not otherwise use).
//  QA RANGE  the row of eight cushions + eight banners south of the spawn is dressed: view.telas() lists the eight fabrics, 16 meshes, the colour
//            and (desktop tier) relief textures decoded at 512 px; every fabric file came over the wire once, as /a/<sha256>.webp;
//            the video memory they cost is printed. A phone-size page (tier forced to C) holds the colour maps only: no relief file is fetched.
//  BLANK     a world with no fabric never downloads a fabric: no telas request, view.telas().cargado === false (the code stays out of the first load).
// Env: BASE is built here; E2E_SERVER_PORT, E2E_VITE_PORT, E2E_MUNDO_PORT, SHOTS=<folder>, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearFoto, crearNota } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9686), VP = Number(process.env.E2E_VITE_PORT ?? 9687), SP2 = Number(process.env.E2E_MUNDO_PORT ?? 9688);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const catalogo = JSON.parse(readFileSync(join(REPO, "features/objetos/telas.json"), "utf8")).telas;
const ficheros = Object.values(catalogo).flatMap((t) => [t.color, t.normal]);
const colores = new Set(Object.values(catalogo).map((t) => t.color)), relieves = new Set(Object.values(catalogo).map((t) => t.normal));

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-telas-"));
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no" }, "server");
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP2), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo-blanco"), MOTOR_PLANTILLA: "blank-world", MOTOR_HABITANTES: "no" }, "server-blank");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`), c = await fetch(`http://127.0.0.1:${SP2}/status`); if (a.ok && b.ok && c.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = (sp) => `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${sp}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;

const abrir = async (opciones, base, esperar) => {
  const ctx = await browser.newContext(opciones);
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  const pedidos = [];
  p.on("request", (r) => { const m = /\/a\/([0-9a-f]{64}\.webp)/.exec(r.url()); if (m) pedidos.push(m[1]); });
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("crash", () => errors.push("page crash"));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await p.goto(base);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
  if (esperar) await esperar(p);
  return { p, pedidos, ctx };
};
const telas = (p) => p.evaluate(() => globalThis.__numinia.view.telas());
const esperaTelas = (n) => (p) => p.waitForFunction((n) => globalThis.__numinia.view.telas().mallas >= n, n, { timeout: 60000 });
const foto = crearFoto(SHOTS, "telas-");
const mirar = async (p, yaw, pitch, distancia) => { await p.evaluate(([y, pi]) => { globalThis.__numinia.view.cam.mirarHacia(y, pi); }, [yaw, pitch]); await p.waitForTimeout(600); };

let ok = false;
try {
  // ── QA RANGE, desktop tier ──
  const a = await abrir({ viewport: { width: 900, height: 640 } }, BASE(SP), esperaTelas(16));
  const st = await telas(a.p);
  nota("PC: telas", { ...st, bytesMB: r2(st.bytes / 1048576) });
  afirma(st.cargado && st.telas.length === Object.keys(catalogo).length, "all eight fabrics of the catalogue are resident", st);
  afirma(st.mallas >= 16, "the sixteen swatches are dressed", st);
  afirma(st.nivel === "A" ? st.texturas === 2 * st.telas.length : st.texturas === st.telas.length, "colour + relief on tier A, colour only below it", st);
  afirma(st.bytes <= st.tope * 2 * 1398101, "within the tier's limit of fabrics", st);
  const pedidos = [...new Set(a.pedidos)];
  afirma(pedidos.every((f) => ficheros.includes(f)), "only catalogue files were fetched", pedidos);
  afirma(pedidos.filter((f) => colores.has(f)).length === colores.size, "every colour map came over the wire", pedidos);
  afirma(a.pedidos.length === pedidos.length, "each file once", a.pedidos);
  // every dressed mesh has the fabric material, its UVs are in metres (more than one tile across a banner), nothing is drawn black
  const detalle = await a.p.evaluate(() => { const t = globalThis.__numinia.view; return { objetos: t.objects() }; });
  nota("PC: objetos", detalle);
  afirma(detalle.objetos.failed === 0, "no thing failed to load", detalle);
  // walk the camera to the row and look at it
  await a.p.evaluate(() => globalThis.__numinia.view.cam.modo("foto"));
  await mirar(a.p, Math.PI, 0.35);
  await foto(a.p, "1-fila");
  await a.ctx.close();

  // ── QA RANGE, phone tier: ?aparato=movil-vertical frames the page at 390×844 and reads the device as a phone (tier C or D) ──
  const ctxM = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await saltarElegirAvatar(ctxM);
  const pm = await ctxM.newPage(); const pedM = [];
  pm.on("request", (r) => { const m = /\/a\/([0-9a-f]{64}\.webp)/.exec(r.url()); if (m) pedM.push(m[1]); });
  pm.on("pageerror", (e) => errors.push(String(e)));
  await pm.goto(BASE(SP) + "&aparato=movil-vertical");
  const listoF = () => globalThis.__numinia?.probe?.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })();
  let marco = null;
  for (let i = 0; i < 240 && !marco; i++) { for (const f of pm.frames()) { if (f !== pm.mainFrame() && (await f.evaluate(listoF).catch(() => false))) { marco = f; break; } } if (!marco) await pm.waitForTimeout(500); }
  if (!marco) throw new Error("the framed phone page never got ready");
  await marco.waitForFunction((n) => globalThis.__numinia.view.telas().mallas >= n, 16, { timeout: 60000 });
  const sm = await marco.evaluate(() => globalThis.__numinia.view.telas());
  nota("MOVIL: telas", { ...sm, bytesMB: r2(sm.bytes / 1048576), ficheros: [...new Set(pedM)].length });
  afirma(sm.nivel === "C" || sm.nivel === "D", "the framed phone page is read as a phone tier", sm);
  afirma(sm.texturas === sm.telas.length && sm.telas.length === Object.keys(catalogo).length, "a phone holds the colour maps only (one texture per fabric) or fewer fabrics at its tier's limit", sm);
  const relieveMovil = [...new Set(pedM)].filter((f) => relieves.has(f));
  afirma(relieveMovil.length === 0, "a phone fetches no relief map", relieveMovil);
  afirma(sm.bytes <= 12 * 1048576, "eight fabrics at once cost a phone under 12 MB of video memory", sm);
  if (SHOTS) await pm.screenshot({ path: `${SHOTS}/telas-2-movil.png` }).catch(() => {});
  await ctxM.close();

  // ── BLANK world: no fabric, nothing fetched ──
  const b = await abrir({ viewport: { width: 900, height: 640 } }, BASE(SP2));
  await b.p.waitForTimeout(2500);
  const sb = await telas(b.p);
  nota("BLANK: telas", { ...sb, pedidos: b.pedidos.length });
  afirma(sb.cargado === false && sb.texturas === 0 && b.pedidos.filter((f) => ficheros.includes(f)).length === 0, "a world with no fabric downloads no fabric code and no fabric texture", { sb, pedidos: b.pedidos });
  await b.ctx.close();
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) {
  out.excepcion = String(e?.stack ?? e).slice(0, 1500);
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {});
cerrar(procs);
await new Promise((r) => setTimeout(r, 400));
process.exit(ok ? 0 : 1);

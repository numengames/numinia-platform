// e2e leg (LAN2): another person's capsule flies its arc in the world. Starts its OWN server (qa-range copy, capsules on) and page. Person A throws a pond;
// person B (same spot, same default camera) must see ONE pooled 3D flight (`view.lanzados()` >= 1) that is gone within 1.5 s, then the puff where it lands;
// with «reduce motion» on, person C sees no flight, only the fade. One screenshot of B mid-flight if SHOTS=<folder> (lanzado-mano.png).
// Headless numbers are smoke values of a localhost page. Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearNota, yo } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9810), VP = Number(process.env.E2E_VITE_PORT ?? 9811);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-capsulas-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
writeFileSync(join(tmp, "mundo/entorno/capsulas.json"), JSON.stringify({ schema: "numinia-engine/capsulas@1", activa: true }));
{ // everybody appears on open ground east of the GAMES district: the range's arrival plaza is painted 3 cm above the ground and would hide a pond's water (2 cm)
  const f = join(tmp, "mundo/entorno/entorno.json"), e = JSON.parse(readFileSync(f, "utf8"));
  e.aparicion = { x: 45, z: 60, radio: 1, giro: 0 };
  writeFileSync(f, JSON.stringify(e, null, 2));
}
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const esperar = async (p, fn, arg, ms = 20000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

/** What the page knows of a feature's shared state: [{ id, ...fields }]. */
const estado = (p, f) => p.evaluate((f) => [...globalThis.__numinia.session.features.stateOf(f).entries()].map(([k, v]) => ({ id: k, ...v })), f);
/** What the box drew for this person: the counters and status line of its invisible host. */
const panel = (p) => p.evaluate(() => {
  const q = document.getElementById("capsulas-panel");
  if (!q) return null;
  return { estado: q.querySelector(".estado").textContent, vuelos: Number(q.dataset.vuelos), bocanadas: Number(q.dataset.bocanadas) };
});
/** A new person (its own browser context = its own guest), in the world, with its loading screen gone. */
async function entrar(nombre, opciones = {}) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 }, ...opciones });
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${nombre}: ${String(e)}`));
  p.on("crash", () => errors.push(`${nombre}: page crash`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${nombre} console: ${m.text().slice(0, 200)}`); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  await p.waitForFunction(() => { const c = document.getElementById("carga"); return !c || c.hidden; }, null, { timeout: 90000 });
  // the box is a lazy chunk the page fetches only once the world says the capsules are on: wait for its (invisible) host
  const hay = await esperar(p, () => !!document.getElementById("capsulas-panel"), null, 90000);
  afirma(hay, `${nombre}: the box loaded (the world has the capsules on)`, await panel(p));
  return { ctx, p };
}
/** The Bag (I) on its «Capsules» tab, the only place a capsule is thrown from on the screen (apps/plaza/capsulas-bolsa.ts). */
async function abrirCapsulas(p) {
  if (await p.evaluate(() => !document.getElementById("inventario")?.open)) await p.keyboard.press("KeyI");
  await p.click('#inventario .bolsa-tab[data-filtro="capsulas"]', { timeout: 15000 });
  await p.waitForSelector("#inventario .capsula-fila .capsula-lanzar", { timeout: 15000 });
}

let ok = false;
try {
  const A = await entrar("A"), B = await entrar("B");
  const a = A.p, b = B.p;
  await a.waitForTimeout(1500);
  // B samples the view every animation frame, so a 0.4 s flight is not missed by a slow poll
  await b.evaluate(() => { const w = globalThis; w.__vuelo = { max: 0, vistoEn: 0, finEn: 0 }; const t = () => { const n = w.__numinia.view.lanzados?.() ?? -1; const v = w.__vuelo; if (n > v.max) v.max = n; if (n > 0 && !v.vistoEn) v.vistoEn = performance.now(); if (n === 0 && v.vistoEn && !v.finEn) v.finEn = performance.now(); requestAnimationFrame(t); }; requestAnimationFrame(t); });
  await abrirCapsulas(a);
  const tT = Date.now();
  await a.click('#inventario .capsula-fila[data-tipo="estanque"] .capsula-lanzar');
  const vio = await esperar(b, () => globalThis.__vuelo.max >= 1, null, 8000);
  afirma(vio, "B saw a thrown capsule fly in the world (view.lanzados() >= 1)", await b.evaluate(() => globalThis.__vuelo));
  const salio_ms = Date.now() - tT;
  const termino = await esperar(b, () => globalThis.__vuelo.finEn > 0, null, 5000);
  const v = await b.evaluate(() => globalThis.__vuelo);
  afirma(termino && v.finEn - v.vistoEn <= 1500, "the flight lasts at most ~0.6 s (1.5 s with a slow headless frame) and then nothing is alive", v);
  afirma(v.max === 1, "one pooled flight for one throw", v);
  const puf = await esperar(b, () => Number(document.getElementById("capsulas-panel")?.dataset.vuelos) >= 1 && Number(document.getElementById("capsulas-panel")?.dataset.bocanadas) >= 1, null, 8000);
  afirma(puf, "B's panel counted the flight and the puff where the capsule landed", await panel(b));
  // LAN3: the arc left from A's right hand (the view says where it started and whether that was the hand), near where A stands
  const sal = await b.evaluate(() => globalThis.__numinia.view.lanzadoSalida?.() ?? null), aPos = await yo(a);
  afirma(sal?.mano === true, "the flight started at the thrower's hand bone, not the fixed point", sal);
  if (sal) afirma(Math.hypot(sal.x - aPos.x, sal.z - aPos.z) < 1.2 && sal.y > 0.4 && sal.y < 2.2, "the start is within reach of the thrower's body", { sal, aPos });
  if (SHOTS) { // the shot: a headless frame is slower than the 0.6 s flight, so the same throw (from A's hand, via `quien`) is asked again every 250 ms while the picture is taken
    const ent = await a.evaluate(() => globalThis.__numinia.session.entity), d = await yo(b);
    await b.evaluate(({ d, ent }) => { const w = globalThis; const t = setInterval(() => w.__numinia.view.lanzado({ x0: d.x, y0: d.y + 1.5, z0: d.z, x1: d.x + 3, y1: d.y + 0.2, z1: d.z - 5, ms: 600, quien: ent, color: 0x018ea1 }), 250); setTimeout(() => clearInterval(t), 4000); }, { d, ent });
    await b.waitForTimeout(400);
    for (let i = 0; i < 4; i++) { nota("shot", { vivos: await b.evaluate(() => globalThis.__numinia.view.lanzados()) }); await b.screenshot({ path: `${SHOTS}/lanzado-borde-${i}.png` }); await b.waitForTimeout(200); }
  }
  nota("B saw the flight", { salio_ms, ...v });
  await a.evaluate(() => globalThis.__numinia.session.features.send("capsulas", "recoger", {}));
  await esperar(b, () => globalThis.__numinia.session.features.stateOf("capsulas").size === 0, null, 15000);
  // C: reduce motion: sees where it lands (the fade), no flight
  const C = await entrar("C", { reducedMotion: "reduce" });
  const c = C.p;
  await c.evaluate(() => { const w = globalThis; w.__vuelo = { max: 0 }; const t = () => { const n = w.__numinia.view.lanzados?.() ?? -1; if (n > w.__vuelo.max) w.__vuelo.max = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
  await a.evaluate(() => globalThis.__numinia.session.features.send("capsulas", "lanzar", { tipo: "estanque", mira: 0 }));
  const pc = await esperar(c, () => Number(document.getElementById("capsulas-panel")?.dataset.bocanadas) >= 1, null, 8000);
  afirma(pc, "reduced motion: C saw a short fade where it landed", await panel(c));
  afirma((await c.evaluate(() => globalThis.__vuelo.max)) === 0, "reduced motion: no flight was drawn for C", null);
  await C.ctx.close(); await B.ctx.close(); await A.ctx.close();
  out.errors = errors;
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) { fallos.push({ que: "the leg threw", dato: String(e?.stack ?? e).slice(0, 700) }); }
await browser.close().catch(() => {});
cerrar(procs);
console.log(JSON.stringify(out, null, 1));
if (!ok) for (const x of procs) console.log(`--- ${x.nombre} log (tail) ---\n${x.log().split("\n").slice(-14).join("\n")}`);
process.exit(ok ? 0 : 1);

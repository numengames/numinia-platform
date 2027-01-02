// e2e leg (NAT1, live QA 2026-12-10: «la naturaleza no se adapta al terreno»): a throwaway world with the nature ON (seed 1234, tier A) and the
// avatar spawned a few metres from the tree that stands on the steepest drawn facet. In the page, every tree of `view.naturaleza.arboles` must sit on
// the DRAWN ground (`view.naturaleza.terreno.alturaDibujadaEn`): never above it at any side of the trunk's foot, at most a trunk-foot sunk (< 0.3 m);
// the p95 / max height error against the drawn ground is printed. A picture of the tree on the slope when SHOTS=<folder>.
// Starts its OWN server and page (E2E_SERVER_PORT / E2E_VITE_PORT, default 8801 / 5184); run it under the shared Chromium lock.
// Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { crearTerreno } from "../../packages/render/src/naturaleza/terreno.ts";
import { esparcirArboles } from "../../packages/render/src/naturaleza/esparcir.ts";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearArrancar, crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8801), VP = Number(process.env.E2E_VITE_PORT ?? 5184);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

// ---- the tree on the steepest drawn facet (the place the old placement was worst), found with the same pure code the page runs ----
const SEMILLA = 1234;
const t0n = crearTerreno({ semilla: SEMILLA, nivel: "A" });
const arb = esparcirArboles(t0n, { semilla: SEMILLA, tamano: 200, plaza: 12, densidad: 1, nivel: "A", paleta: "verano", estanque: t0n.estanque });
const pend = (p) => Math.hypot(t0n.alturaDibujadaEn(p.x + 1, p.z) - t0n.alturaDibujadaEn(p.x, p.z), t0n.alturaDibujadaEn(p.x, p.z + 1) - t0n.alturaDibujadaEn(p.x, p.z));
const mira = arb.filter((p) => Math.abs(p.x) < 80 && Math.abs(p.z) < 80 && p.especie !== "arbusto").sort((a, b) => pend(b) - pend(a))[0];
if (!mira) throw new Error("no tree to look at");
t0n.dispose();

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-nat1-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: mira.x, z: mira.z + 5, radio: 1 } }, null, 2));
writeFileSync(join(entorno, "naturaleza.json"), JSON.stringify({ schema: "numinia-engine/naturaleza@1", activa: true, semilla: SEMILLA }, null, 2));

const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors, mira };
const nota = crearNota(out, t0);
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  await a.waitForFunction(() => globalThis.__numinia.view.naturaleza.activa && globalThis.__numinia.view.naturaleza.arboles.length > 100, null, { timeout: 60000 });
  await sleep(3000); // grass ring, first frames
  const m = await a.evaluate(({ r }) => {
    const nat = globalThis.__numinia.view.naturaleza, t = nat.terreno, pts = nat.arboles;
    const err = [], hang = [];
    for (const p of pts) {
      err.push(p.y - t.alturaDibujadaEn(p.x, p.z));
      const rr = 0.2 * p.escala, suelos = [[0, 0], [rr, 0], [-rr, 0], [0, rr], [0, -rr]].map(([dx, dz]) => t.alturaDibujadaEn(p.x + dx, p.z + dz));
      if (p.y > Math.min(...suelos) + 1e-6) hang.push({ x: p.x, z: p.z, y: p.y });
    }
    const abs = err.map(Math.abs).sort((x, y) => x - y), n = abs.length;
    const smooth = pts.map((p) => Math.abs(t.alturaEn(p.x, p.z) - t.alturaDibujadaEn(p.x, p.z))).sort((x, y) => x - y);
    const yo = globalThis.__numinia.session.selfPosition(0);
    return { n, maxAbs: abs[n - 1], p95Abs: abs[Math.floor(n * 0.95)], colgados: hang.length, ejemplos: hang.slice(0, 3), liso: { max: smooth[n - 1], p95: smooth[Math.floor(n * 0.95)] }, yo: { x: yo.x, y: yo.y, z: yo.z } };
  }, { r: 0 });
  nota("1 arboles sobre el suelo dibujado", m);
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/nat1-arbol-en-cuesta.png` });
  if (!(m.n > 100)) throw new Error(`too few trees: ${m.n}`);
  if (m.colgados > 0) throw new Error(`trees hanging over the drawn ground: ${m.colgados} ${JSON.stringify(m.ejemplos)}`);
  if (!(m.maxAbs < 0.3)) throw new Error(`a tree is ${m.maxAbs} m off the drawn ground`);
  out.medida = m;
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").slice(-10);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) p.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

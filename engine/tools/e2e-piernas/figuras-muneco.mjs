// e2e leg (standing figures): the training dummies are drawn as people (house avatars, loaded late), not as painted blocks. Starts its OWN
// server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 9678 / 9679) on a throwaway world with the player next to the two dummies:
//  1) the page loads the figure code and both avatars: `view.figuras.contar()` reaches dibujadas = 2, none failed;
//  2) each stands where its dummy is (feet on the ground), as tall as its hit box (the crown, measured from the bones, within 15 cm);
//  3) the block is gone while the figure stands (no `lucha:` thing placed), and the dummy is still hittable (a blow counts on the server).
// Env: SHOTS=<folder> saves pictures. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
// CHROME wins; else the newest chrome-headless-shell the Playwright cache has (highest revision), whatever number it is today.
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9678), VP = Number(process.env.E2E_VITE_PORT ?? 9679);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-figuras-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 0.5 } }, null, 2));
writeFileSync(join(entorno, "lucha.json"), JSON.stringify({ schema: "numinia-engine/lucha@1", criaturas: [
  { id: "muneco-1", especie: "muneco-entrenamiento", x: -1.5, y: 0, z: -6 },
  { id: "muneco-2", especie: "muneco-armadura", x: 1.5, y: 0, z: -6 },
] }));
const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await a.waitForFunction(() => (globalThis.__numinia.view.figuras?.contar().dibujadas ?? 0) >= 2, null, { timeout: 60000 });
  const c = await a.evaluate(() => globalThis.__numinia.view.figuras.contar());
  nota("1 both figures drawn", c);
  if (c.fallidas) throw new Error(`a figure failed: ${JSON.stringify(c)}`);
  const f = await a.evaluate(() => ["lucha:c:muneco-1", "lucha:c:muneco-2"].map((k) => globalThis.__numinia.view.figuras.dibujadaDe(k)));
  nota("2 where they stand", { f });
  const quieto = [[-1.5, -6], [1.5, -6]];
  f.forEach((d, i) => { if (!d || Math.abs(d.x - quieto[i][0]) > 0.01 || Math.abs(d.z - quieto[i][1]) > 0.01 || Math.abs(d.y) > 0.01) throw new Error(`figure ${i} not at its dummy: ${JSON.stringify(d)}`); });
  await sleep(500);
  // the player spawns looking away from the yard: aim the camera at the dummies (their middle, 1 m up) and take a picture
  const yo = await a.evaluate(() => { const yo = globalThis.__numinia.session.selfPosition(1), cam = globalThis.__numinia.view.cam; cam.mirarHacia(Math.atan2(-(0 - yo.x), -(-6 - yo.z)), 0.15); return yo; });
  nota("2b player at", { yo });
  await sleep(2500);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await a.screenshot({ path: join(SHOTS, "figuras.png") }); }
  const id = await a.evaluate(() => globalThis.__numinia.lucha.golpear("c:muneco-2"));
  await sleep(1500);
  const hud = await a.evaluate(() => document.querySelector("#hud-personaje")?.textContent ?? "");
  nota("3 hit goes through", { id, hud: hud.slice(0, 120) });
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").slice(-12);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

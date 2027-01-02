// e2e leg (canasta): the hoop on a flat screen. Its own throwaway world has one hoop: walk to it (WASD), «Empezar», hold Space / the Throw button and let go,
// see points and time; Escape ends the wave and does not open the game menu. Starts its own server and page (E2E_SERVER_PORT / E2E_VITE_PORT). Env: SHOTS. Exit 0 = right.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveChrome } from "../e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const REPO = new URL("../../", import.meta.url).pathname;
const SP = Number(process.env.E2E_SERVER_PORT ?? 8798), VP = Number(process.env.E2E_VITE_PORT ?? 5180);
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-canasta-")), entorno = join(tmp, "entorno");
mkdirSync(entorno);
writeFileSync(join(entorno, "canasta.json"), JSON.stringify({ schema: "numinia-engine/canasta@1", sitios: [{ id: "aro", nombre: "Hoop", x: -18, z: -22, y: 0, radio: 4.5 }] }));
const procs = [];
const arrancar = (args, env) => procs.push(spawn("node", args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore" }));
arrancar(["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" });
arrancar(["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP), PLAZA_SERVER_PORT: String(SP) });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${VP}/`)).ok && (await fetch(`http://127.0.0.1:${SP}/health`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;
const SHOTS = process.env.SHOTS ?? "";
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: resolveChrome(), args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
let ok = false;
try {
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
  const yo = () => p.evaluate(() => globalThis.__numinia.session.selfPosition(1));
  const [x, z] = [-18, -19]; // in front of it
  for (const t = Date.now(); Date.now() - t < 90000;) {
    const me = await yo(), dx = x - me.x, dz = z - me.z, far = Math.max(Math.abs(dx), Math.abs(dz));
    if (Math.hypot(dx, dz) <= 2) break;
    const held = [...(far > 3 ? ["Shift"] : []), ...(Math.abs(dx) > 0.8 ? [dx > 0 ? "KeyD" : "KeyA"] : []), ...(Math.abs(dz) > 0.8 ? [dz > 0 ? "KeyS" : "KeyW"] : [])];
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(Math.max(90, Math.min(1500, ((far - 0.3) / (far > 3 ? 4 : 1.5)) * 1000)));
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
  const hud = p.locator("#canasta-hud");
  await hud.locator(".empezar").click({ timeout: 20000 });
  await hud.locator(".tirar").waitFor({ timeout: 10000 });
  await p.evaluate(() => document.activeElement?.blur());
  const tirar = async (fn) => { await fn(); await p.waitForTimeout(1500); return hud.locator(".resultado").textContent(); };
  const results = [];
  results.push(await tirar(async () => { await p.keyboard.down("Space"); await p.waitForTimeout(600); await p.keyboard.up("Space"); }));
  results.push(await tirar(async () => { await hud.locator(".tirar").hover(); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.up(); }));
  const head = await hud.locator(".cabeza").textContent();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/canasta.png` });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(1500);
  const end = await hud.locator(".resultado").textContent();
  const menu = await p.evaluate(() => !!document.getElementById("menu-juego")?.open);
  console.log(JSON.stringify({ menu, results, head, end, errors }));
  ok = !menu && results.every((r) => /Miss|Fuera|Clean|Limpia|rim|Rebote/.test(r)) && /\d+ s/.test(head) && /Time|Fin/.test(end) && !errors.length;
} catch (e) { console.log(String(e), JSON.stringify(errors)); }
await browser.close();
for (const h of procs) h.kill();
rmSync(tmp, { recursive: true, force: true });
process.exit(ok ? 0 : 1);

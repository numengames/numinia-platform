// e2e leg (jetpack v2, headless): the real flow in a real tab — E-pickup (coger) → inventory → Carry → Fly → flying pose + speed → Put away in the air (gentle landing).
// Own server (a world whose only change is entorno/jetpacks.json) and page. Env: E2E_SERVER_PORT (8856), E2E_VITE_PORT (5356), SHOTS=<folder>. Exit 0 = right.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
const PW = process.env.PW_CORE ?? REPO + "/node_modules/playwright-core";
const CHROME = resolveChrome();
const { chromium } = createRequire(import.meta.url)(PW);
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8856), VP = Number(process.env.E2E_VITE_PORT ?? 5356), DIR = `${process.env.TMPDIR ?? tmpdir()}/jetpack-v2-${process.pid}`;
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR + "/entorno", { recursive: true }); mkdirSync(DIR + "/datos", { recursive: true });
writeFileSync(DIR + "/entorno/entorno.json", JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }));
writeFileSync(DIR + "/entorno/jetpacks.json", JSON.stringify({ schema: "numinia-engine/jetpacks@1", activa: true, sitios: [{ id: "m1", x: 1.2, y: 0, z: 0, etiqueta: "Mochila de prueba" }] }));
const run = (cmd, args, env) => spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore", detached: true });
const srv = run("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: DIR + "/entorno", DATOS_DIR: DIR + "/datos" });
const vite = run("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
const kill = () => { for (const p of [srv, vite]) try { process.kill(-p.pid); } catch { /* gone */ } rmSync(DIR, { recursive: true, force: true }); };
for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${SP}/status`)).ok && (await fetch(`http://127.0.0.1:${VP}/`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const out = { teclas: null }, fallos = [];
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const p = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  out.teclas = Object.keys(await p.evaluate(() => Object.fromEntries(Object.keys(globalThis.__numinia).map((k) => [k, 1])))).join(",");
  const y = () => p.evaluate(() => globalThis.__numinia.session.selfPosition(1).y);
  const pos = () => p.evaluate(() => { const s = globalThis.__numinia.session.selfPosition(1); return [s.x, s.z]; });
  const volando = () => p.evaluate(() => globalThis.__numinia.session.volando());
  const foto = async (n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  await p.waitForTimeout(2500);
  const probe = await p.evaluate(() => ({ jetpack: !!globalThis.__numinia.jetpack, inventario: !!globalThis.__numinia.inventario }));
  out.api = probe;
  await p.evaluate(() => { const a = globalThis.__numinia; (a.jetpack ?? a.jp)?.coger("m1"); });
  await p.waitForTimeout(1500);
  const lista = await p.evaluate(() => (globalThis.__numinia.inventario?.lista() ?? []).map((o) => ({ id: o.id, clase: o.clase, portado: o.portado })));
  out.inventario = lista;
  const it = lista.find((o) => o.clase === "jetpack");
  if (!it) fallos.push("E did not put the jetpack into the inventory");
  else {
    await p.evaluate((id) => globalThis.__numinia.inventario.equipar(id), it.id); await p.waitForTimeout(1200);
    await p.evaluate(() => globalThis.__numinia.jetpack.despegar(true)); await p.waitForTimeout(1200);
    out.volando = await volando();
    if (!out.volando) fallos.push("did not take off with the pack carried");
    await p.keyboard.down("Space"); await p.waitForTimeout(900); await p.keyboard.up("Space");
    await p.keyboard.down("w"); await p.waitForTimeout(1500); // up to speed, then measure
    const a = await pos(); await p.waitForTimeout(2000); const b = await pos();
    out.velocidad_ms = +(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2).toFixed(2);
    await foto("vuelo-adelante"); await p.waitForTimeout(400); await foto("vuelo-adelante-2");
    await p.keyboard.up("w"); await p.waitForTimeout(800); await foto("vuelo-parado");
    if (!(out.velocidad_ms > 7)) fallos.push("flight is not fast: " + out.velocidad_ms + " m/s");
    // put away in the air: keeps flying, then lands by itself on «descend»
    const alto = await y(); out.alto = +alto.toFixed(2);
    await p.evaluate((id) => globalThis.__numinia.inventario.desequipar(id), it.id); await p.waitForTimeout(800);
    out.alAire = { volando: await volando(), y: +(await y()).toFixed(2), baja: await p.evaluate(() => globalThis.__numinia.jetpack.descendiendo()) };
    if (!out.alAire.volando || !out.alAire.baja) fallos.push("putting it away in the air dropped you or did not start the glide: " + JSON.stringify(out.alAire));
    await p.waitForFunction(() => !globalThis.__numinia.session.volando(), null, { timeout: 30000 }).catch(() => fallos.push("did not land"));
    await p.waitForTimeout(800); out.aterrizado = { y: +(await y()).toFixed(2), volando: await volando() };
    await foto("aterrizado");
  }
  if (errs.length) fallos.push("page errors: " + errs.join("; ").slice(0, 400));
} catch (e) { fallos.push("error: " + e.message); }
out.fallos = fallos; await browser.close().catch(() => {}); kill();
console.log(JSON.stringify(out, null, 1)); process.exit(fallos.length ? 1 : 0);

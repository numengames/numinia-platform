// e2e-lenta: brings its own server and QA-range world (own ports); run alone: node tools/e2e-piernas/mesa-ar-mover.mjs
// e2e leg: the AR capsule table is picked up with BOTH hands on its rim, carried and put down somewhere else — like the darts table.
// IWER plays a Quest 3 with two controllers (trigger = closed hand) and a FLOOR hit-test. Checks: the panel says how; one hand alone moves nothing;
// both triggers closed on the rim carry the table and its three capsules (each still in its place on the top) with the hands' midpoint; letting go
// leaves it there; a trigger closed ON a capsule still takes the capsule, not the table; the moved table still opens the private pond («Fishing» + «Place»).
// Own world (the QA range template, capsules on) on own ports. Env: E2E_SERVER_PORT / E2E_VITE_PORT (8896 / 5296), SHOTS=<dir>. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, writeFileSync, readFileSync, rmSync, cpSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8896), VP = Number(process.env.E2E_VITE_PORT ?? 5296);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-mesa-mover-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
writeFileSync(join(tmp, "mundo/entorno/capsulas.json"), JSON.stringify({ schema: "numinia-engine/capsulas@1", activa: true }));
{ const f = join(tmp, "mundo/entorno/entorno.json"), e = JSON.parse(readFileSync(f, "utf8")); e.aparicion = { x: 45, z: 60, radio: 1, giro: 0 }; writeFileSync(f, JSON.stringify(e, null, 2)); }
const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, nombre, log: () => t }); return p; };
for (const port of [SP, VP]) if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) { console.error(`port ${port} is in use: set E2E_SERVER_PORT / E2E_VITE_PORT`); process.exit(2); }
arrancar("nice", ["-n", "10", "node", "packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, "server");
arrancar("nice", ["-n", "10", "node", "node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], res = {};
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const esperar = async (p, fn, arg, ms = 15000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };const RE = { pesca: "^(Pesca|Fishing)$", colocar: "^(Colocar|Place)$" };
const pulsar = (p, re) => p.evaluate((re) => { const b = [...document.querySelectorAll("#mesa-ar-controles button")].find((b) => new RegExp(re, "i").test(b.textContent.trim())); if (!b) return false; b.click(); return true; }, re);
// the table's top and each capsule, in the AR space (where the scene draws them), and where each hand's marker is drawn (= the hand in the AR space)
const leer = (p) => p.evaluate(() => {
  const { scene } = globalThis.__numinia.view, v = scene.getObjectByName("ar-mesa-vista"), r3 = (x) => Math.round(x * 1000) / 1000;
  const top = v.children.find((o) => !o.name.startsWith("pieza-")), P = (o) => { const w = o.position.clone().setFromMatrixPosition(o.matrixWorld); return { x: r3(w.x), y: r3(w.y), z: r3(w.z) }; };
  const mano = (l) => { const o = scene.getObjectByName("mano-" + l); return o && o.visible ? P(o) : null; };
  return { mesa: P(top), yaw: r3(top.rotation.y), piezas: Object.fromEntries(["estanque", "diana", "mundo"].map((t) => [t, P(scene.getObjectByName("pieza-" + t))])), izq: mano("left"), der: mano("right") };
});
const esp = (p, ms) => p.waitForTimeout(ms);
// put a controller so that its marker (the hand in the AR space) is at `a` (AR metres): the AR space is offset from the emulator's, so move by the difference
const ponerMano = async (p, lado, a) => {
  for (let k = 0; k < 3; k++) {
    const e = await leer(p), m = lado === "left" ? e.izq : e.der;
    if (m && Math.hypot(m.x - a.x, m.y - a.y, m.z - a.z) < 0.004) return m;
    await p.evaluate(([lado, a, m]) => { const c = globalThis.__iwer.controllers[lado]; if (m) c.position.set(c.position.x + a.x - m.x, c.position.y + a.y - m.y, c.position.z + a.z - m.z); else c.position.set(a.x, a.y, a.z); }, [lado, a, m]);
    await esp(p, 120);
  }
  return (await leer(p))[lado === "left" ? "izq" : "der"];
};
const disparador = (p, lado, v) => p.evaluate(([lado, v]) => globalThis.__iwer.controllers[lado].updateButtonValue("trigger", v), [lado, v]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript(IWER + `;
    class Suelo { constructor(d) { this.d = d; this.environmentCanvas = document.createElement("canvas"); this.planesVisible = false; this.meshesVisible = false; } render() {}
      get trackedPlanes() { return new Set(); } get trackedMeshes() { return new Set(); }
      computeHitTestResults() { return [new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-1.6,-1.2,1])]; } }
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); dev.installSEM(Suelo); globalThis.__iwer = dev;
    dev.position.x = 1.7; dev.position.z = -1.2;
    dev.quaternion.set(Math.sin(-0.55 / 2), 0, 0, Math.cos(-0.55 / 2));`);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => { const t = String(e) + " @ " + String(e.stack ?? "").split("\n").slice(1, 3).join(" | "); if (!errors.includes(t) && errors.length < 8) errors.push(t); });
  p.on("console", (m) => { if (m.type() === "error" && !/ERR_SSL|wss:\/\/alchemiststower/.test(m.text()) && errors.length < 8) errors.push("console: " + m.text().slice(0, 200)); });
  await p.goto(BASE);
  afirma(await esperar(p, () => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, 40000), "joined the world");
  afirma(await esperar(p, () => globalThis.__numinia.pesca.ar().disponible, null, 20000), "server offers the private pond");
  if (await esperar(p, () => !!document.getElementById("elegir-avatar-entrar"), null, 4000)) { await p.evaluate(() => document.getElementById("elegir-avatar-entrar").click()); await esperar(p, () => !document.querySelector("dialog[open]"), null, 5000); }
  await esperar(p, () => { const b = document.getElementById("ar"); return b && b.getAttribute("aria-disabled") !== "true"; }, null, 20000);
  await p.locator("#ar").click({ timeout: 12000 });
  afirma(await esperar(p, () => !!document.querySelector("#mesa-ar-controles") && globalThis.__numinia.view.ar.jugando, null, 20000), "the AR table is up");
  afirma(await esperar(p, () => !!globalThis.__numinia.view.scene.getObjectByName("pieza-mundo"), null, 8000), "capsules drawn");
  res.hint = await p.evaluate(() => document.querySelector("#mesa-ar-controles [role=status]")?.textContent);
  afirma(/rim|borde/i.test(res.hint ?? ""), "the panel says how to move the table", res.hint);
  await esp(p, 400);
  const t0 = await leer(p); res.antes = t0;
  // the rim's two sides, along the table's own x axis (it faces the player), at the top's height
  const lado = (e, s) => ({ x: e.mesa.x + Math.cos(e.yaw) * 0.2 * s, y: e.mesa.y + 0.01, z: e.mesa.z - Math.sin(e.yaw) * 0.2 * s });
  const izq0 = await ponerMano(p, "left", lado(t0, -1)), der0 = await ponerMano(p, "right", lado(t0, 1));
  afirma(!!izq0 && !!der0 && dist(izq0, lado(t0, -1)) < 0.01 && dist(der0, lado(t0, 1)) < 0.01, "both hands are on the rim in the AR space", { izq0, der0 });

  // one hand alone does not carry
  await disparador(p, "left", 1); await esp(p, 300);
  const sola = await ponerMano(p, "left", { ...lado(t0, -1), x: lado(t0, -1).x - 0.3 });
  const t1 = await leer(p);
  afirma(dist(t1.mesa, t0.mesa) < 0.005, "one hand alone moves nothing", { t0: t0.mesa, t1: t1.mesa, sola });
  await disparador(p, "left", 0); await esp(p, 300);
  await ponerMano(p, "left", lado(t0, -1));

  // both hands close and carry it 40 cm to the right, 15 cm forward, 8 cm up
  await disparador(p, "left", 1); await disparador(p, "right", 1); await esp(p, 300);
  const paso = { x: 0.4, y: 0.08, z: -0.15 };
  for (let i = 1; i <= 8; i++) {
    for (const l of ["left", "right"]) await p.evaluate(([l, k]) => { const c = globalThis.__iwer.controllers[l]; c.position.set(c.position.x + k.x / 8, c.position.y + k.y / 8, c.position.z + k.z / 8); }, [l, paso]);
    await esp(p, 60);
  }
  await esp(p, 200);
  const t2 = await leer(p); res.llevada = t2;
  afirma(dist(t2.mesa, { x: t0.mesa.x + paso.x, y: t0.mesa.y + paso.y, z: t0.mesa.z + paso.z }) < 0.03, "the table went with the hands", { t0: t0.mesa, t2: t2.mesa, paso });
  afirma(["estanque", "diana", "mundo"].every((t) => dist(t2.piezas[t], { x: t0.piezas[t].x + paso.x, y: t0.piezas[t].y + paso.y, z: t0.piezas[t].z + paso.z }) < 0.03), "the three capsules came along, each in its place", { antes: t0.piezas, despues: t2.piezas });
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mesa-ar-llevada.png` });
  // let go: it stays
  await disparador(p, "left", 0); await disparador(p, "right", 0); await esp(p, 300);
  await p.evaluate(() => { for (const l of ["left", "right"]) { const c = globalThis.__iwer.controllers[l]; c.position.set(c.position.x - 0.5, c.position.y + 0.4, c.position.z + 0.3); } });
  await esp(p, 300);
  const t3 = await leer(p); res.dejada = t3;
  afirma(dist(t3.mesa, t2.mesa) < 0.005 && t3.yaw === t2.yaw, "letting go leaves the table where it was put", { t2: t2.mesa, t3: t3.mesa });
  afirma(await p.evaluate(() => globalThis.__numinia.pesca.ar().activo === false), "no game was opened by carrying the table");

  // a trigger closed ON a capsule still takes the capsule (and puts it back)
  const c = await ponerMano(p, "right", t3.piezas.estanque); await esp(p, 150);
  await disparador(p, "right", 1); await esp(p, 250);
  await ponerMano(p, "right", { x: c.x + 0.12, y: c.y + 0.05, z: c.z }); await esp(p, 200);
  const trasCoger = await leer(p), cogida = trasCoger.piezas.estanque;
  afirma(cogida.x > t3.piezas.estanque.x + 0.08 && dist(trasCoger.mesa, t3.mesa) < 0.005, "a capsule goes with the hand that closes on it; the table stays", { cogida, antes: t3.piezas.estanque });
  await disparador(p, "right", 0); await esp(p, 300);
  afirma(dist((await leer(p)).piezas.estanque, t3.piezas.estanque) < 0.01, "put down slowly, the capsule goes back on the table");

  // the moved table still works: Fishing + Place opens the private pond
  afirma(await pulsar(p, RE.pesca), "pressed «Fishing»");
  await esp(p, 500);
  afirma(await pulsar(p, RE.colocar), "pressed «Place»");
  afirma(await esperar(p, () => { const a = globalThis.__numinia.pesca.ar(); return a.activo && !!a.sitio; }, null, 15000), "the moved table opens the private pond");
  await p.evaluate(() => globalThis.__numinia.view.ar.exit()).catch(() => {});
  await ctx.close();
} catch (e) { errors.push("mesa-ar-mover: " + String(e?.message ?? e).slice(0, 300)); }
await browser.close();
const logs = procs.map(({ nombre, log }) => ({ nombre, cola: log().split("\n").filter((l) => /error|Error|ERR/.test(l)).slice(-3) })).filter((x) => x.cola.length);
for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* left in TMPDIR */ }
const ok = fallos.length === 0 && errors.length === 0;
console.log(JSON.stringify({ ...res, fallos, errors, logs }, null, 1));
console.log(ok ? "E2E MESA AR MOVER OK" : "E2E MESA AR MOVER FALLA");
process.exit(ok ? 0 : 1);

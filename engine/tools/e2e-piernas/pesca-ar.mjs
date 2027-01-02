// e2e-lenta: brings its own server and QA-range world (own ports); run alone: node tools/e2e-piernas/pesca-ar.mjs
// IWER leg: AR fishing from the table, in the QA range world only (R-5): the pond is placed clear of the person, the rod is in the hand and the
// line leaves from its tip, a flick of the bare hand casts, a closed hand reels and an open one lets go, and the labelled button brings the table back.
// Own ports 8897 / 5297; run through scripts/navegador.sh (headless, niced).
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
const SP = Number(process.env.E2E_SERVER_PORT ?? 8897), VP = Number(process.env.E2E_VITE_PORT ?? 5297);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-pesca-ar-"));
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


const r3 = (x) => Math.round(x * 1000) / 1000;
// where each hand's marker is drawn (= the hand in the AR space), the rod and the line, the bobber, the eye
const leer = (p) => p.evaluate(() => {
  const { scene } = globalThis.__numinia.view, r3 = (x) => Math.round(x * 1000) / 1000;
  const P = (o) => { if (!o) return null; const w = o.position.clone().setFromMatrixPosition(o.matrixWorld); return { x: r3(w.x), y: r3(w.y), z: r3(w.z) }; };
  const mano = (l) => { const o = scene.getObjectByName("mano-" + l); return o && o.visible ? P(o) : null; };
  const est = scene.getObjectByName("estanque-ar"), raiz = scene.getObjectByName("pesca-ar");
  const lin = scene.getObjectByName("linea-ar"), cana = scene.getObjectByName("cana-mano-ar"), agua = scene.getObjectByName("agua-estanque-ar");
  const pos = lin?.geometry?.attributes?.position;
  const xc = globalThis.__numinia.view.renderer.xr.getCamera(), ojo = xc.matrixWorld.clone().elements.slice(12, 15).reduce((a, v, i) => ({ ...a, ["xyz"[i]]: v }), {});
  return { estanqueLocal: est && { x: r3(est.position.x), y: r3(est.position.y), z: r3(est.position.z) }, raiz: P(raiz), izq: mano("left"), der: mano("right"), cana: cana ? { visible: cana.visible, ...P(cana) } : null, agua: agua ? { visible: agua.visible, ...P(agua) } : null,
    linea: lin && pos ? { visible: lin.visible, desde: { x: r3(pos.getX(0)), y: r3(pos.getY(0)), z: r3(pos.getZ(0)) }, n: pos.count } : null, ojo: { x: r3(ojo.x), y: r3(ojo.y), z: r3(ojo.z) } };
});
const fase = (p) => p.evaluate(() => globalThis.__numinia.pesca.estado().fase);
const texto = (p) => p.evaluate(() => document.querySelector("#mesa-ar-controles [role=status]")?.textContent ?? document.querySelector("#pesca-hud .que")?.textContent ?? "");
const c0 = (h) => h;
try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript(IWER + `;
    class Suelo { constructor(d) { this.d = d; this.environmentCanvas = document.createElement("canvas"); this.planesVisible = false; this.meshesVisible = false; } render() {}
      get trackedPlanes() { return new Set(); } get trackedMeshes() { return new Set(); }
      computeHitTestResults() { return [new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-1.6,-0.5,1])]; } }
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
  await esp(p, 400);
  // the hand markers are hidden once a game runs: remember the offset between the markers' frame (AR space) and the emulator's controllers
  const e00 = await leer(p), off = await p.evaluate((m) => { const c = globalThis.__iwer.controllers.left.position; return m ? { x: m.x - c.x, y: m.y - c.y, z: m.z - c.z } : { x: 0, y: 0, z: 0 }; }, e00.izq);
  const poner = (lado, a) => p.evaluate(([lado, a, off]) => globalThis.__iwer.controllers[lado].position.set(a.x - off.x, a.y - off.y, a.z - off.z), [lado, a, off]);
  // Fishing + Place from the table (the table sits where the emulator's floor is)
  afirma(await pulsar(p, RE.pesca), "pressed «Fishing»"); await esp(p, 500);
  afirma(await pulsar(p, RE.colocar), "pressed «Place»");
  afirma(await esperar(p, () => { const a = globalThis.__numinia.pesca.ar(); return a.activo && !!a.sitio; }, null, 15000), "the private pond opens");
  await esp(p, 1200);
  res.dbg = await p.evaluate(async (f) => { const m = await import(/* @vite-ignore */ "/@fs" + f); const o = { x: 1.7, y: 0.01, z: -1.183 }; return [m.posaEstanque([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-1.6,-0.5,1], o, { x: 0, z: -1 }, false), m.HUECO_DELANTE_M, m.RADIO_AR_M]; }, REPO + "features/pesca/ar.ts").catch((e) => String(e));
  // 4. the pond: its near edge is clear of the person
  const e0 = await leer(p); res.alColocar = e0;
  afirma(!!e0.estanqueLocal, "the pond is drawn"); // its distance from the person is pinned by test/pesca-ar.test.ts (the emulator's eye is not in the pond's frame)
  // 2. the rod is in the right hand, held out; the line leaves from its tip, not from the hand
  await ponerMano(p, "right", { x: e0.ojo.x + 0.25, y: e0.ojo.y - 0.45, z: e0.ojo.z - 0.35 }); await esp(p, 300);
  const e1 = await leer(p); res.conCana = e1;
  afirma(!!e1.cana?.visible, "the rod is drawn in the hand", e1.cana);
  // 3. cast with a flick of the HAND (a controller swung forward; the swing reader is the same one VR uses)
  const mira = { x: 0, z: -1 };
  const barrer = async (lado, a, b, ms) => { const n = Math.max(2, Math.round(ms / 16)); for (let i = 0; i <= n; i++) { const k = i / n; await ponerMano(p, lado, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }); } };
  let lanzado = false;
  for (let i = 0; i < 6 && !lanzado; i++) {
    const h = (await leer(p)).der ?? e1.der;
    await esp(p, 700);
    await p.evaluate(([lado, a, b]) => new Promise((res) => { const c = globalThis.__iwer.controllers[lado]; const t = performance.now(); const paso = () => { const k = Math.min(1, (performance.now() - t) / 200); c.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); if (k < 1) requestAnimationFrame(paso); else setTimeout(res, 150); }; paso(); }),
      ["right", { x: c0(h).x, y: c0(h).y + 0.35, z: c0(h).z + 0.15 }, { x: c0(h).x, y: c0(h).y + 0.0, z: c0(h).z - 0.55 }]);
    await esp(p, 500);
    lanzado = (await fase(p)) !== "nada";
  }
  res.faseTrasGolpe = await fase(p);
  afirma(lanzado, "a flick of the hand forward casts (no trigger pulled)", res.faseTrasGolpe);
  const e2 = await leer(p); res.lanzada = e2;
  afirma(!!e2.linea?.visible, "the line is drawn", e2.linea);
  afirma(!!e2.linea && !!e2.cana && dist(e2.linea.desde, e2.cana) > 0.5 && dist(e2.linea.desde, e2.cana) < 2.3, "the line leaves from the rod's tip (about 2 m from its handle), not from the hand", { desde: e2.linea?.desde, cana: e2.cana });
  res.instruccion = await texto(p);
  // 3. reel with a closed hand: in the fight the trigger (= closed) reels, open lets go; wait for the bite
  const b0 = await p.evaluate(() => new Promise((res) => { const t = Date.now(); const id = setInterval(() => { const f = globalThis.__numinia.pesca.estado().fase; if (f === "picada" || f === "pelea" || Date.now() - t > 25000) { clearInterval(id); res(f); } }, 100); }));
  res.fase = b0;
  if (b0 === "picada" || b0 === "pelea") {
    await disparador(p, "right", 1); await esp(p, 500);
    afirma(await p.evaluate(() => globalThis.__numinia.pesca.estado().recogiendo === true), "a closed hand reels", await p.evaluate(() => globalThis.__numinia.pesca.estado()));
    await disparador(p, "right", 0); await esp(p, 400);
    afirma(await p.evaluate(() => globalThis.__numinia.pesca.estado().recogiendo === false), "an open hand lets the line go");
  } else afirma(false, "a fish bit within 25 s", b0);
  // 5/6. leave: the labelled button by the hand brings the table back
  const btn = await p.evaluate(() => { const sc = globalThis.__numinia.view.scene, o = sc.getObjectByName("recoger"); if (!o) return null; const w = o.position.clone().setFromMatrixPosition(o.matrixWorld); return { x: w.x, y: w.y, z: w.z, rotulo: !!sc.getObjectByName("recoger-rotulo") }; });
  res.boton = btn; afirma(!!btn?.rotulo, "the back-to-table button carries its words", btn);
  if (btn) {
    const botonAhora = () => p.evaluate(() => { const o = globalThis.__numinia.view.scene.getObjectByName("recoger"); const w = o.position.clone().setFromMatrixPosition(o.matrixWorld); return { x: w.x, y: w.y, z: w.z, v: o.visible, parent: o.parent?.name }; });
    await poner("left", { x: btn.x + 0.25, y: btn.y, z: btn.z }); await esp(p, 200);
    for (let k = 0; k < 4; k++) { const b = await botonAhora(); res.botonAhora = b; await poner("left", b); await esp(p, 120); }
    await disparador(p, "left", 1); await esp(p, 300);
    const b2 = await botonAhora(); await poner("left", { x: b2.x + 0.3, y: b2.y, z: b2.z }); await disparador(p, "left", 0); await esp(p, 600);
    afirma(await esperar(p, () => !!document.querySelector("#mesa-ar-controles") && globalThis.__numinia.pesca.ar().activo === false, null, 8000), "a hand on the button puts the pond away and the table is back");
  }
  await p.evaluate(() => globalThis.__numinia.view.ar.exit()).catch(() => {});
  await ctx.close();
} catch (e) { errors.push("pesca-ar: " + String(e?.message ?? e).slice(0, 300)); }
await browser.close();
const logs = procs.map(({ nombre, log }) => ({ nombre, cola: log().split("\n").filter((l) => /error|Error|ERR/.test(l)).slice(-3) })).filter((x) => x.cola.length);
for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* left in TMPDIR */ }
const ok = fallos.length === 0 && errors.length === 0;
console.log(JSON.stringify({ ...res, fallos, errors, logs }, null, 1));
console.log(ok ? "E2E PESCA AR OK" : "E2E PESCA AR FALLA");
process.exit(ok ? 0 : 1);

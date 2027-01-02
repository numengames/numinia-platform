// e2e leg: the AR table is the ONLY entrance (#ar): one press of the AR button goes straight into the table, with no dialog between.
// IWER plays a Quest 3 with a FLOOR hit-test. Checks: no #elegir-mesa-ar dialog, no #pesca-ar button; #mesa-ar-controles offers
// Pesca, Dardos and Mundo; choosing Pesca and confirming the floor makes the SERVER confirm a private pond (pesca.ar().activo + sitio);
// «Recoger» takes it back (server: activo false) and the table is offered again; «Mundo» opens the world miniature (no pond left).
// Own world (the QA range template, capsules on) on own ports. Env: E2E_SERVER_PORT / E2E_VITE_PORT (8894 / 5284), SHOTS=<dir>. Exit 0 = right.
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
const SP = Number(process.env.E2E_SERVER_PORT ?? 8894), VP = Number(process.env.E2E_VITE_PORT ?? 5284);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-mesa-ar-"));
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
const esperar = async (p, fn, arg, ms = 15000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const RE = { pesca: "^(Pesca|Fishing)$", dardos: "^(Dardos|Darts)$", mundo: "^(Mundo|World)", recoger: "^(Recoger|Pack up)$", colocar: "^(Colocar|Place)$" };
// the table's buttons by their text, read in the page
const botones = (p) => p.evaluate(() => [...document.querySelectorAll("#mesa-ar-controles button")].map((b) => b.textContent.trim()));
const pulsar = (p, re) => p.evaluate((re) => { const b = [...document.querySelectorAll("#mesa-ar-controles button")].find((b) => new RegExp(re, "i").test(b.textContent.trim())); if (!b) return false; b.click(); return true; }, re);
const estanque = (p) => p.evaluate(() => { const a = globalThis.__numinia.pesca.ar(); return { disponible: a.disponible, activo: a.activo, sitio: a.sitio, radio: a.radio }; });

try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  // a FLOOR hit-test: the matrix' y axis (normal) is up, 1.6 m below the head and 1.2 m ahead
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
  afirma(await esperar(p, () => globalThis.__numinia.pesca.ar().disponible, null, 20000), "server offers the private pond (pesca.ar().disponible)", await estanque(p));
  if (await esperar(p, () => !!document.getElementById("elegir-avatar-entrar"), null, 4000)) { await p.evaluate(() => document.getElementById("elegir-avatar-entrar").click()); await esperar(p, () => !document.querySelector("dialog[open]"), null, 5000); } // first-visit avatar chooser
  res.antes = { botonPescaAr: !!(await p.$("#pesca-ar")), ar: await p.evaluate(() => globalThis.__numinia.view.ar.state) };
  afirma(!res.antes.botonPescaAr, "there is no #pesca-ar button");

  // ONE press on #ar → straight into the table
  await esperar(p, () => { const b = document.getElementById("ar"); return b && b.getAttribute("aria-disabled") !== "true"; }, null, 20000);
  await p.locator("#ar").click({ timeout: 12000 });
  const hay = await esperar(p, () => !!document.querySelector("#mesa-ar-controles"), null, 20000);
  res.dialogo = await p.evaluate(() => ({ elegir: !!document.getElementById("elegir-mesa-ar"), elegirAr: !!document.getElementById("elegir-ar"), dialogosAbiertos: [...document.querySelectorAll("dialog[open]")].map((d) => d.id) }));
  afirma(hay, "#mesa-ar-controles appears after pressing #ar", { botones: await p.evaluate(() => document.getElementById("ar")?.textContent), dialogo: res.dialogo, ar: await p.evaluate(() => globalThis.__numinia.view.ar.state) });
  afirma(!res.dialogo.elegir && res.dialogo.dialogosAbiertos.length === 0, "no dialog between #ar and the table", res.dialogo);
  await esperar(p, () => globalThis.__numinia.view.ar.jugando, null, 20000);
  res.sesion = await p.evaluate(() => ({ estado: globalThis.__numinia.view.ar.state, jugando: globalThis.__numinia.view.ar.jugando }));
  afirma(res.sesion.jugando, "the AR session runs the table", res.sesion);
  const dibujadas = () => {
    const { scene, renderer } = globalThis.__numinia.view;
    const ojos = renderer.xr.getCamera().cameras;
    return ["estanque", "diana", "mundo"].every(tipo => {
      const m = scene.getObjectByName(`pieza-${tipo}`)?.getObjectByName("pildora");
      if (!m?.isMesh || !m.material.visible || !ojos.length) return false;
      for (let a = m; a; a = a.parent) if (!a.visible) return false;
      return ojos.some(ojo => {
        const p = m.position.clone().setFromMatrixPosition(m.matrixWorld).project(ojo);
        return m.layers.test(ojo.layers) && Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1;
      });
    });
  };
  afirma(await esperar(p, dibujadas, null, 5000), "three visible capsules inside the XR camera frustum");
  res.mesaDesdeOjos = await p.evaluate(() => {
    const { scene, renderer } = globalThis.__numinia.view;
    const mesa = scene.getObjectByName("ar-mesa-vista").children.find(o => !o.name.startsWith("pieza-"));
    const ojos = renderer.xr.getCamera().cameras;
    const centro = mesa.position.clone().set(0, 0, 0);
    for (const ojo of ojos) centro.add(mesa.position.clone().setFromMatrixPosition(ojo.matrixWorld));
    return mesa.position.clone().sub(centro.divideScalar(ojos.length)).toArray();
  });
  afirma(res.mesaDesdeOjos.every((n, i) => Math.abs(n - [0.15, -0.68, -0.6][i]) < 0.01), "same offset from the eyes as the darts table", res.mesaDesdeOjos);
  // The flat screenshot only shows the overlay. Verify actual draw callbacks from the XR pass.
  res.dibujadas = await p.evaluate(() => new Promise(resolve => {
    const { scene, renderer } = globalThis.__numinia.view;
    const vistas = new Set();
    const timer = setTimeout(() => resolve([...vistas]), 5000);
    for (const tipo of ["estanque", "diana", "mundo"]) {
      const m = scene.getObjectByName(`pieza-${tipo}`)?.getObjectByName("pildora");
      if (!m) continue;
      const anterior = m.onAfterRender;
      m.onAfterRender = function (...args) {
        anterior.apply(this, args);
        if (!renderer.xr.isPresenting) return;
        m.onAfterRender = anterior;
        vistas.add(tipo);
        if (vistas.size === 3) { clearTimeout(timer); resolve([...vistas]); }
      };
    }
  }));
  afirma(res.dibujadas.length === 3, "XR rendered each capsule mesh", res.dibujadas);
  afirma(await esperar(p, () => !document.getElementById("barra-arriba").getClientRects().length && document.querySelector("#mesa-ar-controles button")?.getClientRects().length, null, 5000), "AR hides the world toolbar and keeps its own controls");
  res.botonesMesa = await botones(p);
  const re = (k) => new RegExp(RE[k], "i");
  for (const k of ["pesca", "dardos", "mundo"]) afirma(res.botonesMesa.some((t) => re(k).test(t)), `#mesa-ar-controles has «${k}»`, res.botonesMesa);
  afirma(!(await p.$("#pesca-ar")), "still no #pesca-ar inside AR");
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mesa-ar-controles.png` });

  // choose Pesca, confirm the floor → the server confirms a private pond
  res.eligePesca = await pulsar(p, RE.pesca);
  afirma(res.eligePesca, "pressed «Pesca»");
  await p.waitForTimeout(600);
  res.tras = await botones(p);
  res.radioPrevio = await p.evaluate(() => globalThis.__numinia.view.scene.getObjectByName("huella-ar")?.scale.x);
  res.colocar = await pulsar(p, RE.colocar);
  afirma(res.colocar, "pressed «Colocar» (confirm the floor spot)", res.tras);
  const abierto = await esperar(p, () => { const a = globalThis.__numinia.pesca.ar(); return a.activo && !!a.sitio; }, null, 15000);
  res.estanque = await estanque(p);
  res.radioAgua = await p.evaluate(() => globalThis.__numinia.view.scene.getObjectByName("agua-estanque-ar")?.geometry.parameters.radius);
  afirma(res.radioPrevio === 0.4 && res.radioAgua === res.radioPrevio, "unbounded floor: preview and pond both measure 80 cm across", [res.radioPrevio, res.radioAgua]);
  afirma(abierto, "server confirms the private pond (activo + sitio)", { estanque: res.estanque, botones: await botones(p), aviso: await p.evaluate(() => document.querySelector("#mesa-ar-controles [role=status]")?.textContent) });
  res.dentro = await botones(p);
  afirma(res.dentro.some((t) => re("recoger").test(t)), "while fishing the panel offers «Recoger»", res.dentro);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mesa-ar-pesca.png` });

  // pack up → the private pond is taken back and the table is offered again
  res.recoge = await pulsar(p, RE.recoger);
  afirma(res.recoge, "pressed «Recoger»");
  const cerrado = await esperar(p, () => !globalThis.__numinia.pesca.ar().activo, null, 10000);
  res.cerrado = await estanque(p);
  afirma(cerrado, "server closes the private pond after «Recoger»", res.cerrado);
  afirma(await esperar(p, dibujadas, null, 5000), "all three capsules return to the visible scene");
  res.trasRecoger = await botones(p);
  afirma(res.trasRecoger.some((t) => re("pesca").test(t)) && res.trasRecoger.some((t) => re("mundo").test(t)), "the table is offered again after «Recoger»", res.trasRecoger);

  // the miniature: choose «Mundo», confirm the floor → same table session (no new one), «Recoger» offers «Recoger»; no private pond
  res.mundo = await pulsar(p, RE.mundo);
  afirma(res.mundo, "pressed «Mundo»", res.trasRecoger);
  await p.waitForTimeout(500);
  res.colocarMundo = await pulsar(p, RE.colocar);
  const abierta = await esperar(p, () => [...document.querySelectorAll("#mesa-ar-controles button")].some((b) => /^(Recoger|Pack up)$/i.test(b.textContent.trim())), null, 8000);
  res.miniatura = { botones: await botones(p), ar: await p.evaluate(() => ({ estado: globalThis.__numinia.view.ar.state, jugando: globalThis.__numinia.view.ar.jugando })), estanque: await estanque(p), aviso: await p.evaluate(() => document.querySelector("#mesa-ar-controles [role=status]")?.textContent) };
  afirma(abierta && res.miniatura.ar.jugando && !res.miniatura.estanque.activo, "«Mundo» + «Colocar» opens the miniature inside the same session (panel offers «Recoger», no pond)", res.miniatura);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mesa-ar-mundo.png` });
  if (abierta) {
    await pulsar(p, RE.recoger);
    res.trasMundo = await botones(p);
    afirma(await esperar(p, () => [...document.querySelectorAll("#mesa-ar-controles button")].some((b) => /^(Pesca|Fishing)$/i.test(b.textContent.trim())), null, 5000), "«Recoger» on the miniature returns to the table", res.trasMundo);
  }
  await p.evaluate(() => globalThis.__numinia.view.ar.exit()).catch(() => {});
  afirma(await esperar(p, () => !document.getElementById("mesa-ar-controles") && document.getElementById("ar").getClientRects().length, null, 5000), "leaving AR restores the world controls");
  await ctx.close();
} catch (e) { errors.push("mesa-ar: " + String(e?.message ?? e).slice(0, 300)); }
await browser.close();
const logs = procs.map(({ nombre, log }) => ({ nombre, cola: log().split("\n").filter((l) => /error|Error|ERR/.test(l)).slice(-3) })).filter((x) => x.cola.length);
for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* left in TMPDIR */ }
const ok = fallos.length === 0 && errors.length === 0;
console.log(JSON.stringify({ ...res, fallos, errors, logs }, null, 1));
console.log(ok ? "E2E MESA AR OK" : "E2E MESA AR FALLA");
process.exit(ok ? 0 : 1);

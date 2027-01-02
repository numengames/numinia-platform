// e2e leg (TRE1, QA 2026-12-09 «I'd like to climb … I ended up inside the block»): climbing a flagged face, in the page, on a phone and in a headset.
// Starts its OWN server and page (E2E_TREPAR_SERVER_PORT / E2E_TREPAR_VITE_PORT, default 8952 / 5352) on a throwaway world: entorno/trepar.json switches
// the piece on, datos/objetos.jsonl has one climbable block (3 m high, north of the spawn) and one plain block of the same size beside it. Nothing of the
// house's worlds is touched. Judges:
//   1. DESKTOP: hold W against the flagged face: the avatar goes up it and stands on the top (y 3, over the block), the page's own prediction agrees with
//      the server; a plain block beside it is a wall (never leaves the ground); nobody ever ends inside a block while walking, running and jumping at both.
//   2. PHONE (touch page): the «Climb» button exists, is held with a pointer, and climbs; letting go at once stops the climb (falls back).
//   3. HEADSET (emulated Quest 3): the grip held with the left stick up climbs the face and tops out; no VR hand is needed for the other two inputs.
// Heights are judged, never speeds over the wall clock (a loaded machine stretches frames). Env: SHOTS=<folder>, CHROME. Prints JSON; exit 0 only if right.
import { createRequire } from "node:module";
import { existsSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { objetos } from "../../features/objetos/feature.ts";
import { crearArrancar, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_TREPAR_SERVER_PORT ?? 8952), VP = Number(process.env.E2E_TREPAR_VITE_PORT ?? 5352);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

// ---- the throwaway world ----
const BLOQUE = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588"; // features/objetos/biblioteca.json «Bloque» (CC0)
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-trepar-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: -3.4, radio: 0.1 } }, null, 2));
writeFileSync(join(entorno, "trepar.json"), JSON.stringify({ schema: "numinia-engine/trepar@1", activa: true }, null, 2));
const bloque = (nombre, x0, x1, trepable) => ({
  modelo: BLOQUE, x: (x0 + x1) / 2, y: 1.5, z: -6, rx: 0, ry: 0, rz: 0, sx: x1 - x0, sy: 3, sz: 4, nombre, decorado: false, fijado: true, animar: false, tipo: "modelo", ext: "glb", oculto: false, volumen: 1,
  solido: true, colision: "caja", bx0: x0, by0: 0, bz0: -8, bx1: x1, by1: 3, bz1: -4, alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "", trepable,
});
const linea = (key, value) => JSON.stringify({ t: "2026-12-09T00:00:00.000Z", v: objetos.version, op: "s", key, value });
writeFileSync(join(datos, "objetos.jsonl"), [linea("c1", bloque("Climbable block", -3, 3, true)), linea("c2", bloque("Plain block", 6, 12, false))].join("\n") + "\n");

const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], out = { errors, fallos };
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const dentro = (p) => (p.x > -3 && p.x < 3 && p.z > -8 && p.z < -4 && p.y > 0.05 && p.y < 2.95) || (p.x > 6 && p.x < 12 && p.z > -8 && p.z < -4 && p.y > 0.05 && p.y < 2.95);
const nuevaPagina = async (opts = {}, vr = false) => {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 }, ...opts });
  if (vr) await ctx.addInitScript(IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;`);
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => errors.push(String(e)));
  pg.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await pg.goto(BASE);
  await pg.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  await pg.waitForFunction(() => globalThis.__numinia.session.features.stateOf("trepar").size > 0, null, { timeout: 15000 }); // the switch has arrived
  return pg;
};
const yo = (pg) => pg.evaluate(() => { const p = globalThis.__numinia.session.selfPosition(0); return { x: p.x, y: p.y, z: p.z }; });
const predicho = (pg) => pg.evaluate(() => { const p = globalThis.__numinia.session.predicho(); return { x: p.x, y: p.y, z: p.z }; });
/** Put the avatar back in front of the climbable face (the server moves it, as the people list's teleport does). */
const alPie = async (pg, x = 0, z = -3.4) => {
  await pg.evaluate(([x, z]) => globalThis.__numinia.viajar.irAPunto(x, z), [x, z]);
  for (let i = 0; i < 40; i++) { const s = await pg.evaluate(() => globalThis.__numinia.session.selfPosition(1)); if (Math.abs(s.x - x) < 0.5 && Math.abs(s.z - z) < 0.5 && s.grounded) break; await sleep(250); }
  await sleep(400);
};
let ok = false;
try {
  // ── 1. desktop ──
  {
    const a = await nuevaPagina();
    const o = await nuevaPagina({ viewport: { width: 160, height: 120 } }); // TRE2: a second window that only watches (small: it must not starve the first one)
    await a.mouse.click(450, 320);
    await alPie(a);
    const antes = await yo(a);
    let maxY = 0, metido = false, yoTrepa = false, otroTrepa = false, clipVisto = null;
    // TRE2: each window records, inside the page (a poll from here is too slow for a 2 s climb), every frame a body is drawn climbing
    const grabar = (pg) => pg.evaluate(() => {
      const r = globalThis.__trepando = { yo: 0, otro: 0, clips: [], clipsYo: [], cuadros: 0, yRemoto: 0 };
      const mirar = () => {
        r.cuadros++;
        for (const q of globalThis.__numinia.session.remotePositions()) r.yRemoto = Math.max(r.yRemoto, q.y);
        for (const e of globalThis.__numinia.view.avatares().lista) if (e.trepando) { r[e.id === "yo" ? "yo" : "otro"]++; const cl = e.id === "yo" ? r.clipsYo : r.clips; if (!cl.includes(e.clip)) cl.push(e.clip); }
        requestAnimationFrame(mirar);
      };
      mirar();
    });
    await grabar(a); await grabar(o);
    const c0 = await o.evaluate(() => globalThis.__trepando.cuadros), ca0 = await a.evaluate(() => globalThis.__trepando.cuadros), t0 = Date.now();
    await a.keyboard.down("KeyW");
    for (const t = Date.now(); Date.now() - t < 12000; ) {
      const p = await yo(a); maxY = Math.max(maxY, p.y); if (dentro(p)) metido = true; if (p.y > 2.95 && p.z < -4.2) break;
      await sleep(50);
    }
    await sleep(300);
    const cima = await yo(a), pred = await predicho(a);
    await a.keyboard.up("KeyW");
    // what the windows recorded is read AFTER the key is up: the watching window is slow, and the avatar must not keep walking over the top meanwhile
    const fpsOtra = ((await o.evaluate(() => globalThis.__trepando.cuadros)) - c0) / ((Date.now() - t0) / 1000);
    const vistoA = await a.evaluate(() => globalThis.__trepando), fpsMia = (vistoA.cuadros - ca0) / ((Date.now() - t0) / 1000), vistoO = await o.evaluate(() => globalThis.__trepando);
    yoTrepa = vistoA.yo > 0; otroTrepa = vistoO.otro > 0; clipVisto = vistoO.clips;
    out.escritorio = { antes, cima, predicho: pred, alturaMax: r2(maxY), metido, trepandoVisto: { enMiVentana: yoTrepa, enOtraVentana: otroTrepa, clipsEnLaOtra: clipVisto, clipsEnMiVentana: vistoA.clipsYo, muestrasMias: vistoA.yo, muestrasEnLaOtra: vistoO.otro, fpsEnMiVentana: r2(fpsMia), fpsEnLaOtra: r2(fpsOtra), alturaMaxVistaEnLaOtra: r2(vistoO.yRemoto) } };
    // the second window is judged only if it kept up (6 frames a second or more): on a machine loaded so far that it draws one frame a second it sees a 2 s climb in two jumps, which no page
    // could read as a climb; then the leg says so instead of passing or failing on it (the same detector runs on the first window's own body, and test/trepar-pose.test.ts feeds it slow remote frames)
    if (fpsOtra >= 6) afirma(otroTrepa, "TRE2: a second window sees the avatar climbing (the body is drawn on the face)", out.escritorio);
    else out.escritorio.otraVentanaNoJuzgada = `drew ${r2(fpsOtra)} frames a second`;
    if (fpsMia >= 6) afirma(yoTrepa, "TRE2: the climber's own window draws the body climbing", out.escritorio);
    else out.escritorio.miVentanaNoJuzgada = `drew ${r2(fpsMia)} frames a second`;
    afirma(cima.y > 2.95 && cima.z < -4 && cima.z > -8, "W against the flagged face: the avatar tops out and stands over the block", out.escritorio);
    afirma(Math.abs(pred.y - cima.y) < 0.1 && Math.hypot(pred.x - cima.x, pred.z - cima.z) < 0.3, "the page's prediction lands where the server puts the avatar", out.escritorio);
    afirma(!metido, "never inside the block on the way up", out.escritorio);
    // a plain block of the same height is a wall: running at it never lifts the avatar and never ends inside it
    await a.keyboard.down("KeyS"); await sleep(1500); await a.keyboard.up("KeyS"); // back off the top of the first block
    for (let i = 0; i < 60; i++) { const s = await a.evaluate(() => globalThis.__numinia.session.selfPosition(1)); if (s.grounded && s.y < 0.1) break; await sleep(100); }
    await a.keyboard.down("KeyD"); // strafe east along the faces to the plain block
    for (const t0 = Date.now(); Date.now() - t0 < 10000 && (await yo(a)).x < 8.8; ) await sleep(40);
    await a.keyboard.up("KeyD"); await sleep(300);
    afirma(Math.abs((await yo(a)).x - 9) < 1.5, "in front of the plain block", await yo(a));
    let alto2 = 0, metido2 = false;
    await a.keyboard.down("Shift"); await a.keyboard.down("KeyW");
    for (let i = 0; i < 40; i++) { const p = await yo(a); alto2 = Math.max(alto2, p.y); if (dentro(p)) metido2 = true; await sleep(60); }
    await a.keyboard.up("KeyW"); await a.keyboard.up("Shift");
    out.liso = { alturaMax: r2(alto2), metido: metido2, final: await yo(a) };
    afirma(alto2 < 0.05 && !metido2, "a plain block is a wall: pushing at it never lifts the avatar and never ends inside it", out.liso);
    // jumping and the dash against both blocks, for a while: whatever happens, never inside a block (the «stuck inside the square» of the QA)
    let metido3 = false;
    for (const x of [9, 0]) {
      await a.keyboard.down("KeyS"); await sleep(900); await a.keyboard.up("KeyS"); // free of the face
      await a.keyboard.down(x === 9 ? "KeyD" : "KeyA");
      for (const t0 = Date.now(); Date.now() - t0 < 6000 && (x === 9 ? (await yo(a)).x < 8.8 : (await yo(a)).x > 0.2); ) await sleep(40);
      await a.keyboard.up(x === 9 ? "KeyD" : "KeyA");
      await a.keyboard.down("KeyW");
      for (let i = 0; i < 30; i++) { const p = await yo(a); if (dentro(p)) metido3 = true; if (i % 6 === 2) await a.keyboard.press("Space"); if (i % 9 === 4) await a.keyboard.press("KeyT"); await sleep(60); }
      await a.keyboard.up("KeyW");
    }
    out.saltos = { metido: metido3 };
    afirma(!metido3, "walking, jumping and dashing at both blocks never ends inside one", out.saltos);
    await a.context().close(); await o.context().close();
  }
  // ── 2. phone ──
  {
    const m = await nuevaPagina({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    const hay = await m.evaluate(() => { const b = document.getElementById("trepar"); return b ? { oculto: b.hidden, texto: b.textContent } : null; });
    out.movil = { boton: hay };
    afirma(!!hay && !hay.oculto, "the phone shows the Climb button while the world has climbing on", out.movil);
    await alPie(m, 0, -3.55); // touching the face: the button alone climbs a face the body touches
    await m.evaluate(() => globalThis.__numinia.session.features.stateOf("trepar").size); // keep the page awake
    await m.dispatchEvent("#trepar", "pointerdown");
    // the button alone climbs (no joystick): the simulation lifts the body at the face
    let max = 0;
    for (const t = Date.now(); Date.now() - t < 6000; ) { const p = await yo(m); max = Math.max(max, p.y); if (max > 1.2) break; await sleep(50); }
    await m.dispatchEvent("#trepar", "pointerup");
    out.movil.alturaConBoton = r2(max);
    afirma(max > 1.2, "holding the phone's Climb button lifts the avatar up the face", out.movil);
    for (let i = 0; i < 80; i++) { if ((await yo(m)).y < 0.05) break; await sleep(100); }
    out.movil.despuesDeSoltar = await yo(m);
    afirma(out.movil.despuesDeSoltar.y < 0.1, "letting go drops it back to the ground", out.movil);
    await m.context().close();
  }
  // ── 3. headset ──
  {
    const v = await nuevaPagina({}, true);
    await v.waitForFunction(() => getComputedStyle(document.getElementById("vr")).display !== "none", null, { timeout: 8000 });
    await v.waitForFunction(() => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, { timeout: 15000 }).catch(() => {});
    await v.evaluate(() => document.getElementById("vr").click());
    await v.waitForFunction(() => globalThis.__numinia.view.vr.active, null, { timeout: 15000 });
    await sleep(1200);
    await alPie(v);
    const boton = (lado, id, val) => v.evaluate(([l, i, x]) => globalThis.__iwer.controllers[l].updateButtonValue(i, x), [lado, id, val]);
    const palanca = (lado, x, y) => v.evaluate(([l, x, y]) => globalThis.__iwer.controllers[l].updateAxes("thumbstick", x, y), [lado, x, y]);
    await palanca("left", 0, -0.6); // forward, at the face
    await sleep(700);
    const sinAgarre = await yo(v);
    await boton("left", "squeeze", 1);
    let max = 0, metido = false;
    for (const t = Date.now(); Date.now() - t < 12000; ) { const p = await yo(v); max = Math.max(max, p.y); if (dentro(p)) metido = true; if (p.y > 2.95) break; await sleep(60); }
    const cima = await yo(v);
    await boton("left", "squeeze", 0); await palanca("left", 0, 0);
    out.gafas = { sinAgarre, cima, alturaMax: r2(max), metido, agarre: await v.evaluate(() => globalThis.__numinia.view.vr.agarre()) };
    afirma(sinAgarre.y < 0.1, "the stick alone against the face does not climb it in the headset (the grip is the hold)", out.gafas);
    afirma(max > 2.95, "grip held + stick forward climbs the face and tops out", out.gafas);
    afirma(!metido, "never inside the block in the headset", out.gafas);
    await v.context().close();
  }
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e).slice(0, 600);
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").slice(-12);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) p.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

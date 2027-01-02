// e2e leg (VRA1, headset controls): the controls a person in a headset had no way to use, with an emulated headset (IWER, MIT) in a world where
// everyone may fly (`vuelo: "todos"`). Judges, per step:
//   1. the page's gates: the server's catalog lists `impulso` and `gestos` (the wrist menu and the dash read it);
//   2. «Y» (left) opens the wrist menu; with it open, a click of the left stick does NOT dash (the click belongs to the menu);
//   3. «Gente» ends with the «Gestos» row; its button opens the view; the view lists the wheel's own favourites (1 to 8) and «Hacer» on the first one
//      makes that gesture for real: the server's snapshot shows it on your avatar, and the menu steps aside;
//   4. the dash: a click of the LEFT stick and, after its recharge, of the RIGHT stick each carry the avatar metres away (the server moves it);
//   5. flying (`/volar`): the right stick up climbs and down descends, let go it holds its height; the snap turn keeps left/right.
// Distances and flags are judged, never speeds (a loaded machine stretches frames). Starts its own server and page. Env: CHROME, PW_CORE,
// E2E_SERVER_PORT (8962), E2E_VITE_PORT (5362), CANVAS=<dir> (also writes the «Gestos» view's canvas there). Exit 0 = right. Not a headset: the emulator presses buttons, it cannot say how it feels.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
const PW = process.env.PW_CORE ?? REPO + "/node_modules/playwright-core";
const CHROME = resolveChrome();
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(REPO + "/node_modules/iwer/build/iwer.min.js", "utf8");
const SP = Number(process.env.E2E_SERVER_PORT ?? 8962), VP = Number(process.env.E2E_VITE_PORT ?? 5362), DIR = `${process.env.TMPDIR ?? tmpdir()}/vr-mandos-${process.pid}`;
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR + "/entorno", { recursive: true }); mkdirSync(DIR + "/datos", { recursive: true });
writeFileSync(DIR + "/entorno/entorno.json", JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 }, vuelo: "todos" }));
const run = (cmd, args, env) => spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore", detached: true });
const srv = run("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: DIR + "/entorno", DATOS_DIR: DIR + "/datos" });
const vite = run("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
const kill = () => { for (const p of [srv, vite]) try { process.kill(-p.pid); } catch { /* gone */ } rmSync(DIR, { recursive: true, force: true }); };
for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${SP}/status`)).ok && (await fetch(`http://127.0.0.1:${VP}/`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }

const out = {}, fallos = [], errs = [];
const t0 = Date.now();
const afirma = (ok, que, dato) => { console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s] ${ok ? "ok" : "FALLA"} ${que}`); if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
  await ctx.addInitScript(IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;`);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("crash", () => errs.push("page crash"));
  const ctl = (code, arg) => p.evaluate(code, arg);
  const esperar = (fn, arg, ms = 8000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  const yo = () => ctl(() => globalThis.__numinia.session.selfPosition(1));
  const palanca = (lado, x, y) => ctl(([l, x, y]) => globalThis.__iwer.controllers[l].updateAxes("thumbstick", x, y), [lado, x, y]);
  const boton = (lado, id, v) => ctl(([l, id, v]) => globalThis.__iwer.controllers[l].updateButtonValue(id, v), [lado, id, v]);
  const pulsar = async (lado, id) => { await boton(lado, id, 1); await sleep(160); await boton(lado, id, 0); await sleep(120); }; // a press: down, a few frames, up
  const lejos = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

  await p.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`);
  await esperar(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who && !!globalThis.__numinia.ajustes, null, 60000);
  await esperar(() => getComputedStyle(document.getElementById("vr")).display !== "none", null, 8000);
  await esperar(() => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, 15000);
  await ctl(() => document.getElementById("vr").click());
  afirma(await esperar(() => globalThis.__numinia.view.vr.active, null, 15000), "the headset session starts");
  afirma(await esperar(() => !!globalThis.__iwer.position && !!globalThis.__iwer.controllers.left && !!globalThis.__iwer.controllers.right && globalThis.__numinia.view.manos.estado().izq?.tipo === "mando" && globalThis.__numinia.view.manos.estado().der?.tipo === "mando", null, 20000), "both controllers are there");
  await sleep(1200);
  await ctl(() => { globalThis.__numinia.ajustes.set("controles.giroVR", 30); });

  // ── 1. the page's gates: the catalog lists the pieces ──
  const piezas = await ctl(() => (globalThis.__numinia.session.features.catalog?.features ?? []).map((f) => f.id));
  afirma(piezas.includes("impulso") && piezas.includes("gestos"), "the catalog lists the dash and the gestures", { piezas });
  const tabla = await ctl(() => globalThis.__numinia.menuVR?.mandos?.().map((m) => m.id) ?? null);
  out.tabla = tabla; // the lazy menu hands the control scheme out once it has landed (it lands on entering VR)

  // ── 2. «Y» opens the wrist menu; with it open a stick click does not dash ──
  await pulsar("left", "y-button");
  afirma(await esperar(() => globalThis.__numinia.view.vr.menu.abierto, null, 5000), "Y (left) opens the wrist menu");
  const antes0 = await yo();
  await pulsar("left", "thumbstick"); await sleep(1500);
  const despues0 = await yo();
  out.conMenu = { metros: r2(lejos(antes0, despues0)) };
  afirma(lejos(antes0, despues0) < 0.3, "with the menu open a stick click does not dash", out.conMenu);

  // ── 3. «Gente» ends with «Gestos»; its view lists the wheel's favourites; «Hacer» makes the gesture ──
  await ctl(() => globalThis.__numinia.view.vr.menu.pulsar(10 + 1)); // «Gente»
  afirma(await esperar(() => globalThis.__numinia.view.vr.menu.vista === "gente", null, 5000), "the panel shows «Gente»");
  await ctl(() => globalThis.__numinia.view.vr.menu.pintar()); await sleep(300);
  const gente = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  const iGestos = gente.filasBotones.findIndex((t) => t === "Gestos");
  out.gente = { filas: gente.filas, filasBotones: gente.filasBotones };
  afirma(iGestos >= 0 && gente.filas.at(-1) === "Gestos", "the last row of «Gente» is «Gestos»", out.gente);
  await ctl((i) => globalThis.__numinia.view.vr.menu.pulsar(100 + i), iGestos);
  afirma(await esperar(() => globalThis.__numinia.view.vr.menu.vista === "gestos", null, 5000), "its button opens the «Gestos» view");
  await ctl(() => globalThis.__numinia.view.vr.menu.pintar()); await sleep(300);
  const vista = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  const favoritos = await ctl(() => globalThis.__numinia.rueda.estado().favoritos.filter(Boolean));
  out.gestos = { filas: vista.filas, favoritos };
  if (process.env.CANVAS) { // the menu's own canvas as the headset would show it (CANVAS=<dir>: a headless picture, no headset)
    const url = await ctl(() => globalThis.__numinia.view.vr.menu.lienzo.toDataURL("image/png"));
    mkdirSync(process.env.CANVAS, { recursive: true }); writeFileSync(`${process.env.CANVAS}/vr-gestos.png`, Buffer.from(url.split(",")[1], "base64"));
  }
  afirma(vista.filas.length >= 1 && vista.filas.length <= 8 && vista.filas.length === favoritos.length, "the view lists the wheel's favourites, no more than eight", out.gestos);
  await ctl(() => globalThis.__numinia.view.vr.menu.pulsar(100)); // «Hacer» on the first favourite
  const primero = favoritos[0];
  afirma(await esperar(([id]) => globalThis.__numinia.view.avatares().lista.find((a) => a.id === "yo")?.movimiento === id, [primero], 8000), "«Hacer» makes the first favourite gesture (the server shows it on your avatar)", { primero });
  afirma(await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000), "the menu steps aside once the gesture went");
  await sleep(2500); // let it end and the dash's recharge start fresh

  // ── 4. the dash: the left stick's click, then (after the recharge) the right stick's ──
  for (const lado of ["left", "right"]) {
    const a = await yo();
    await pulsar(lado, "thumbstick");
    const fue = await esperar(([x, z]) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - x, s.z - z) > 1.5; }, [a.x, a.z], 8000);
    const b = await yo();
    out[`impulso_${lado}`] = { metros: r2(lejos(a, b)) };
    afirma(fue, `a click of the ${lado} stick is the dash: the avatar goes metres away`, out[`impulso_${lado}`]);
    await sleep(2800); // the recharge (2 s) and the avatar settles
  }

  // ── 5. flying: right stick up climbs, down descends, released it holds; the snap turn keeps left/right ──
  await ctl(() => globalThis.__numinia.chat.decir("/volar")); await sleep(1500);
  await ctl(() => document.activeElement?.blur?.());
  afirma(await ctl(() => globalThis.__numinia.session.volando()), "the server lets you fly (/volar)");
  const y0 = (await yo()).y;
  await palanca("right", 0, -1); await sleep(1400); const yArriba = (await yo()).y; await palanca("right", 0, 0); await sleep(500);
  const yAlto = (await yo()).y; await sleep(800); const yReposo = (await yo()).y;
  out.subir = { y0: r2(y0), tras1400ms: r2(yArriba), alSoltar: r2(yAlto), enReposo: r2(yReposo) };
  afirma(yArriba > y0 + 0.8, "right stick up climbs", out.subir);
  afirma(Math.abs(yReposo - yAlto) < 0.3, "let go, it holds its height", out.subir);
  await palanca("right", 0, 1); await sleep(1400); const yAbajo = (await yo()).y; await palanca("right", 0, 0); await sleep(500);
  out.bajar = { de: r2(yAlto), a: r2(yAbajo) };
  afirma(yAbajo < yAlto - 0.8, "right stick down descends", out.bajar);
  const g0 = await ctl(() => globalThis.__numinia.view.vr.yawDegrees);
  await palanca("right", 1, 0); await sleep(900); const g1 = await ctl(() => globalThis.__numinia.view.vr.yawDegrees); await palanca("right", 0, 0); await sleep(300);
  await palanca("right", -1, 0); await sleep(900); const g2 = await ctl(() => globalThis.__numinia.view.vr.yawDegrees); await palanca("right", 0, 0); await sleep(300);
  out.giro = { antes: g0, derecha: g1, izquierda: g2 };
  afirma(g1 - g0 === -30 && g2 - g1 === 30, "flying, the right stick's left/right is still the snap turn (30° a push)", out.giro);
  if (errs.length) afirma(false, "page errors", errs.join("; ").slice(0, 300));
} catch (e) { fallos.push({ que: "error", dato: e.message }); }
out.fallos = fallos; await browser.close().catch(() => {}); kill();
console.log(JSON.stringify(out, null, 1)); process.exit(fallos.length ? 1 : 0);

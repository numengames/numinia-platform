// e2e leg (VRL1, QA 2026-12-09 «moving in the headset»): VR locomotion with an emulated Quest 3 (IWER, MIT).
// Judges, per story step:
//   1. the LEFT stick walks in all 8 directions relative to where the HEAD looks (not the controller, not the rig): the avatar's
//      displacement is within 25° of the expected heading, for the head facing forward and turned 90° (controller turned the other way);
//   2. the RIGHT stick pushed up/down walks nobody and jumps nobody; sideways it snaps (one step per push, re-armed on release);
//   3. RUN = the stick held past 0.9 (after the dead zone) for 0.3 s: not before, not with a shorter push, kept until the push
//      falls under 0.7, and the thumbstick CLICK neither runs nor jumps (it belongs to the dash);
//   4. JUMP = A (right) or X (left); neither stick direction jumps;
//   5. COMFORT: standing still in the headset, the view (rig and eye) does not move while another person walks about the world,
//      and walking on flat ground the view's height does not bob.
// Speeds are logged, never judged over the wall clock (a loaded machine stretches frames); directions and flags are.
// Env: BASE (page with ?webgl2&server=), PW_CORE, CHROME. Prints JSON, exit 0 only if everything holds.
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?server=ws://127.0.0.1:8790";
const BASE = BASE0.includes("webgl2") ? BASE0 : BASE0.replace("?", "?webgl2&");
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(new URL("../../node_modules/iwer/build/iwer.min.js", import.meta.url), "utf8");
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], out = { errors, fallos };
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const deg = (r) => Math.round((r * 180) / Math.PI);

const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
await ctx.addInitScript(IWER + `;
  Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
  const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;`);
const p = await ctx.newPage();
p.on("pageerror", (e) => errors.push(String(e)));
p.on("crash", () => errors.push("page crash"));
p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
const ctl = (code, arg) => p.evaluate(code, arg);
const esperar = (fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms });
const yo = () => ctl(() => globalThis.__numinia.session.selfPosition(1));
const palanca = (lado, x, y) => ctl(([l, x, y]) => globalThis.__iwer.controllers[l].updateAxes("thumbstick", x, y), [lado, x, y]);
const boton = (lado, id, v) => ctl(([l, id, v]) => globalThis.__iwer.controllers[l].updateButtonValue(id, v), [lado, id, v]);
const cabeza = (grados) => ctl((g) => { const d = globalThis.__iwer, r = (g * Math.PI) / 180; d.quaternion.set(0, Math.sin(r / 2), 0, Math.cos(r / 2)); }, grados);
const mando = (lado, grados) => ctl(([l, g]) => { const r = (g * Math.PI) / 180; globalThis.__iwer.controllers[l].quaternion.set(0, Math.sin(r / 2), 0, Math.cos(r / 2)); }, [lado, grados]);
/** Where the head looks on the floor: the rig's yaw plus the headset's own yaw (radians, three.js: 0 faces -Z, + turns left). */
const yawCabeza = () => ctl(() => { const q = globalThis.__iwer.quaternion; return globalThis.__numinia.view.vr.rig.rotation.y + 2 * Math.atan2(q.y, q.w); });
const quieto = async () => { await palanca("left", 0, 0); await palanca("right", 0, 0); await sleep(500); };
/** Put an avatar at the middle of the test ground (the server moves it, as the teleport of the people list does), so no walk ends at the world's edge. */
const centro = async (pg, x = 4, z = 8) => {
  await pg.evaluate(([x, z]) => globalThis.__numinia.viajar.irAPunto(x, z), [x, z]);
  await pg.waitForFunction(([x, z]) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - x, s.z - z) < 0.6; }, [x, z], { timeout: 20000 }).catch(() => {});
  // the walk to the point finishes on its own: wait until the avatar stands still, or the stick's push is cancelled by it
  let ant = null;
  for (let i = 0; i < 40; i++) {
    const s = await pg.evaluate(() => globalThis.__numinia.session.selfPosition(1));
    if (ant && Math.hypot(s.x - ant.x, s.z - ant.z) < 0.01 && s.grounded) break;
    ant = s; await sleep(300);
  }
};

let ok = false;
try {
  await p.goto(BASE);
  await esperar(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who && !!globalThis.__numinia.ajustes, null, 30000);
  await esperar(() => getComputedStyle(document.getElementById("vr")).display !== "none", null, 8000);
  await esperar(() => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, 15000).catch(() => {});
  await ctl(() => document.getElementById("vr").click());
  await esperar(() => globalThis.__numinia.view.vr.active, null, 15000);
  await sleep(1200);
  // the condiciones bubble may stand in front: the leg is about walking, so let it be accepted if the world asks (never reached on the default world)
  await ctl(() => { globalThis.__numinia.ajustes.set("controles.giroVR", 30); globalThis.__numinia.ajustes.set("controles.velocidadVR", 100); });

  // ── 1. the left stick, 8 directions, head forward and head turned 90° with the left controller turned the other way ──
  out.direcciones = [];
  async function recorre(sx, sy, etiqueta) {
    for (let intento = 0; intento < 2; intento++) { if (await recorreUna(sx, sy, etiqueta, intento === 1)) return; }
  }
  async function recorreUna(sx, sy, etiqueta, ultima) {
    const mag = Math.hypot(sx, sy), emp = 0.6 / Math.max(mag, 1e-9);
    await centro(p);
    await palanca("left", sx * emp, sy * emp);
    await esperar(() => globalThis.__numinia.view.vr.axes().some((v) => v !== 0), null, 8000).catch(() => {});
    await sleep(300);
    const ejes = await ctl(() => globalThis.__numinia.view.vr.axes());
    const a = await yo(), yaw = await yawCabeza();
    await sleep(1200);
    const b = await yo();
    await quieto();
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    // the head's forward on the floor and its right; the stick: x right, y back (up = -1)
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
    const ex = fx * -sy * emp + rx * sx * emp, ez = fz * -sy * emp + rz * sx * emp;
    const ang = d > 0 ? Math.acos(Math.max(-1, Math.min(1, (dx * ex + dz * ez) / (d * Math.hypot(ex, ez))))) : Math.PI;
    const fila = { etiqueta, cabezaGrados: deg(yaw), metros: r2(d), errorGrados: deg(ang), eje: ejes.map(r2) };
    const bien = d > 0.25 && deg(ang) <= 25;
    if (!bien && !ultima) return false; // try once more from the middle of the ground
    out.direcciones.push(fila);
    afirma(d > 0.25, `stick ${etiqueta}: the avatar moves`, fila);
    afirma(deg(ang) <= 25, `stick ${etiqueta}: it goes where the head says`, fila);
    return true;
  }
  const OCHO = [["adelante", 0, -1], ["adelante-der", 1, -1], ["derecha", 1, 0], ["atras-der", 1, 1], ["atras", 0, 1], ["atras-izq", -1, 1], ["izquierda", -1, 0], ["adelante-izq", -1, -1]];
  await cabeza(0);
  for (const [n, x, y] of OCHO) await recorre(x, y, n);
  await cabeza(90); await mando("left", -90); await sleep(300);
  for (const [n, x, y] of OCHO.filter((o) => ["adelante", "derecha", "atras", "izquierda"].includes(o[0]))) await recorre(x, y, `cabeza90 ${n}`);
  await cabeza(0); await mando("left", 0); await sleep(300);

  // ── 2. the right stick: up/down walk nobody and jump nobody; sideways snaps once per push ──
  {
    const a = await yo();
    await palanca("right", 0, -1); await sleep(700); const axArriba = await ctl(() => globalThis.__numinia.view.vr.axes());
    let max = 0; for (let i = 0; i < 6; i++) { max = Math.max(max, (await yo()).y); await sleep(100); }
    await palanca("right", 0, 1); await sleep(700); const axAbajo = await ctl(() => globalThis.__numinia.view.vr.axes());
    await quieto();
    const b = await yo();
    out.palancaDerechaArribaAbajo = { ejesArriba: axArriba.map(r2), ejesAbajo: axAbajo.map(r2), metros: r2(Math.hypot(b.x - a.x, b.z - a.z)), alturaMax: r2(max) };
    afirma(Math.hypot(...axArriba) === 0 && Math.hypot(...axAbajo) === 0, "right stick up/down does not walk (the intention stays 0)", out.palancaDerechaArribaAbajo);
    afirma(max < 0.05, "right stick up does not jump", out.palancaDerechaArribaAbajo);
    const y0 = await ctl(() => globalThis.__numinia.view.vr.yawDegrees);
    await palanca("right", 1, 0); await sleep(900); const y1 = await ctl(() => globalThis.__numinia.view.vr.yawDegrees);
    await palanca("right", 0, 0); await sleep(300);
    await palanca("right", -1, 0); await sleep(900); const y2 = await ctl(() => globalThis.__numinia.view.vr.yawDegrees);
    await quieto();
    out.giro = { antes: y0, derecha: y1, izquierda: y2 };
    afirma(y1 - y0 === -30, "right stick right = one snap of 30° (held, not repeated)", out.giro);
    afirma(y2 - y1 === 30, "right stick left = one snap back", out.giro);
  }

  // ── 3. run: past 0.9 for 0.3 s ──
  {
    const lee = () => ctl(() => { const v = globalThis.__numinia.view.vr; return { correr: v.correr(), largo: Math.hypot(...v.axes()) }; });
    const muestras = {};
    await centro(p, 4, 15);
    // the page times itself (a loaded machine stalls this script for seconds, the page's own clock does not lie): first frame with
    // the stick moved, first frame running
    await ctl(() => {
      const v = globalThis.__numinia.view.vr, r = { t0: null, tRun: null };
      globalThis.__cr = r;
      globalThis.__crTimer = setInterval(() => {
        const n = performance.now();
        if (r.t0 === null && v.axes().some((x) => x !== 0)) r.t0 = n;
        if (r.t0 !== null && r.tRun === null && v.correr()) r.tRun = n;
      }, 8);
    });
    await palanca("left", 0, -0.95); // raw 0.95 → 0.94 after the dead zone
    await esperar(() => globalThis.__numinia.view.vr.correr(), null, 15000).catch(() => {});
    await sleep(300);
    muestras.reloj = await ctl(() => { clearInterval(globalThis.__crTimer); const r = globalThis.__cr; return { t0: r.t0, tRun: r.tRun, ms: r.t0 !== null && r.tRun !== null ? Math.round(r.tRun - r.t0) : null }; });
    muestras.a850ms = await lee();
    const a = await yo(); await sleep(1000); const b = await yo();
    muestras.metrosPorSegundoCorriendo = r2(Math.hypot(b.x - a.x, b.z - a.z));
    await palanca("left", 0, -0.8); await sleep(600); // raw 0.8 = 0.75 after the dead zone: above 0.7
    muestras.bajaA075 = await lee(); // hysteresis: still running above 0.7 after the dead zone
    await palanca("left", 0, -0.5); await sleep(600);
    muestras.bajaA05 = await lee(); // under it: walking
    await palanca("left", 0, 0); await sleep(500);
    muestras.suelta = await lee();
    await palanca("left", 0, -0.7); await sleep(1200);
    muestras.empujeCorto = await lee(); // a push that never reaches the edge never runs, however long it lasts
    await boton("left", "thumbstick", 1); await sleep(300);
    muestras.conClic = await lee();
    await boton("left", "thumbstick", 0);
    await quieto();
    out.correr = muestras;
    afirma(muestras.reloj.ms !== null && muestras.reloj.ms >= 250, "a push at the edge does not run at once (0.3 s first, by the page's own clock)", muestras);
    afirma(muestras.a850ms.correr === true, "the edge held past 0.3 s runs", muestras);
    afirma(muestras.bajaA075.correr === true && muestras.bajaA05.correr === false, "the run holds down to 0.7 and ends under it", muestras);
    afirma(muestras.suelta.correr === false, "letting go ends the run", muestras);
    afirma(muestras.empujeCorto.correr === false && muestras.empujeCorto.largo > 0, "a push of 0.6 never runs", muestras);
    afirma(muestras.conClic.correr === false, "the thumbstick click does not run (the dash lives there)", muestras);
  }

  // ── 4. jump: A (right) and X (left); the thumbstick click does not ──
  {
    const alto = async (act) => { const y0 = (await yo()).y; let max = y0; const fin = Date.now() + 1500; const q = act(); while (Date.now() < fin) { max = Math.max(max, (await yo()).y); await sleep(25); } await q; return r2(max - y0); }; // rise over where it stood (the ground is not at 0 everywhere), watched WHILE the button is down
    const esperaSuelo = async () => { for (let i = 0; i < 80; i++) { const s = await yo(); if (s.grounded) return; await sleep(50); } };
    await centro(p, 4, 8); await esperaSuelo(); await sleep(500); // standing still on open ground, not mid-run or mid-landing
    out.salto = { intentos: {} };
    // a press that did nothing is tried once more and counted: the number of lost presses is in the report, never hidden
    const pulsa = async (nombre, lado, id) => {
      for (let n = 1; n <= 2; n++) {
        const h = await alto(async () => { await boton(lado, id, 1); await sleep(500); await boton(lado, id, 0); });
        out.salto.intentos[nombre] = n;
        if (h > 0.3) return h;
        await centro(p, 4, 8); await esperaSuelo(); await sleep(500);
      }
      return 0;
    };
    out.salto.A = await pulsa("A", "right", "a-button");
    await esperaSuelo(); await sleep(300);
    out.salto.X = await pulsa("X", "left", "x-button");
    await esperaSuelo(); await sleep(300);
    out.salto.clicPalanca = await alto(async () => { await boton("left", "thumbstick", 1); await sleep(500); await boton("left", "thumbstick", 0); await boton("right", "thumbstick", 1); await sleep(500); await boton("right", "thumbstick", 0); });
    afirma(out.salto.A > 0.3, "A jumps", out.salto);
    afirma(out.salto.X > 0.3, "X jumps", out.salto);
    afirma(out.salto.clicPalanca < 0.05, "a thumbstick click does not jump", out.salto);
  }

  // ── 5. comfort: the view stays put while another person walks about; no bob on flat ground ──
  {
    const otra = await (await browser.newContext({ viewport: { width: 480, height: 300 } })).newPage();
    otra.on("pageerror", (e) => errors.push("otra: " + String(e)));
    await otra.goto(BASE);
    await otra.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
    await otra.waitForTimeout(800);
    await quieto();
    await centro(p); await centro(otra, 4, 13);
    const vista = () => ctl(() => { const n = globalThis.__numinia, r = n.view.vr.rig.position, c = n.view.camera.matrixWorld.elements; return [r.x, r.y, r.z, c[12], c[13], c[14]]; });
    const base = await vista(), mios = await yo();
    const otraA = await otra.evaluate(() => globalThis.__numinia.session.selfPosition(1));
    let deriva = 0, minD = 1e9;
    await otra.keyboard.down("w");
    const fin = Date.now() + 3000;
    while (Date.now() < fin) {
      const v = await vista(); for (let i = 0; i < 6; i++) deriva = Math.max(deriva, Math.abs(v[i] - base[i]));
      const o = await otra.evaluate(() => globalThis.__numinia.session.selfPosition(1)); minD = Math.min(minD, Math.hypot(o.x - mios.x, o.z - mios.z));
      await sleep(60);
    }
    await otra.keyboard.up("w");
    const otraB = await otra.evaluate(() => globalThis.__numinia.session.selfPosition(1));
    out.otraPersona = { camino: r2(Math.hypot(otraB.x - otraA.x, otraB.z - otraA.z)), distanciaMinima: r2(minD), derivaDeLaVista: Math.round(deriva * 1000) / 1000 };
    afirma(out.otraPersona.camino > 1, "the other person walked", out.otraPersona);
    afirma(deriva < 0.02, "the view does not move while another person walks about", out.otraPersona);
    // bob: walking forward on flat ground, the rig's height stays within 1 cm
    await palanca("left", 0, -0.6); await sleep(500);
    let ymin = 1e9, ymax = -1e9; const fin2 = Date.now() + 2000;
    while (Date.now() < fin2) { const v = await vista(); ymin = Math.min(ymin, v[1]); ymax = Math.max(ymax, v[1]); await sleep(40); }
    await quieto();
    out.vaiven = { alturaMin: r2(ymin), alturaMax: r2(ymax), rango: Math.round((ymax - ymin) * 1000) / 1000 };
    afirma(ymax - ymin < 0.01, "the view's height does not bob while walking on flat ground", out.vaiven);
    await otra.context().close();
  }
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) {
  errors.push("leg: " + String(e).slice(0, 300));
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

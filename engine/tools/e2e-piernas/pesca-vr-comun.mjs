// e2e-auxiliar
// What the headset fishing legs share: the browser, a guest on the boardwalk, IWER as a Quest 3 and the rod's first steps.
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearFoto, crearNota } from "./_arnes.mjs";

export const ctl = (p, code, arg) => p.evaluate(code, arg);
export const esperar = (p, fn, arg, ms = 8000) => p.waitForFunction(fn, arg, { timeout: ms });
export const fase = (p) => ctl(p, () => globalThis.__numinia.pesca.estado().fase);
export const contar = (p) => ctl(p, () => globalThis.__numinia.view.pesca.contar());
export async function caminar(p, x, z, cerca = 0.6, maxMs = 60000) {
  const t = Date.now();
  let d = Infinity, antes = null, lado = 0;
  while (Date.now() - t < maxMs) {
    const me = await ctl(p, () => globalThis.__numinia.session.selfPosition(1)), dx = x - me.x, dz = z - me.z;
    d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    // stuck against something (a wall, a stall): step aside, alternating sides, and try again
    if (antes && Math.hypot(me.x - antes.x, me.z - antes.z) < 0.15) {
      const k = Math.abs(dx) > Math.abs(dz) ? (lado++ % 2 ? "KeyW" : "KeyS") : (lado++ % 2 ? "KeyA" : "KeyD");
      await p.keyboard.down(k); await p.waitForTimeout(1500); await p.keyboard.up(k);
    }
    antes = me;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const ms = Math.max(100, Math.min(2500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / 1.5) * 1000)); // walking is 1.5 m/s
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
  return Math.round(d * 10) / 10;
}
/** Walk onto the boardwalk the lazy 3D chunk built, until the «pescar» prompt shows. */
export async function alPantalan(p, depurar) {
  await esperar(p, () => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pesca"), null, 10000);
  await esperar(p, () => globalThis.__numinia.view.pesca.contar().cargado && !!globalThis.__numinia.view.pesca.sitio("estanque"), null, 15000);
  const t = await ctl(p, () => globalThis.__numinia.view.pesca.sitio("estanque"));
  const d = await caminar(p, t.pantalan.x, t.pantalan.z, 0.6);
  if (depurar) console.error("alPantalan", d, JSON.stringify(await ctl(p, () => { const el = document.getElementById("interactuar"); return { txt: el?.textContent, hidden: el?.hidden, me: globalThis.__numinia.session.selfPosition(1), focus: document.activeElement?.id }; })), JSON.stringify(t.pantalan));
  await esperar(p, () => /pescar/i.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, 6000);
  return { d, ...t };
}
/** Starts the browser of a fishing leg and returns what every part of it uses; exits 2 without chromium. */
export async function arrancarPesca() {
  const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
  const CHROME = resolveChrome();
  const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?server=ws://127.0.0.1:8790";
  const BASE = BASE0.includes("webgl2") ? BASE0 : BASE0.replace("?", "?webgl2&");
  const SHOTS = process.env.SHOTS ?? "";
  if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
  useSharedBrowsers();
  const { chromium } = createRequire(import.meta.url)(PW);
  const IWER = readFileSync(new URL("../../node_modules/iwer/build/iwer.min.js", import.meta.url), "utf8");
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const errors = [], t0 = Date.now();
  const out = { pasos: [], errors };
  const nota = crearNota(out, t0);
  const foto = crearFoto(SHOTS, "pesca-todas-");

  async function abrir(opts = {}, init = "") {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 400 }, ...opts });
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION|favicon/.test(m.text())) errors.push("console: " + m.text().slice(0, 200)); });
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 30000 });
    return { ctx, p };
  }

  const XR = IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;
    globalThis.__poner = (inp, w) => { const r = globalThis.__numinia.view.vr.rig.position; inp.position.set(w.x - r.x, w.y - r.y, w.z - r.z); inp.quaternion.set(0, 0, 0, 1); };
    // move an input from a to b (world) over ms, one step per animation frame (what a swing looks like to the headset)
    globalThis.__barrer = (inp, a, b, ms) => new Promise((res) => {
      const t = performance.now();
      const paso = () => { const k = Math.min(1, (performance.now() - t) / ms); globalThis.__poner(inp, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }); if (k < 1) requestAnimationFrame(paso); else setTimeout(res, 120); };
      paso();
    });
    // a flick of the rod forward (where the head looks), from above the shoulder
    globalThis.__lanzar = (inp) => { const N = globalThis.__numinia, m = N.view.pesca.mirada() ?? { x: 0, z: -1 }, me = N.session.selfPosition(1);
      const a = { x: me.x - m.x * 0.3 + 0.2, y: me.y + 1.9, z: me.z - m.z * 0.3 }, b = { x: me.x + m.x * 0.9 + 0.2, y: me.y + 1.3, z: me.z + m.z * 0.9 };
      return globalThis.__barrer(inp, a, b, 220); };
    globalThis.__levantar = (inp) => { const N = globalThis.__numinia, m = N.view.pesca.mirada() ?? { x: 0, z: -1 }, me = N.session.selfPosition(1);
      const a = { x: me.x + m.x * 0.5 + 0.2, y: me.y + 1.0, z: me.z + m.z * 0.5 }, b = { x: me.x + m.x * 0.3 + 0.2, y: me.y + 1.9, z: me.z + m.z * 0.3 };
      return globalThis.__barrer(inp, a, b, 220); };`;
  return { browser, errors, out, nota, foto, abrir, XR };
}

export const sujeta = (p) => ctl(p, () => globalThis.__numinia.pescaPagina().manos.sujeta());

/** Enters VR with the page's own button, once the world has loaded. */
export async function entrarVR(p) {
  await esperar(p, () => getComputedStyle(document.getElementById("vr")).display !== "none", null, 8000);
  await ctl(p, () => { try { globalThis.__numinia.view.renderer.xr.setFramebufferScaleFactor(0.25); } catch { /* not every renderer lets it */ } });
  await esperar(p, () => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, 15000).catch(() => {}); // MIS-200 (t_9687b5fc): the entry says «Preparando…» until the world has loaded
  await ctl(p, () => document.getElementById("vr").click());
  await esperar(p, () => globalThis.__numinia.view.vr.active, null, 15000);
  await p.waitForTimeout(800);
}

/** The controller of `mano` («right» or «left») in front of the head, `lado` metres aside. */
export const ante = (p, mano, lado) => ctl(p, ([mano, lado]) => { const me = globalThis.__numinia.session.selfPosition(1), m = globalThis.__numinia.view.pesca.mirada() ?? { x: 0, z: -1 }; globalThis.__poner(globalThis.__iwer.controllers[mano], { x: me.x + m.x * 0.5 + lado, y: me.y + 1.0, z: me.z + m.z * 0.5 }); }, [mano, lado]);

/** The right controller goes to the holder (`soporte`) and its grip takes the rod. */
export async function cogerCana(p, soporte) {
  await ctl(p, (s) => globalThis.__poner(globalThis.__iwer.controllers.right, s), soporte);
  await esperar(p, () => globalThis.__numinia.view.pesca.contar().resaltado === "estanque", null, 5000).catch(() => {});
  await ctl(p, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 1)); await p.waitForTimeout(450);
  await ctl(p, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 0)); await p.waitForTimeout(250);
}

/** Flicks the controller of `mano` until the float waits (5 tries at most, `lado` as in `ante`); returns the last phase. */
export async function lanzar(p, mano, lado) {
  let lance;
  for (let i = 0; i < 5 && lance !== "espera"; i++) {
    await ctl(p, (mano) => globalThis.__lanzar(globalThis.__iwer.controllers[mano]), mano);
    await esperar(p, () => globalThis.__numinia.pesca.estado().fase === "espera", null, 4000).catch(() => {});
    lance = await fase(p);
    if (lance !== "espera") await ante(p, mano, lado);
  }
  return lance;
}

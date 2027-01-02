// e2e-tiempo: 300
// e2e leg «mando» (A08-M1): with a fake standard pad the page jumps, uses, runs, opens/walks/closes the settings, each of the nine
// actions of DISTRIBUCION does something, nothing is loaded without a pad and unplugging it half way leaves nobody walking.
// The press that closes the wheel is nobody else's (20 goes with a rod out, no card from a held Y), and a frame that forbids
// pads (`allow="gamepad 'none'"`) starts and walks with the keyboard.
// Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Walks to Alma in the example adventure.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { yo } from "./_arnes.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const SHOTS = process.env.SHOTS;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [], pasos: {} };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
/** Walk with the keyboard until within `cerca` metres of (x, z) (held keys, re-aimed every step). */
async function caminar(p, x, z, cerca = 1.2, maxMs = 30000) {
  const t = Date.now();
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const corre = Math.max(Math.abs(dx), Math.abs(dz)) > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(100, Math.min(1500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
}

const FALSO = () => {
  const pad = { id: "test pad", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  let puesto = false;
  navigator.getGamepads = () => [puesto ? pad : null];
  globalThis.__pad = {
    conectar() { puesto = true; pad.connected = true; dispatchEvent(new Event("gamepadconnected")); },
    soltar() { puesto = false; pad.connected = false; dispatchEvent(new Event("gamepaddisconnected")); },
    boton(i, si) { pad.buttons[i] = { pressed: si, value: si ? 1 : 0 }; },
    ejes(x, y, gx = 0, gy = 0) { pad.axes = [x, y, gx, gy]; },
  };
  performance.setResourceTimingBufferSize(5000); // the dev server loads more files than the default 250
  globalThis.__teclas = [];
  addEventListener("keydown", (e) => globalThis.__teclas.push(e.code), true);
  globalThis.__sueltas = [];
  addEventListener("keyup", (e) => globalThis.__sueltas.push(e.code), true);
};
const pulsar = async (p, i, ms = 90) => { await p.evaluate((i) => __pad.boton(i, true), i); await p.waitForTimeout(ms); await p.evaluate((i) => __pad.boton(i, false), i); await p.waitForTimeout(250); };
const visto = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
const paso = (n, ok, extra) => { r.pasos[n] = extra ?? ok; if (!ok) mal(`${n}: ${JSON.stringify(extra ?? ok)}`); };
const hasta = async (p, fn, arg, ms = 4000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const cargado = (p) => p.evaluate(() => performance.getEntriesByType("resource").some((e) => /\/(apps\/plaza\/)?mando(-[\w-]+)?\.(ts|js)(\?|$)/.test(e.name) && !e.name.includes("packages/client")));
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => mal(`page error: ${String(e).split("\n")[0]}`));
  await p.addInitScript(FALSO);
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.control.puede(), null, { timeout: 40000 });
  await p.waitForFunction(() => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"), null, { timeout: 10000 });
  await p.waitForTimeout(1500);
  paso("sin mando no se carga la pieza", !(await cargado(p)));
  await p.evaluate(() => __pad.conectar());
  await p.waitForTimeout(800);

  // jump: hold A, the body leaves the ground
  const y0 = (await yo(p)).y; let alto = y0;
  await p.evaluate(() => __pad.boton(0, true));
  for (let i = 0; i < 8; i++) { await p.waitForTimeout(80); alto = Math.max(alto, (await yo(p)).y); }
  await p.evaluate(() => __pad.boton(0, false)); await p.waitForTimeout(1200);
  paso("saltar", alto - y0 > 0.3, { sube: +(alto - y0).toFixed(2) });

  // walk with the stick, then run with L3, then unplug half way
  const avance = async (ms) => { const a = await yo(p); await p.waitForTimeout(ms); const b = await yo(p); return Math.hypot(b.x - a.x, b.z - a.z) / (ms / 1000); };
  await p.evaluate(() => __pad.ejes(0, 1)); await p.waitForTimeout(400);
  const andando = await avance(900);
  await pulsar(p, 10);
  const corriendo = await avance(900);
  paso("correr", corriendo > andando * 1.3, { andando: +andando.toFixed(2), corriendo: +corriendo.toFixed(2) });
  await p.evaluate(() => { __sueltas.length = 0; __pad.boton(0, true); }); await p.waitForTimeout(150);
  await p.evaluate(() => __pad.soltar()); await p.waitForTimeout(700);
  const sueltas = await p.evaluate(() => __sueltas);
  paso("desconectar suelta salto y carrera", sueltas.includes("Space") && sueltas.includes("ShiftLeft"), sueltas);
  await p.evaluate(() => __pad.boton(0, false)); await p.waitForTimeout(600);
  const quieto = await avance(900);
  paso("desconectar", quieto < 0.05, { quieto: +quieto.toFixed(2) });
  await p.evaluate(() => { __pad.ejes(0, 0); __pad.conectar(); }); await p.waitForTimeout(400);

  // Menu -> the game menu; down to «Settings», A; walk the controls; B closes
  await pulsar(p, 9);
  paso("ajustes (Menu abre el menú)", await visto(p, "#menu-juego"));
  await pulsar(p, 13); await pulsar(p, 0);
  paso("A abre los ajustes", await hasta(p, () => document.getElementById("ajustes")?.open));
  const foco = () => p.evaluate(() => { const a = document.activeElement; return document.getElementById("ajustes").contains(a) ? (a.id || a.name || a.textContent || a.tagName).slice(0, 40) : null; });
  const vistos = new Set();
  for (let i = 0; i < 4; i++) { await pulsar(p, 13); vistos.add(await foco()); }
  paso("recorrer los ajustes", vistos.size >= 3 && !vistos.has(null), [...vistos]);
  const antesAndar = await yo(p);
  await p.evaluate(() => __pad.ejes(0, 1)); await p.waitForTimeout(900); await p.evaluate(() => __pad.ejes(0, 0));
  const ahora = await yo(p);
  paso("en el menú la palanca no anda", Math.hypot(ahora.x - antesAndar.x, ahora.z - antesAndar.z) < 0.1);
  // point 1: the settings take the whole pad — camera (right stick, LB) and wheel (held Y)
  const cam = () => p.evaluate(() => globalThis.__numinia.view.cam.yaw().toFixed(2) + " " + globalThis.__numinia.view.camera.position.toArray().map((n) => n.toFixed(1)).join(","));
  await p.waitForTimeout(800);
  const c0 = await cam();
  await p.evaluate(() => __pad.ejes(0, 0, 1, 0)); await p.waitForTimeout(600); await p.evaluate(() => { __pad.ejes(0, 0); __pad.boton(4, true); }); await p.waitForTimeout(600);
  await p.evaluate(() => __pad.boton(4, false)); await p.waitForTimeout(500);
  const c1 = await cam();
  paso("en el menú la cámara no se mueve", c0 === c1, [c0, c1]);
  await p.evaluate(() => __pad.boton(3, true)); await p.waitForTimeout(700);
  paso("Y mantenido no abre la rueda sobre los ajustes", !(await p.evaluate(() => document.body.classList.contains("rueda-abierta"))));
  await p.evaluate(() => __pad.boton(3, false)); await p.waitForTimeout(300);
  await p.evaluate(() => { __teclas.length = 0; });
  await pulsar(p, 1);
  paso("B cierra los ajustes", await hasta(p, () => !document.getElementById("ajustes").open));
  paso("B en el menú no suelta nada en el mundo", !(await p.evaluate(() => __teclas.includes("KeyQ"))));

  // the other actions
  await p.evaluate(() => { __teclas.length = 0; });
  await pulsar(p, 1);
  paso("soltar (B = Q)", await p.evaluate(() => __teclas.includes("KeyQ")));
  await pulsar(p, 3, 90);
  paso("ficha (Y)", await hasta(p, () => document.getElementById("ficha")?.open));
  await pulsar(p, 1);
  paso("ficha se cierra con B", await hasta(p, () => !document.getElementById("ficha").open));
  await p.evaluate(() => { __pad.boton(3, true); }); await p.waitForTimeout(600);
  paso("Y mantenido abre la rueda, no la ficha", await p.evaluate(() => document.body.classList.contains("rueda-abierta") && !document.getElementById("ficha")?.open));
  await p.evaluate(() => { __pad.boton(3, false); }); await p.waitForTimeout(400);
  if (await p.evaluate(() => document.body.classList.contains("rueda-abierta"))) await pulsar(p, 1); // nothing marked: the wheel stays, B closes it
  await p.evaluate(() => { __teclas.length = 0; });
  await pulsar(p, 8);
  paso("mapa (View)", await hasta(p, () => __teclas.includes("KeyM") && !!document.querySelector('[aria-controls="libro"][aria-expanded="true"]')));
  await pulsar(p, 1); // the map lives in the book: close it first
  await p.evaluate(() => { __teclas.length = 0; });
  await pulsar(p, 12);
  paso("misiones (cruz arriba)", await hasta(p, () => { const t = document.querySelector('[aria-controls][aria-expanded="true"]'); return !!t && __teclas.includes("KeyJ"); }));
  await pulsar(p, 11);
  paso("atrás (R3) cierra la ventana de delante", await hasta(p, () => !document.querySelector('[aria-controls="misiones"][aria-expanded="true"], #misiones-boton[aria-expanded="true"]') && __teclas.includes("Escape")));
  await pulsar(p, 13);
  paso("chat (cruz abajo)", await hasta(p, () => document.activeElement?.tagName === "INPUT"));
  await pulsar(p, 1);
  paso("B sale del chat", await hasta(p, () => document.activeElement?.tagName !== "INPUT"));
  const alma = await p.evaluate(() => globalThis.__numinia.session.features.cards().find((c) => c.feature === "pnj" && c.key === "alma").at);
  await caminar(p, alma.x, alma.z + 1.5);
  await p.waitForFunction(() => !document.getElementById("interactuar").hidden, null, { timeout: 8000 });
  await pulsar(p, 2);
  paso("usar (X habla con Alma)", await hasta(p, () => !document.getElementById("dialogo").hidden));
  await pulsar(p, 1);
  paso("B cierra la conversación", await hasta(p, () => document.getElementById("dialogo").hidden));
  // point 2: a window left open, focus back on the world — walk and jump like the keyboard
  await p.keyboard.press("KeyJ"); await p.waitForTimeout(800);
  await p.mouse.click(900, 600); await p.waitForTimeout(400);
  const abiertas = await p.evaluate(() => globalThis.__numinia.ventanas.abiertas());
  await p.evaluate(() => __pad.ejes(0, 1)); await p.waitForTimeout(300);
  const conVentana = await avance(900);
  await p.evaluate(() => __pad.ejes(0, 0)); await p.waitForTimeout(600);
  const y1 = (await yo(p)).y; let alto1 = y1;
  await p.evaluate(() => __pad.boton(0, true));
  for (let i = 0; i < 8; i++) { await p.waitForTimeout(80); alto1 = Math.max(alto1, (await yo(p)).y); }
  await p.evaluate(() => __pad.boton(0, false)); await p.waitForTimeout(1200);
  paso("ventana sin recorrer: el mundo conserva el mando", abiertas.length > 0 && conVentana > 1 && alto1 - y1 > 0.3, { abiertas, andando: +conVentana.toFixed(2), sube: +(alto1 - y1).toFixed(2) });
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  // point 1, fishing: A on «Settings» does not cast, the B that closes a menu does not drop the rod
  const sitio = await p.evaluate(() => { const s = globalThis.__numinia.pesca.sitios()[0]; return s.at ?? s; });
  const ofrece = () => p.evaluate(() => globalThis.__numinia.interaccion.actual()?.feature === "pesca");
  const fase = () => p.evaluate(() => globalThis.__numinia.pesca.estado().fase);
  for (let i = 0; i < 6 && !(await ofrece()); i++) { await caminar(p, sitio.x, sitio.z, 1.2 - i * 0.15, 20000); await p.waitForTimeout(600); }
  paso("hay donde pescar", await ofrece());
  await pulsar(p, 9); await pulsar(p, 13); await pulsar(p, 0, 400);
  const trasA = { ajustes: await p.evaluate(() => !!document.getElementById("ajustes")?.open), fase: await fase() };
  paso("A sobre «Ajustes» no lanza el sedal", trasA.ajustes && trasA.fase === "nada", trasA);
  await pulsar(p, 1, 600); await p.waitForTimeout(500);
  await pulsar(p, 0, 400); await p.waitForTimeout(800);
  paso("fuera del menú A sí lanza", (await fase()) !== "nada", await fase());
  await pulsar(p, 9);
  paso("menú abierto pescando", await visto(p, "#menu-juego"));
  await pulsar(p, 1, 600); await p.waitForTimeout(600);
  paso("B cierra el menú sin soltar la caña", !(await visto(p, "#menu-juego")) && (await fase()) !== "nada", await fase());
  await pulsar(p, 1); await p.waitForTimeout(500);
  paso("B vuelto a pulsar sí la suelta", (await fase()) === "nada", await fase());
  // one owner: the B that closes the wheel does not also let go of the rod, whatever the timing; Y still held gives no card
  const rueda = () => p.evaluate(() => document.body.classList.contains("rueda-abierta"));
  const boton = (i, si) => p.evaluate(([i, si]) => __pad.boton(i, si), [i, si]);
  await p.evaluate(() => { globalThis.__soltadas = 0; const s = __numinia.pesca.soltar.bind(__numinia.pesca); __numinia.pesca.soltar = (...a) => { globalThis.__soltadas++; return s(...a); }; });
  const veces = { intentos: 0, suelta: 0, ficha: 0 };
  for (let i = 0; i < 40 && veces.intentos < 20; i++) {
    if ((await fase()) === "nada") { await pulsar(p, 0, 120); await p.waitForTimeout(700); if ((await fase()) === "nada") continue; }
    await boton(3, true);
    if (!(await hasta(p, () => document.body.classList.contains("rueda-abierta"), undefined, 1500))) { await boton(3, false); await p.waitForTimeout(500); continue; }
    await p.waitForTimeout((37 * i) % 101);
    const antes = await p.evaluate(() => __soltadas), pescando = (await fase()) !== "nada";
    await boton(1, true); await p.waitForTimeout(60 + (i % 2) * 60); await boton(3, false); // Y let go right after B
    await p.waitForTimeout(250); await boton(1, false); await p.waitForTimeout(350);
    if (pescando) veces.intentos++;
    if ((await p.evaluate(() => __soltadas)) > antes) veces.suelta++;
    if (await p.evaluate(() => document.getElementById("ficha")?.open)) { veces.ficha++; await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
  }
  paso("B cierra la rueda sin soltar la caña (20 veces)", veces.intentos === 20 && veces.suelta === 0 && !(await rueda()), veces);
  paso("Y soltada tras cancelar la rueda no abre la ficha", veces.ficha === 0, veces);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mando.png` });
  await ctx.close();
  // point 4: the pad is pressed while the page is still loading (one early gamepadconnected, before anyone listens)
  const c2 = await browser.newContext();
  const q = await c2.newPage();
  await q.addInitScript(FALSO);
  await q.addInitScript(() => { const f = fetch.bind(globalThis); let hecho = false; globalThis.fetch = (...a) => { if (!hecho && String(a[0]).includes("/status")) { hecho = true; globalThis.__pad.conectar(); } return f(...a); }; });
  await q.goto(BASE);
  await q.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.control.puede(), null, { timeout: 40000 });
  await q.waitForTimeout(1500);
  const a0 = await yo(q);
  await q.evaluate(() => __pad.ejes(0, 1)); await q.waitForTimeout(900); await q.evaluate(() => __pad.ejes(0, 0));
  const a1 = await yo(q);
  const pieza = await cargado(q), anda = +Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(2);
  paso("pulsado durante la carga: la pieza se carga", pieza && anda > 0.5, { pieza, anda, pulsado: await q.evaluate(() => navigator.getGamepads()[0]?.connected ?? false) });
  await c2.close();
  // a host that forbids pads: getGamepads() throws there; the page starts all the same and the keyboard walks
  const c3 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const h = await c3.newPage();
  const errores = [];
  h.on("pageerror", (e) => errores.push(String(e).split("\n")[0]));
  const dentro = new URL(BASE);
  await h.route("**/__sin-mando", (route) => route.fulfill({ contentType: "text/html", body: `<iframe allow="gamepad 'none'" style="width:900px;height:600px" src="${dentro.pathname}${dentro.search}"></iframe>` }));
  await h.goto(new URL("/__sin-mando", BASE).href);
  const marco = await (await h.waitForSelector("iframe")).contentFrame();
  const entro = await marco.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.control.puede(), null, { timeout: 60000 }).then(() => true, () => false);
  let andado = 0;
  if (entro) {
    const pos = () => marco.evaluate(() => globalThis.__numinia.session.selfPosition(1));
    await h.mouse.click(500, 560);
    const a = await pos();
    await h.keyboard.down("KeyS"); await h.waitForTimeout(1500); await h.keyboard.up("KeyS"); await h.waitForTimeout(500);
    const b = await pos(); andado = +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2);
  }
  paso("con el mando vetado por el anfitrión arranca y anda", entro && andado > 0.5 && !errores.length, { entro, andado, errores });
  await c3.close();
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

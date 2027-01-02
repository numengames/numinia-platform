// e2e leg (OBJ1, live QA 2026-12-09: «ahora mismo no se puede recoger nada»): picking things up in the QA Range, on a PC, on a phone and in a headset.
// Starts its OWN server (a fresh folder of the qa-range template, nobody else's world) and page on E2E_SERVER_PORT / E2E_VITE_PORT.
//  PC     walk to the Blue ball, hold E (0.4 s): the server hands it over, it leaves the floor and is in the hand; the Bag lists it «In your hand»
//         with its Drop button, which puts it back on the floor where you stand; take it again and Q drops it too. Nothing is on offer at the spawn.
//  PHONE  (390×844, touch) the prompt button (what a finger taps) held 0.4 s takes the Gold cube.
//  VR     IWER Quest 3: the right hand touches the Green ball and the GRIP takes it; the left hand points the ray at the House block and the
//         TRIGGER takes it (after the right hand let the ball go: one thing in hand per person); a hand far from everything takes nothing.
//  THROW  (TIR1, live QA 2026-12-10: «los objetos se deberían de poder tirar»): on a PC, holding L charges a bar and releasing throws what you carry toward
//         where the camera looks: it leaves the hand, flies, lands metres away and stays there; on a phone the «Throw» slot of the bar does the same;
//         in VR, opening the grip while the hand moves sends it the way the hand moved (a hand that opens it standing still throws nothing).
// Env: BASE is built here; E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS=<folder>, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearFoto, crearNota } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9680), VP = Number(process.env.E2E_VITE_PORT ?? 9681);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-cogibles-"));
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;

const abrir = async (opciones, vr = false) => {
  const ctx = await browser.newContext(opciones);
  await saltarElegirAvatar(ctx);
  if (vr) await ctx.addInitScript(IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;
    // put an emulated controller at a WORLD point (the rig = the avatar, no snap turns here)
    globalThis.__poner = (inp, w) => { const r = globalThis.__numinia.view.vr.rig.position; inp.position.set(w[0] - r.x, w[1] - r.y, w[2] - r.z); inp.quaternion.set(0, 0, 0, 1); };`);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("crash", () => errors.push("page crash"));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who && !!globalThis.__numinia.cogibles, null, { timeout: 60000 });
  await p.waitForFunction(() => globalThis.__numinia.cogibles.lista().length === 6, null, { timeout: 20000 });
  await p.waitForFunction(() => globalThis.__numinia.control.puede(), null, { timeout: 60000 }); // input under the loading cover is dropped by design: wait for the handover
  return p;
};
const ctl = (p, code, arg) => p.evaluate(code, arg);
const esperar = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms });
const yo = (p) => ctl(p, () => globalThis.__numinia.session.selfPosition(1));
const mias = (p) => ctl(p, () => globalThis.__numinia.cogibles.mias());
const cosa = (p, id) => ctl(p, (id) => globalThis.__numinia.cogibles.lista().find((c) => c.id === id) ?? null, id);
const foto = crearFoto(SHOTS, "cogibles-qa-");
// The camera may not look down -z at the spawn: measure where «forward» (W) goes in the world first, then steer with W/S and A/D.
const frente = new WeakMap();
async function calibrar(p) {
  const a = await yo(p);
  await p.keyboard.down("KeyW"); await p.waitForTimeout(450); await p.keyboard.up("KeyW"); await p.waitForTimeout(250);
  const b = await yo(p), fx = b.x - a.x, fz = b.z - a.z, n = Math.hypot(fx, fz) || 1;
  const f = { x: fx / n, z: fz / n }; frente.set(p, f); return f;
}
async function caminar(p, x, z, cerca = 0.6, maxMs = 40000) {
  const f = frente.get(p) ?? await calibrar(p), r = { x: -f.z, z: f.x }; // right = forward turned a quarter (y up)
  const t = Date.now(); let d = Infinity;
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z; d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    const av = dx * f.x + dz * f.z, la = dx * r.x + dz * r.z, held = [];
    if (Math.abs(av) > cerca * 0.5) held.push(av > 0 ? "KeyW" : "KeyS");
    if (Math.abs(la) > cerca * 0.5) held.push(la > 0 ? "KeyD" : "KeyA");
    const m = Math.max(Math.abs(av), Math.abs(la)), corre = m > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(90, Math.min(1000, ((m - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(150);
  }
  return r2(d);
}
const COSAS = { "esfera-azul": [-4.5, 1.5], "cubo-dorado": [-4.5, 4], "esfera-verde": [-4.5, 6.5], "bloque": [-4.5, 9], "cubo-rojo": [-4.5, -1] };

let ok = false;
try {
  // ── PC ──
  const a = await abrir({ viewport: { width: 900, height: 640 } });
  const lista = await ctl(a, () => globalThis.__numinia.cogibles.lista().map((c) => ({ id: c.id, nombre: c.nombre, x: c.x, z: c.z, portador: c.portador, modelo: c.modelo })));
  nota("PC: lo que hay", { lista });
  afirma(lista.every((c) => c.portador === -1) && lista.length === 6, "six things lie on the floor, nobody carries them", lista);
  const spawn = await yo(a);
  afirma(!(await ctl(a, ([x, z]) => globalThis.__numinia.session.features.reachable(x, z, 0).some((c) => c.feature === "cogibles"), [spawn.x, spawn.z])), "nothing is on offer at the spawn", spawn);
  nota("PC: caminar", { frente: await calibrar(a), dist: await caminar(a, ...COSAS["esfera-azul"], 0.5) });
  await esperar(a, () => /coger|pick/i.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, 12000);
  const ofrece = await ctl(a, () => { const c = globalThis.__numinia.interaccion.actual(); return c && { feature: c.feature, key: c.key, prompt: c.prompt }; });
  nota("PC: el aviso", { ofrece });
  afirma(ofrece?.feature === "cogibles", "the prompt offers a thing to pick up", ofrece);
  await foto(a, "1-aviso");
  await a.keyboard.down("KeyE"); await a.waitForTimeout(800); await a.keyboard.up("KeyE"); // hold 0.4 s
  await esperar(a, () => globalThis.__numinia.cogibles.mias().length === 1, null, 8000).catch(() => {});
  const m1 = await mias(a);
  afirma(m1.length === 1 && m1[0] === ofrece?.key, "E held: the server put the thing the prompt named in my hand", { m1, ofrece });
  const c1 = m1[0] ? await cosa(a, m1[0]) : null;
  afirma(c1 && c1.radio === 0, "while carried nobody is offered it (radius 0)", c1);
  await foto(a, "2-en-la-mano");
  // the Bag lists it, with a Drop button
  await ctl(a, () => globalThis.__numinia.inventario.abrir());
  await esperar(a, () => { const e = document.querySelector("#inventario .en-mano"); return !!e && !e.hidden; }, null, 8000);
  const fila = await ctl(a, () => { const e = document.querySelector("#inventario .en-mano"); return { texto: e.textContent, boton: e.querySelector("button")?.getAttribute("aria-label") }; });
  nota("PC: la Bolsa", { fila });
  afirma(/hand|mano/i.test(fila.texto) && /Blue ball/.test(fila.texto) && /Drop|Soltar/.test(fila.boton ?? ""), "the Bag has «In your hand» with the thing's name and a Drop button", fila);
  await foto(a, "3-bolsa");
  const aqui = await yo(a);
  await ctl(a, () => document.querySelector("#inventario .en-mano button").click());
  await esperar(a, () => globalThis.__numinia.cogibles.mias().length === 0, null, 8000).catch(() => {});
  const c2 = await cosa(a, m1[0]);
  afirma((await mias(a)).length === 0 && c2?.portador === -1 && Math.hypot(c2.x - aqui.x, c2.z - aqui.z) < 1.5 && c2.radio > 0, "the Bag's Drop put it on the floor where I stand", { c2, aqui });
  afirma(await ctl(a, () => document.querySelector("#inventario .en-mano").hidden), "the Bag's hand row is gone", null);
  await ctl(a, () => globalThis.__numinia.inventario.cerrar());
  // and Q drops too
  await a.keyboard.down("KeyE"); await a.waitForTimeout(800); await a.keyboard.up("KeyE");
  await esperar(a, () => globalThis.__numinia.cogibles.mias().length === 1, null, 8000).catch(() => {});
  afirma((await mias(a)).length === 1, "taken again", await mias(a));
  await a.keyboard.press("KeyQ");
  await esperar(a, () => globalThis.__numinia.cogibles.mias().length === 0, null, 8000).catch(() => {});
  afirma((await mias(a)).length === 0, "Q drops it", await mias(a));
  // the agent's door: the same verb through features.use
  const via = await ctl(a, () => { const r = globalThis.__numinia.session.features.use("cogibles", "esfera-azul"); return r; });
  await esperar(a, () => globalThis.__numinia.cogibles.mias().length === 1, null, 8000).catch(() => {});
  afirma(via.ok && (await mias(a)).join() === "esfera-azul", "an agent takes it with features.use('cogibles', key)", { via, m: await mias(a) });
  // ── PC throw (TIR1): L held charges, released throws ──
  const aterrizado = (p, id) => ctl(p, (id) => { const c = globalThis.__numinia.cogibles.lista().find((x) => x.id === id); return !!c && c.portador === -1 && c.radio > 0; }, id);
  await a.waitForTimeout(1200); // the throw's code is fetched the first time something is in your hand
  const antesLanzar = await yo(a);
  await a.keyboard.down("Semicolon"); await a.waitForTimeout(900);
  const carga = await ctl(a, () => { const e = document.getElementById("lanzar-carga"); return e ? Number(e.getAttribute("aria-valuenow")) : null; });
  await a.keyboard.up("Semicolon");
  await esperar(a, () => globalThis.__numinia.cogibles.mias().length === 0, null, 8000).catch(() => {});
  await esperar(a, ([id]) => { const c = globalThis.__numinia.cogibles.lista().find((x) => x.id === id); return !!c && c.portador === -1 && c.radio > 0; }, ["esfera-azul"], 20000).catch(() => {});
  const cae = await cosa(a, "esfera-azul");
  const lejos = cae ? Math.hypot(cae.x - antesLanzar.x, cae.z - antesLanzar.z) : 0;
  nota("PC: lanzar", { carga, cae, lejos: r2(lejos) });
  afirma(carga !== null && carga > 40, "PC: holding L shows the power bar growing", carga);
  afirma((await mias(a)).length === 0 && cae?.portador === -1 && cae.radio > 0 && cae.y === 0, "PC: the thing left the hand and lies on the floor again", cae);
  afirma(lejos > 3 && lejos < 30, "PC: it landed metres away (3-30 m), where the camera looked", lejos);
  await a.waitForTimeout(1200);
  const quieta = await cosa(a, "esfera-azul");
  afirma(quieta && Math.hypot(quieta.x - cae.x, quieta.z - cae.z) < 0.02, "PC: and it stays where it landed", { cae, quieta });
  afirma(await ctl(a, () => globalThis.__numinia.session.features.log.some((l) => l.feature === "cogibles" && l.event === "aterriza")), "PC: the landing was told («cae a N m»)", null);
  afirma(await ctl(a, () => globalThis.__numinia.session.features.announcements.some((x) => x.feature === "cogibles" && /cae a/.test(x.text))), "PC: and announced as text", null);
  await foto(a, "3b-lanzada");
  await a.close();

  // ── PHONE ──
  const b = await abrir({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  nota("móvil: caminar", { dist: await caminar(b, ...COSAS["cubo-dorado"], 0.5) });
  await esperar(b, () => !document.getElementById("interactuar").hidden && /coger|pick/i.test(document.getElementById("interactuar").textContent), null, 12000);
  const boton = await ctl(b, () => { const e = document.getElementById("interactuar"), c = globalThis.__numinia.interaccion.actual(); return { texto: e.textContent, key: c?.key, feature: c?.feature }; });
  nota("móvil: el botón", { boton });
  await foto(b, "4-movil-boton");
  // a finger tap (COG1: picking up is instant, no hold): pointerdown, pointerup and the click a real tap makes, on the prompt button
  await ctl(b, () => { const e = document.getElementById("interactuar"); e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", pointerId: 5 })); });
  await b.waitForTimeout(100);
  await ctl(b, () => { const e = document.getElementById("interactuar"); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", pointerId: 5 })); e.click(); });
  await esperar(b, () => globalThis.__numinia.cogibles.mias().length === 1, null, 8000).catch(() => {});
  afirma((await mias(b)).join() === boton.key && boton.feature === "cogibles", "phone: the prompt button held takes what it names", { m: await mias(b), boton });
  await foto(b, "5-movil-en-la-mano");
  // the «Throw» slot (TIR1, on BAR1's bar): a phone draws its bar as 5 slots (`#barra-huecos`) that run their action when tapped and sit dim while it is
  // not possible. A person who never touched the bar has the first instant actions there, so the leg does what the Book's «Acciones» page does: saves a
  // bar with «Throw» in slot 1 (the bar is the person's own, kept on the server), then taps the slot: a medium throw toward where the camera looks
  await b.waitForTimeout(1200);
  nota("móvil: la barra por defecto", await ctl(b, () => ({ guardada: globalThis.__numinia.inventario.barra().guardada, visibles: [...document.querySelectorAll("#barra-huecos .bh")].filter((e) => e.getClientRects().length > 0 && !e.classList.contains("vacio")).map((e) => e.querySelector(".bh-n").textContent) })));
  const puesta = await ctl(b, () => { const h = Array.from({ length: 20 }, () => ""); h[0] = "a:lanzar"; return globalThis.__numinia.inventario.guardarBarra({ huecos: h, segunda: false }); });
  afirma(puesta && puesta.ok !== false, "phone: «Throw» is saved in slot 1 of the bar", puesta);
  await esperar(b, () => /throw|lanzar/i.test(document.querySelector("#barra-huecos .bh[data-fila='0'][data-hueco='0'] .bh-n")?.textContent ?? ""), null, 10000).catch(() => {});
  await b.waitForTimeout(600);
  const botonLanzar = await ctl(b, () => { const x = document.querySelector("#barra-huecos .bh[data-fila='0'][data-hueco='0']"); return x ? { oculto: x.getClientRects().length === 0 || x.classList.contains("apagado"), texto: (x.getAttribute("aria-label") ?? "") + x.querySelector(".bh-n").textContent } : null; });
  nota("móvil: el botón lanzar", { botonLanzar });
  afirma(botonLanzar && /throw|lanzar|tirar/i.test(botonLanzar.texto) && !botonLanzar.oculto, "phone: a Throw slot is on offer while carrying", botonLanzar);
  const antesB = await yo(b);
  await ctl(b, () => document.querySelector("#barra-huecos .bh[data-fila='0'][data-hueco='0']").click());
  await esperar(b, () => globalThis.__numinia.cogibles.mias().length === 0, null, 8000).catch(() => {});
  await esperar(b, ([id]) => { const c = globalThis.__numinia.cogibles.lista().find((x) => x.id === id); return !!c && c.portador === -1 && c.radio > 0; }, [boton.key], 20000).catch(() => {});
  const caeB = await cosa(b, boton.key), lejosB = caeB ? Math.hypot(caeB.x - antesB.x, caeB.z - antesB.z) : 0;
  nota("móvil: lanzada", { caeB, lejos: r2(lejosB) });
  afirma((await mias(b)).length === 0 && lejosB > 2 && lejosB < 30, "phone: the Throw button threw it, it landed metres away", { caeB, lejosB });
  await foto(b, "5b-movil-lanzada");
  await b.close();

  // ── VR ──
  const v = await abrir({ viewport: { width: 640, height: 400 } }, true);
  nota("VR: caminar", { dist: await caminar(v, -3.9, 7.75, 0.5) }); // midway between the Green ball (z 6.5) and the House block (z 9), 1.4 m from each: the walk may stop 0.5 m short of its mark and a thing is out of reach beyond 2 m (a stop 2.008 m from the block failed the ray step)
  await esperar(v, () => getComputedStyle(document.getElementById("vr")).display !== "none", null, 8000);
  await esperar(v, () => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, 20000).catch(() => {});
  await ctl(v, () => document.getElementById("vr").click());
  await esperar(v, () => globalThis.__numinia.view.vr.active, null, 15000);
  await esperar(v, () => globalThis.__numinia.view.vr.estadoPaneles().extras === true, null, 20000);
  await v.waitForTimeout(900);
  await esperar(v, () => { const e = globalThis.__numinia.view.manos.estado(); return e.der?.tipo === "mando" && e.izq?.tipo === "mando"; }, null, 8000);
  const dentro = await yo(v);
  nota("VR: dentro", { yo: dentro });
  // everything far: both hands 1.5 m up, away from the things
  await ctl(v, ([x, z]) => { globalThis.__poner(globalThis.__iwer.controllers.right, [x + 0.5, 1.3, z - 1.0]); globalThis.__poner(globalThis.__iwer.controllers.left, [x - 0.5, 1.3, z - 1.0]); }, [dentro.x, dentro.z]);
  await v.waitForTimeout(300);
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 1));
  await v.waitForTimeout(500);
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 0));
  afirma((await mias(v)).length === 0, "VR: a grip with the hand far from every thing takes nothing", await mias(v));
  // right hand TOUCHES the Green ball (centre y = escala / 2 = 0.175) and squeezes
  await ctl(v, () => globalThis.__poner(globalThis.__iwer.controllers.right, [-4.5, 0.2, 6.5]));
  await v.waitForTimeout(400);
  const cand = await ctl(v, () => { const e = globalThis.__numinia.view.manos.estado(); return e.der; });
  nota("VR: mano en la bola", { cand });
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 1));
  await esperar(v, () => globalThis.__numinia.cogibles.mias().length === 1, null, 8000).catch(() => {});
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 0));
  afirma((await mias(v)).join() === "esfera-verde", "VR: the grip next to the Green ball takes it (the server hands it over)", await mias(v));
  await foto(v, "6-vr-agarre");
  // one thing in hand: it has to be let go (the Bag's Drop, the page's Q, /soltar or an agent) before the next
  afirma((await ctl(v, () => globalThis.__numinia.cogibles.soltar().ok)), "VR: Drop sent", null);
  await esperar(v, () => globalThis.__numinia.cogibles.mias().length === 0, null, 8000).catch(() => {});
  afirma((await mias(v)).length === 0, "VR: let go", await mias(v));
  // the left hand POINTS at the House block from 1.4 m (the ray goes along -z from the hand) and the trigger asks
  await ctl(v, () => { globalThis.__poner(globalThis.__iwer.controllers.right, [-3.0, 1.3, 7.0]); globalThis.__poner(globalThis.__iwer.controllers.left, [-4.5, 0.3, 10.6]); });
  await v.waitForTimeout(500);
  const apunta = await ctl(v, () => globalThis.__numinia.view.manos.estado().izq);
  nota("VR: rayo", { apunta });
  await ctl(v, () => globalThis.__iwer.controllers.left.updateButtonValue("trigger", 1));
  await esperar(v, () => globalThis.__numinia.cogibles.mias().length === 1, null, 8000).catch(() => {});
  await ctl(v, () => globalThis.__iwer.controllers.left.updateButtonValue("trigger", 0));
  afirma((await mias(v)).join() === "bloque", "VR: the ray on the House block + trigger takes it", { m: await mias(v), apunta });
  await foto(v, "7-vr-rayo");
  // VR throw (TIR1): the block is in hand. A hand that opens its grip standing still throws nothing; one that opens it moving sends the thing the way it moved.
  await v.waitForTimeout(1200); // the throw's code is fetched with the first thing in hand, and a grip within 0.5 s of the take is the take's own
  const hacia = await yo(v);
  await ctl(v, ([x, z]) => { globalThis.__poner(globalThis.__iwer.controllers.right, [x + 0.5, 1.3, z + 0.5]); }, [hacia.x, hacia.z]);
  await v.waitForTimeout(400);
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 1)); await v.waitForTimeout(400);
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 0)); await v.waitForTimeout(600);
  afirma((await mias(v)).join() === "bloque", "VR: a grip opened with the hand still throws nothing", await mias(v));
  await ctl(v, () => globalThis.__iwer.controllers.right.updateButtonValue("squeeze", 1)); await v.waitForTimeout(400);
  // swing the hand 4 m/s along -x for 0.4 s (stepped from inside the page so a slow headless frame still sees a smooth path), opening the grip at the end
  await ctl(v, () => new Promise((fin) => {
    const c = globalThis.__iwer.controllers.right, p0 = c.position.clone ? c.position.clone() : { x: c.position.x, y: c.position.y, z: c.position.z }, t0 = performance.now();
    const id = setInterval(() => { const dt = (performance.now() - t0) / 1000; c.position.set(p0.x - 4 * dt, p0.y, p0.z); if (dt >= 0.4) { clearInterval(id); c.updateButtonValue("squeeze", 0); fin(); } }, 10);
  }));
  const dejadaVR = await esperar(v, () => globalThis.__numinia.cogibles.mias().length === 0, null, 6000).then(() => true).catch(() => false);
  await esperar(v, ([id]) => { const c = globalThis.__numinia.cogibles.lista().find((x) => x.id === id); return !!c && c.portador === -1 && c.radio > 0; }, ["bloque"], 20000).catch(() => {});
  const caeV = await cosa(v, "bloque");
  nota("VR: lanzar", { dejadaVR, caeV, hacia });
  afirma(dejadaVR && caeV?.portador === -1 && caeV.radio > 0 && Math.hypot(caeV.x - hacia.x, caeV.z - hacia.z) > 2, "VR: a grip opened while the hand swings sends the block flying; it lands away from where I stand", { caeV, hacia });
  await v.close();
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) {
  out.excepcion = String(e?.stack ?? e).slice(0, 1500);
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {});
cerrar(procs);
await new Promise((r) => setTimeout(r, 400));
process.exit(ok ? 0 : 1);

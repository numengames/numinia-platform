// e2e leg (CAP1): the box of capsules in a real page. Starts its OWN server (a copy of the qa-range template with the piece on, nobody
// else's world) and page on E2E_SERVER_PORT / E2E_VITE_PORT. Person A opens the Bag's «Capsules» tab and throws a fishing pond with the KEYBOARD (Tab-less:
// focus + Enter), and the page sees what the server decided: a temporary pond 5 m ahead of where the camera looks (a site of the fishing piece
// and a card of the box, with its owner), the arc and the puff drawn, the tab showing it out, «Pick up all (1)» and the throws locked. An agent's
// verb with a capsule already out is refused in words. Person B, who stands in the same spot, throws a dartboard and is told «no, another
// activity is too close» (the server's reason, in the page). A picks the pond up: site and card are gone and the box is whole again. B throws
// its dartboard (A sees it come and the puff) and then LEAVES: the board folds by itself on the server and A sees it go. C, with the system's
// «reduce motion» on, throws a pond and folds it: no arc, a short fade, the same result. No page error.
// One screenshot with the pond unfolded if SHOTS=<folder> (capsulas-estanque.png). Everybody appears on open ground of the GAMES district
// (the range's arrival plaza is painted 3 cm above the ground and would hide the water of a pond thrown on it: a quirk of the range's marks, not of the piece).
// Everything printed with «headless» is a number of a headless page on localhost, not of a phone or a headset.
// Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearNota, yo } from "./_arnes.mjs";
import { DISTANCIA_LANZAR_M } from "../../features/capsulas/feature.ts";
import { SEPARACION_MIN_M } from "../../features/colocar.ts";
import { teclas } from "../../apps/plaza/teclas.ts";
import { TIPOS } from "../../features/capsulas/tipos.ts";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9810), VP = Number(process.env.E2E_VITE_PORT ?? 9811);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-capsulas-"));
// The disposable two-port fixture needs no local mirror or single-origin embed host.
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true, filter: path => !path.endsWith(join("entorno", "espejo.json")) });
writeFileSync(join(tmp, "mundo/entorno/capsulas.json"), JSON.stringify({ schema: "numinia-engine/capsulas@1", activa: true }));
{ // everybody appears on open ground east of the GAMES district: the range's arrival plaza is painted 3 cm above the ground and would hide a pond's water (2 cm)
  const f = join(tmp, "mundo/entorno/entorno.json"), e = JSON.parse(readFileSync(f, "utf8"));
  e.aparicion = { x: 45, z: 60, radio: 1, giro: 0 };
  writeFileSync(f, JSON.stringify(e, null, 2));
}
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const esperar = async (p, fn, arg, ms = 20000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

/** What the page knows of a feature's shared state: [{ id, ...fields }]. */
const estado = (p, f) => p.evaluate((f) => [...globalThis.__numinia.session.features.stateOf(f).entries()].map(([k, v]) => ({ id: k, ...v })), f);
/** The box as a person sees it: the Bag's «Capsules» tab (rows and «Pick up all»), plus the counters and status line of the invisible host. */
const panel = (p) => p.evaluate(() => {
  const q = document.getElementById("capsulas-panel");
  if (!q) return null;
  const bolsa = document.getElementById("inventario");
  const todas = [...(bolsa?.querySelectorAll('[role="tabpanel"] button') ?? [])].find(b => /^(Recoger todas|Pick up all) \(/.test(b.textContent));
  const lanzadores = [...(bolsa?.querySelectorAll('button[aria-label^="Throw a capsule:"], button[aria-label^="Lanzar una cápsula:"]') ?? [])];
  const tipos = [...(bolsa?.querySelectorAll('[role="tabpanel"] [data-tipo]') ?? [])].map(f => {
    const fila = f.querySelector("button[aria-current]"), nombre = fila.querySelector("small").previousElementSibling.textContent;
    const lanzar = lanzadores.find(b => b.getAttribute("aria-label").endsWith(`: ${nombre}`));
    if (!lanzar) throw Error(`Missing throw action for ${nombre}`);
    return { tipo: f.dataset.tipo, bloqueada: lanzar.disabled, texto: nombre, linea: fila.querySelector("small").textContent };
  });
  return { abierta: bolsa?.open === true, tipos, todas: todas ? { texto: todas.textContent, bloqueada: todas.disabled } : null, estado: q.textContent, vuelos: Number(q.dataset.vuelos), bocanadas: Number(q.dataset.bocanadas) };
});
/** Nothing of this person's is out, as the tab shows it: every row throwable, none «out», «Pick up all» disabled. */
const cajaEntera = (pa) => !!pa && pa.tipos.length > 0 && pa.tipos.every((t) => !t.bloqueada && !/\d+ (out|fuera)/.test(t.linea)) && pa.todas?.bloqueada === true;
/** The Bag (I) on its «Capsules» tab, the only place a capsule is thrown from on the screen (apps/plaza/capsulas-bolsa.ts). */
async function abrirCapsulas(p) {
  if (await p.evaluate(() => !document.getElementById("inventario")?.open)) await p.keyboard.press(teclas.principal("bolsa"));
  await p.click('#inventario [data-filtro="capsulas"]', { timeout: 15000 });
  await p.waitForSelector('#inventario [data-tipo] button[aria-current="true"]', { timeout: 15000 });
}
async function cerrarBolsa(p) {
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => !document.getElementById("inventario")?.open, null, { timeout: 5000 });
}
/** The words reach the person: the announcement's live region (the status line of the host is invisible). */
const dicho = (p, re) => esperar(p, (re) => new RegExp(re).test(document.getElementById("avisos")?.textContent + " " + document.getElementById("avisos-urgentes")?.textContent), re.source, 10000);
/** A new person (its own browser context = its own guest), in the world, with its loading screen gone. */
async function entrar(nombre, opciones = {}) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 }, ...opciones });
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${nombre}: ${String(e)}`));
  p.on("crash", () => errors.push(`${nombre}: page crash`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${nombre} console: ${m.text().slice(0, 200)}`); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  await p.waitForFunction(() => { const c = document.getElementById("carga"); return !c || c.hidden; }, null, { timeout: 90000 });
  // the box is a lazy chunk the page fetches only once the world says the capsules are on: wait for its (invisible) host
  const hay = await esperar(p, () => !!document.getElementById("capsulas-panel"), null, 90000);
  afirma(hay, `${nombre}: the box loaded (the world has the capsules on)`, await panel(p));
  return { ctx, p };
}
/** Open the Bag's tab and press a capsule's «Throw» with the KEYBOARD: focus + Enter. */
async function lanzarConTeclado(p, tipo) {
  await abrirCapsulas(p);
  await p.locator(`#inventario [data-tipo="${tipo}"] button`).press("Enter");
  await p.locator("#inventario").getByRole("button", { name: /^(Throw a capsule:|Lanzar una cápsula:)/ }).press("Enter");
}

let ok = false;
try {
  // ---- A: the box, the throw, the pond ----
  const A = await entrar("A");
  const a = A.p;
  await a.waitForTimeout(1500); // settle: first snapshots, the spawn correction
  await abrirCapsulas(a);
  let pa = await panel(a);
  nota("A's box", pa);
  afirma(pa?.tipos.map(t => t.tipo).join() === TIPOS.join(), "the box offers every registered kind in order (pond, dartboard and hoop)", pa?.tipos);
  afirma(cajaEntera(pa), "nothing is out yet: both capsules can be thrown, «Pick up all» is disabled", pa);
  afirma(!(await estado(a, "pesca")).some((s) => s.id.startsWith("cap-")) && (await estado(a, "capsulas")).length === 0, "no capsule unfolded yet", null);
  const antes = await yo(a);
  const tT = Date.now();
  await lanzarConTeclado(a, "estanque");
  const llego = await esperar(a, () => [...globalThis.__numinia.session.features.stateOf("pesca").keys()].some((k) => k.startsWith("cap-")), null, 20000);
  const desplegar_ms = Date.now() - tT;
  afirma(llego, "the pond unfolded: the page was told a temporary site of the fishing piece (cap-…)", { pesca: await estado(a, "pesca"), panel: await panel(a), yo: await yo(a) });
  const estanque = (await estado(a, "pesca")).find((s) => s.id.startsWith("cap-"));
  const tarjetas = await estado(a, "capsulas");
  nota("the pond unfolded (headless: Enter on the button → the page's state)", { desplegar_ms, estanque, tarjetas });
  afirma(tarjetas.length === 1 && tarjetas[0].tipo === "estanque" && String(tarjetas[0].dueno).length > 0 && tarjetas[0].id === estanque?.id, "one card in the world: a pond capsule with its owner, the same id as the fishing site", tarjetas);
  const despues = await yo(a);
  if (estanque) {
    const d = Math.hypot(estanque.x - despues.x, estanque.z - despues.z);
    afirma(Math.abs(d - DISTANCIA_LANZAR_M) <= 0.8, `the pond is ${DISTANCIA_LANZAR_M} m from the person (the server picked the spot ahead)`, r2(d));
    const pt = await a.evaluate((c) => globalThis.__numinia.view.puntoEnPantalla(c.x, c.y, c.z), { x: estanque.x, y: tarjetas[0]?.y ?? 0, z: estanque.z });
    const { width: w, height: h } = a.viewportSize();
    afirma(!!pt && Math.abs(pt.x - w / 2) <= w * 0.25 && pt.y > 0 && pt.y < h, "the pond is where the camera looks (on the screen, near the middle), not behind or to the side", pt);
  }
  afirma(Math.hypot(despues.x - antes.x, despues.z - antes.z) < 0.5, "throwing does not move the person", [antes, despues]);
  const dibujado = await esperar(a, () => { const q = document.getElementById("capsulas-panel"); return Number(q?.dataset.vuelos) >= 1 && Number(q?.dataset.bocanadas) >= 1; }, null, 10000);
  pa = await panel(a);
  afirma(dibujado, "the arc and the puff were drawn (the panel counted a flight and a puff)", pa);
  const suFila = pa?.tipos.find((t) => t.tipo === "estanque");
  afirma(/estanque|pond/i.test(suFila?.texto ?? "") && /1 (out|fuera)/.test(suFila?.linea ?? "") && /\(1\)/.test(pa?.todas?.texto ?? "") && pa?.todas?.bloqueada === false && pa?.tipos.every((t) => t.bloqueada), "the tab says the pond is out, offers «Pick up all (1)» and locks the throws while one is out", pa);
  nota("A's box with the pond out", pa);
  // an agent's verb (no gesture) with a capsule already out: refused, in words
  await a.evaluate(() => globalThis.__numinia.session.features.send("capsulas", "lanzar", { tipo: "diana", mira: 0 }));
  const dijo = await esperar(a, () => /already have a capsule out|Ya tienes una cápsula fuera/.test(document.getElementById("capsulas-panel")?.textContent ?? ""), null, 10000);
  afirma(dijo, "a second throw with one out is refused in words (the server's reason)", (await panel(a))?.estado);
  afirma(await dicho(a, /already have a capsule out|Ya tienes una cápsula fuera/), "the person is told: the refusal is announced", await a.evaluate(() => document.getElementById("avisos")?.textContent));
  await cerrarBolsa(a);
  // the pond is drawn in the world: the lazy 3D of the fishing piece is loaded, give it a moment to draw the new site
  await esperar(a, () => !!globalThis.__numinia.pescaPagina?.(), null, 30000);
  await a.waitForTimeout(2500);
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/capsulas-estanque.png` });

  // ---- B: the same spot, so «another activity is too close» ----
  const B = await entrar("B");
  const b = B.p;
  await b.waitForTimeout(1000);
  afirma((await estado(b, "capsulas")).length === 1, "B sees A's capsule (a card in the zone)", await estado(b, "capsulas"));
  await abrirCapsulas(b);
  await b.click('#inventario [data-tipo="diana"] button');
  await b.locator("#inventario").getByRole("button", { name: /^(Throw a capsule: .*dart|Lanzar una cápsula: .*diana)/i }).click();
  const cerca = `(less than|menos de) ${SEPARACION_MIN_M} m`;
  const no = await esperar(b, re => new RegExp(re).test(document.getElementById("capsulas-panel")?.textContent ?? ""), cerca, 10000);
  afirma(no, `B is told «no»: another activity is less than ${SEPARACION_MIN_M} m away, and how to fix it`, (await panel(b))?.estado);
  afirma(await dicho(b, new RegExp(cerca)), "B is told: the refusal is announced", await b.evaluate(() => document.getElementById("avisos")?.textContent));
  nota("B refused", { estado: (await panel(b))?.estado });
  afirma((await estado(b, "capsulas")).length === 1 && cajaEntera(await panel(b)), "the refusal left nothing half-made: still only A's capsule, B has nothing out", await estado(b, "capsulas"));

  // ---- A picks the pond up ----
  await abrirCapsulas(a);
  await a.locator("#inventario").getByRole("button", { name: /^(Pick up all|Recoger todas) \(1\)$/ }).press("Enter");
  const plegado = await esperar(a, () => ![...globalThis.__numinia.session.features.stateOf("pesca").keys()].some((k) => k.startsWith("cap-")) && globalThis.__numinia.session.features.stateOf("capsulas").size === 0, null, 15000);
  afirma(plegado, "the pond folded: the fishing site and the card are gone", [await estado(a, "pesca"), await estado(a, "capsulas")]);
  await a.locator('#inventario [role="tabpanel"] button:disabled').filter({ hasText: /^(Pick up all|Recoger todas) \(0\)$/ }).waitFor({ state: "attached", timeout: 8000 });
  pa = await panel(a);
  afirma(cajaEntera(pa), "the box is whole again: «Pick up all» disabled, both capsules can be thrown", pa);
  nota("A's box after folding", pa);
  const sinTarjeta = await esperar(b, () => globalThis.__numinia.session.features.stateOf("capsulas").size === 0, null, 10000);
  afirma(sinTarjeta, "B sees A's capsule fold", await estado(b, "capsulas"));

  // ---- B throws a dartboard (A sees it), then leaves: it folds by itself ----
  await abrirCapsulas(b);
  await b.click('#inventario [data-tipo="diana"] button');
  await b.locator("#inventario").getByRole("button", { name: /^(Throw a capsule: .*dart|Lanzar una cápsula: .*diana)/i }).click();
  const dianaB = await esperar(a, () => [...globalThis.__numinia.session.features.stateOf("dardos").keys()].some((k) => k.startsWith("cap-")), null, 20000);
  afirma(dianaB, "A sees B's dartboard unfold (a temporary site of the darts piece)", await estado(a, "dardos"));
  const vistas = await estado(a, "capsulas");
  afirma(vistas.length === 1 && vistas[0].tipo === "diana", "A sees one card: B's dartboard capsule", vistas);
  nota("B's dartboard seen by A", { tarjetas: vistas, panelA: await panel(a) });
  await B.ctx.close(); // B leaves
  const sale = await esperar(a, () => ![...globalThis.__numinia.session.features.stateOf("dardos").keys()].some((k) => k.startsWith("cap-")) && globalThis.__numinia.session.features.stateOf("capsulas").size === 0, null, 20000);
  afirma(sale, "B left and its dartboard folded by itself: site and card are gone", [await estado(a, "dardos"), await estado(a, "capsulas")]);

  // ---- C, with the system's «reduce motion» on: the same throw, no arc, only a short fade where it landed; the server decides the same ----
  const C = await entrar("C", { reducedMotion: "reduce" });
  const c = C.p;
  await c.waitForTimeout(1000);
  await lanzarConTeclado(c, "estanque");
  const llegoC = await esperar(c, () => [...globalThis.__numinia.session.features.stateOf("pesca").keys()].some((k) => k.startsWith("cap-")), null, 20000);
  afirma(llegoC, "reduced motion: the pond unfolds just the same (the server decides, not the page)", await estado(c, "pesca"));
  await esperar(c, () => Number(document.getElementById("capsulas-panel")?.dataset.bocanadas) >= 1, null, 10000);
  const pc = await panel(c);
  nota("C (reduced motion): the pond is out", pc);
  afirma(pc?.vuelos === 0 && pc?.bocanadas >= 1, "reduced motion: no arc was flown (0 flights) and a short fade was drawn where it landed (a puff was counted)", pc);
  await abrirCapsulas(c);
  await c.locator("#inventario").getByRole("button", { name: /^(Pick up all|Recoger todas) \(1\)$/ }).press("Enter");
  const plegadoC = await esperar(c, () => ![...globalThis.__numinia.session.features.stateOf("pesca").keys()].some((k) => k.startsWith("cap-")) && globalThis.__numinia.session.features.stateOf("capsulas").size === 0, null, 15000);
  afirma(plegadoC, "reduced motion: the pond folds back (site and card gone)", [await estado(c, "pesca"), await estado(c, "capsulas")]);
  await C.ctx.close();
  await A.ctx.close();

  out.errors = errors;
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) { fallos.push({ que: "the leg threw", dato: String(e?.stack ?? e).slice(0, 700) }); }
await browser.close().catch(() => {});
cerrar(procs);
console.log(JSON.stringify(out, null, 1));
if (!ok) for (const x of procs) console.log(`--- ${x.nombre} log (tail) ---\n${x.log().split("\n").slice(-14).join("\n")}`);
process.exit(ok ? 0 : 1);

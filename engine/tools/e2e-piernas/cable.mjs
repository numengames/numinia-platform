// e2e leg (D-041 «el cable», historia 6): end to end, in a REAL browser — not the headless in-memory world of
// test/disparadores.test.ts (stories 1-2). Starts its OWN server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT,
// default 8798 / 5180) on a throwaway world: entorno.json, disparadores.json with ONE button («rojo», cooldown 4 s (a slow page can stall 1-2 s between the press and the panel reading it),
// one receiver `muestra` on an object named «Farola» that starts hidden) and datos/objetos.json with that object plus a second one («Lampara», visible) for the dropdown to offer.
// Builder A (MOTOR_CONSTRUIR=todos, so the «historia 5» read panel shows): sees the cable panel list the button as
// «listo», walks up, presses E («E: pulsar», the same prompt as pesca/huecos), the server flips Farola's `oculto` to
// false for everyone (checked on B too, a second tab that never built anything) and the panel now shows «en espera».
// A second E inside the 4 s cooldown is refused («Todavía no…»); after it passes, «Probar» in the panel (not walking
// up: the point of the list) fires it again and the usage count goes up. Env: SHOTS=<folder> saves pictures. Prints
// JSON; exit 0 only when all is right.
import { probarPasos } from "./cable-pasos.mjs";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearArrancar, crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8798), VP = Number(process.env.E2E_VITE_PORT ?? 5180);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

// ---- the throwaway world: one button wired to show a hidden «Farola» (features/disparadores, D-041) ----
const BLOQUE = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588"; // features/objetos/biblioteca.json «Bloque» (CC0)
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-cable-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
// spawn right next to the button (alcance 2 m default): no locomotion needed to press it, only `pulsar` itself
// (radio is a half-side in metres, min 1: entorno/esquema.ts APARICION_RADIO_MIN — a corner is at most √2 m away)
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 3, z: 0, radio: 1 } }, null, 2));
writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({
  disparadores: [{ id: "rojo", nombre: "Botón rojo", tipo: "boton", x: 3, z: 0, frase: "E: pulsar", cooldown: 4, receptores: [{ accion: "muestra", objeto: "Farola" }] }],
}, null, 2));
const farola = { modelo: BLOQUE, x: 3, y: 1, z: 2, rx: 0, ry: 0, rz: 0, sx: 0.4, sy: 1, sz: 0.4, nombre: "Farola", decorado: false, fijado: true, animar: false,
  tipo: "modelo", ext: "glb", oculto: true, volumen: 1, solido: false, bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: "burbuja", radio: 8, huecoAncho: 0, huecoAlto: 0, huecoLleno: false };
writeFileSync(join(datos, "objetos.json"), JSON.stringify({ schema: "numinia-engine/datos@1", feature: "objetos", version: 5, savedAt: new Date().toISOString(), state: [["f1", { value: farola, at: { x: 3, z: 2 } }], ["f2", { value: { ...farola, nombre: "Lampara", oculto: false, x: 6, z: 2 }, at: { x: 6, z: 2 } }]], store: [["siguiente", 3]] }));

const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "", MOTOR_CONSTRUIR: "todos" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP), PLAZA_SERVER_PORT: String(SP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 }, locale: "es-ES" });
  const open = async () => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
    // Draw fewer pixels on the two software-rendered tabs; the editor keeps its full CSS size.
    await p.evaluate(() => { const v = globalThis.__numinia.view; v.power.setResolucion(0.25); v.applyPixelRatio(); });
    return p;
  };
  const a = await open(), b = await open();
  const farolaOculta = (p) => p.evaluate(() => globalThis.__numinia.session.features.stateOf("objetos").get("f1")?.oculto);
  const panel = (p) => p.locator("#lista-cable[open] #cable-panel").isVisible();
  const fila = (p) => p.evaluate(() => document.getElementById("cable-lista")?.textContent ?? "");
  const foto = async (n) => { if (SHOTS) await a.screenshot({ path: `${SHOTS}/cable-${n}.png` }); };

  await sleep(500); // the build panel (and the cable list in it) mounts once the «permiso» event arrives
  nota("0 ambos arrancan", { oculta0: await farolaOculta(a) });
  if (!(await farolaOculta(a))) throw new Error("Farola debería empezar oculta");

  // 1) builder A sees the cable panel (historia 5): the button listed, listo
  await a.bringToFront();
  await a.locator("#carga").waitFor({ state: "hidden" });
  await a.keyboard.press("KeyB");
  await a.locator("#dock-cable").click();
  const lirojo = a.locator('#cable-lista [data-cable="rojo"]');
  await lirojo.locator("[data-elegir]").click();
  const vistaA = await panel(a);
  const textoInicial = await fila(a);
  nota("1 panel del constructor", { vistaA, textoInicial });
  if (!vistaA) throw new Error("el panel del constructor no se ve para quien construye");
  if (!/Botón · Botón rojo.*listo/.test(textoInicial)) throw new Error(`fila inesperada: ${textoInicial}`);

  // 1b) historias B + C (cable sin JSON): the cable reads as a sentence (the group's aria-label, in order) made of
  // dropdowns, and its JSON is folded in a closed «Ver datos»
  if (await lirojo.locator("ol.cable-cadena > li").count() !== 1) throw new Error("Missing ordered step");
  await lirojo.getByRole("button", { name: "Abrir detalle del paso 1" }).press("Enter");
  const frase = await a.evaluate(() => ({ f: document.querySelector("#cable-lista .cable-cadena")?.getAttribute("aria-label") ?? "", abierto: document.querySelector("#cable-lista details.cable-datos")?.open, resumen: document.querySelector("#cable-lista details.cable-datos summary")?.textContent,
    selects: [...document.querySelectorAll("#cable-lista li:first-child .cable-frase select")].map((x) => x.getAttribute("aria-label") + "=" + x.value), sinEtiqueta: [...document.querySelectorAll("#cable-lista select, #cable-lista input:not([type=checkbox])")].filter((x) => !x.getAttribute("aria-label")).length }));
  nota("1b frase en huecos y «Ver datos» cerrado", frase);
  if (frase.f !== "Cuando alguien pulse “Botón rojo”: 1, muestra “Farola”. Para volver a pulsar: 4 s.") throw new Error(`frase inesperada: ${frase.f}`);
  if (frase.abierto !== false || frase.resumen !== "Ver datos") throw new Error(`«Ver datos» debería estar cerrado: ${JSON.stringify(frase)}`);
  if (frase.sinEtiqueta !== 0 || !frase.selects.includes("Objeto de la acción 1=Farola") || !frase.selects.includes("Para volver a pulsar=4")) throw new Error(`huecos inesperados: ${JSON.stringify(frase)}`);

  // 2) presses it (the point of the cable: the prompt and the send live in interactuar.ts for a visitor; here the
  // controller's own `pulsar`, exactly what that prompt calls) — Farola appears for A AND for B (never touched the panel)
  await a.bringToFront();
  const r1 = await a.evaluate(() => globalThis.__numinia.disparadores.pulsar("rojo"));
  await a.waitForFunction(() => globalThis.__numinia.session.features.stateOf("objetos").get("f1")?.oculto === false, null, { timeout: 5000 });
  // Read the pending state and press again before waiting on B or taking a screenshot.
  const { textoListo, rechazo } = await a.evaluate(async () => {
    const d = globalThis.__numinia.disparadores;
    const textoListo = document.getElementById("cable-lista").textContent;
    // The feature log is a bounded ring. Listen for this press instead of waiting for its length to grow.
    const rechazo = await new Promise(resolve => {
      const baja = d.alResponder(r => { clearTimeout(timer); baja(); resolve(r); });
      const timer = setTimeout(() => { baja(); resolve(null); }, 4000);
      d.pulsar("rojo");
    });
    return { textoListo, rechazo };
  });
  await b.waitForFunction(() => globalThis.__numinia.session.features.stateOf("objetos").get("f1")?.oculto === false, null, { timeout: 5000 });
  nota("2 pulsado: Farola aparece en A y B", { r1, textoListo, ocultaB: await farolaOculta(b) });
  if (!r1.ok) throw new Error(`pulsar rechazado: ${JSON.stringify(r1)}`);
  if (await farolaOculta(b)) throw new Error("B no vio aparecer la Farola");
  if (!/en espera/.test(textoListo)) throw new Error(`el panel no muestra «en espera»: ${textoListo}`);
  await foto(1);

  // 3) a second press inside the 4 s cooldown is refused
  nota("3 cooldown rechaza", { rechazo });
  if (rechazo?.que !== "no" || !/Todavía no/.test(rechazo.motivo)) throw new Error(`un segundo disparo dentro del cooldown debería rechazarse: ${JSON.stringify(rechazo)}`);

  // 4) after the cooldown, «Probar» in the panel fires it again (the point of the list: no need to walk up)
  await sleep(4300);
  await lirojo.locator(".cable-probar").click();
  await lirojo.getByText(/Usos: 2/).waitFor({ timeout: 5000 });
  const textoTrasProbar = await fila(a);
  nota("4 «Probar» desde el panel", { textoTrasProbar });
  if (!/Usos: 2/.test(textoTrasProbar)) throw new Error(`«Probar» no disparó una segunda vez: ${textoTrasProbar}`);
  await foto(2);

  // 4b) historia C (cable sin JSON): drive the REAL dropdowns — change what «rojo» shows (Farola → Lampara, a second
  // object that exists in the world), wait to 5 s and make it one-use, save, and read the server's state back on A and B.
  // Then a server refusal (an empty link) must show in Spanish next to the control, and the state must stay as it was.
  await lirojo.locator(".cable-frase").waitFor();
  const opciones = await lirojo.locator('select[aria-label="Objeto de la acción 1"] option').evaluateAll((os) => os.map((o) => o.value));
  if (!opciones.includes("Lampara") || !opciones.includes("Farola")) throw new Error(`el desplegable de objetos debería traer los del mundo: ${opciones}`);
  await lirojo.locator('select[aria-label="Objeto de la acción 1"]').selectOption("Lampara");
  await lirojo.locator('select[aria-label="Para volver a pulsar"]').selectOption("5");
  await lirojo.locator('[data-k="unSoloUso:-1"]').check();
  await lirojo.locator(".cable-guardar-frase").click();
  const estadoRojo = (p) => p.evaluate(() => { const d = globalThis.__numinia.disparadores.lista().find((x) => x.id === "rojo"); return { r: d.receptores, cooldown: d.cooldown, unSoloUso: d.unSoloUso }; });
  await a.waitForFunction(() => globalThis.__numinia.disparadores.lista().find((x) => x.id === "rojo")?.receptores[0]?.objeto === "Lampara", null, { timeout: 5000 });
  await b.waitForFunction(() => globalThis.__numinia.disparadores.lista().find((x) => x.id === "rojo")?.receptores[0]?.objeto === "Lampara", null, { timeout: 5000 });
  await sleep(300);
  const trasEditar = { a: await estadoRojo(a), b: await estadoRojo(b), nota: await lirojo.locator(".cable-nota:not(.cable-informe)").textContent(), frase: await lirojo.locator(".cable-cadena").getAttribute("aria-label") };
  nota("4b editar con los desplegables: el servidor cambia el cable para A y B", trasEditar);
  if (trasEditar.a.cooldown !== 5 || trasEditar.a.unSoloUso !== true || trasEditar.b.r[0].objeto !== "Lampara") throw new Error(`el cambio no llegó: ${JSON.stringify(trasEditar)}`);
  if (trasEditar.frase !== "Cuando alguien pulse “Botón rojo”: 1, muestra “Lampara”. Solo funciona una vez.") throw new Error(`frase tras editar: ${trasEditar.frase}`);
  if (await a.locator(".cable-voz").textContent() !== `Cable guardado. ${trasEditar.frase}`) throw new Error("Wrong saved announcement");
  if (!/Cable guardado/.test(trasEditar.nota)) throw new Error(`no dijo que se guardó: ${trasEditar.nota}`);
  await foto(3);
  // the server refuses a bad link and says why, next to the control; nothing changes
  await lirojo.locator('select[aria-label="Qué hace la acción 1"]').selectOption("abre_enlace");
  await lirojo.locator(".cable-guardar-frase").click();
  await lirojo.locator(".cable-error", { hasText: "https://" }).waitFor({ timeout: 5000 });
  const invalido = await lirojo.locator('input[aria-label^="Enlace de la acción 1"]').getAttribute("aria-invalid");
  const sigue = await estadoRojo(a);
  nota("4c el servidor rechaza un enlace sin https y lo dice junto al control", { invalido, sigue });
  if (invalido !== "true" || sigue.r[0].objeto !== "Lampara") throw new Error(`el rechazo debería marcar el control y no cambiar nada: ${JSON.stringify({ invalido, sigue })}`);
  await foto(4);
  await lirojo.locator('select[aria-label="Qué hace la acción 1"]').selectOption("muestra");
  await lirojo.locator('select[aria-label="Objeto de la acción 1"]').selectOption("Farola");
  await lirojo.locator(".cable-guardar-frase").click();
  await a.waitForFunction(() => globalThis.__numinia.disparadores.lista().find((x) => x.id === "rojo")?.receptores[0]?.objeto === "Farola", null, { timeout: 5000 });
  await a.keyboard.press("Escape");

  // 5) historia A (cable sin JSON): «+ Nuevo cable» creates a cable live (B sees it without touching anything), and
  // «Borrar» asks first, then removes it for both. Builder mode on + the Cable drawer open, as a person would.
  await a.locator("#dock-cable").click();
  const ids = (p) => p.evaluate(() => globalThis.__numinia.disparadores.lista().map((d) => d.id).sort().join());
  await a.locator("#cable-nuevo").click();
  await sleep(300);
  if ((await ids(a)).includes("cable-1")) throw new Error("«+ Nuevo cable» no debería crear nada hasta pulsar «Crear cable»");
  await a.screenshot({ path: SHOTS ? `${SHOTS}/C-nuevo-cable.png` : undefined }).catch(() => {});
  await a.locator(".cable-borrador .cable-crear").click();
  await a.waitForFunction(() => globalThis.__numinia.disparadores.lista().some((d) => d.id === "cable-1"), null, { timeout: 5000 });
  await b.waitForFunction(() => globalThis.__numinia.disparadores.lista().some((d) => d.id === "cable-1"), null, { timeout: 5000 });
  await sleep(300);
  const creado = await fila(a);
  nota("5 «+ Nuevo cable» crea un cable para A y B", { creado, idsB: await ids(b) });
  if (!/Botón · Cable 1/.test(creado)) throw new Error(`el cable nuevo no sale en el panel: ${creado}`);
  await a.screenshot({ path: SHOTS ? `${SHOTS}/A-panel-cable.png` : undefined }).catch(() => {});
  // Both trash buttons ask before changing a draft or deleting a saved rule.
  const ventana = a.locator("#lista-cable");
  const normal = await ventana.boundingBox();
  await ventana.getByRole("button", { name: "Pantalla completa", exact: true }).press("Enter");
  const completa = await ventana.boundingBox();
  if (completa.x !== 12 || completa.width !== a.viewportSize().width - 24) throw new Error("Wrong expanded width");
  await ventana.getByRole("button", { name: "Salir de pantalla completa" }).click();
  if (JSON.stringify(await ventana.boundingBox()) !== JSON.stringify(normal)) throw new Error("Window not restored");
  const fila1 = a.locator('#cable-lista [data-cable="cable-1"]');
  await fila1.locator("[data-elegir]").click();
  const preguntar = async (nombre, objetivo) => {
    const boton = fila1.getByRole("button", { name: nombre, exact: true });
    // the one tooltip (apps/plaza/tip.ts): the name lives in data-tip, never in the native title
    if (await boton.getAttribute("data-tip") !== nombre || await boton.getAttribute("title") !== null || !await boton.locator("svg").count()) throw new Error(nombre);
    await boton.click();
    const mensaje = await fila1.locator(".cable-confirmar [role=alert]").innerText();
    if (mensaje !== `¿Borrar «${objetivo}»? Esto no se puede deshacer.`) throw new Error(mensaje);
    if (!await fila1.locator(".cable-borrar-no:focus").count()) throw new Error("Cancelar must have focus");
    return boton;
  };
  const candado = fila1.locator(".cable-bloqueo");
  await candado.click();
  await fila1.locator('.cable-bloqueo[aria-pressed="true"]').waitFor();
  if (/candado|bloqueada/i.test(await fila1.innerText()) || await fila1.locator(".cable-borrar").isEnabled()) throw new Error("Locked row");
  await candado.click();
  await fila1.locator('.cable-bloqueo[aria-pressed="false"]').waitFor();
  await fila1.locator(".cable-otra").click();
  const accion = await preguntar("Borrar paso 2: Toca", "paso 2: Toca");
  await a.keyboard.press("Escape");
  if (!await accion.evaluate(el => el === document.activeElement) || await fila1.locator(".cable-quitar").count() !== 2) throw new Error("Escape must keep the draft");
  await preguntar("Borrar paso 2: Toca", "paso 2: Toca");
  await fila1.locator(".cable-borrar-si").click();
  if (await fila1.locator(".cable-quitar").count() !== 1 || await fila1.locator(".cable-quitar").isEnabled()) throw new Error("Keep the last action");
  await preguntar("Borrar el cable Cable 1", "Cable 1");
  await fila1.locator(".cable-borrar-no").click();
  if (!(await ids(a)).includes("cable-1")) throw new Error("«Cancelar» no debería borrar");
  await fila1.locator(".cable-borrar").click();
  await fila1.locator(".cable-borrar-si").click();
  await a.waitForFunction(() => !globalThis.__numinia.disparadores.lista().some((d) => d.id === "cable-1"), null, { timeout: 5000 });
  await b.waitForFunction(() => !globalThis.__numinia.disparadores.lista().some((d) => d.id === "cable-1"), null, { timeout: 5000 });
  nota("6 «Borrar» pide confirmación y lo quita para A y B", { idsA: await ids(a), idsB: await ids(b) });
  if ((await ids(a)) !== "rojo") throw new Error(`debería quedar solo «rojo»: ${await ids(a)}`);

  await probarPasos(a, b, SHOTS, nota);
  // changing the language while the row is open says the row and its editor in the new one, and back
  const lengua = (l) => a.evaluate(async ([ruta, l]) => { (await import(ruta)).fijarIdioma(l, document); }, [`/@fs${REPO}packages/feature/src/idioma.ts`, l]);
  await lengua("en"); await sleep(400);
  const enIngles = await fila(a);
  await lengua("es"); await sleep(400);
  nota("idioma", { enIngles: enIngles.slice(0, 200) });
  if (/Guardar|Solo funciona/.test(enIngles)) throw new Error("the open cable row keeps Spanish words after switching to English");
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").filter((l) => l.includes("disparadores") || l.includes("objetos")).slice(-16);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) p.kill("SIGTERM");
  // The server may still be writing its session files: wait for it to exit before deleting the folder.
  await Promise.all(procs.map(({ p }) => p.exitCode !== null || p.signalCode ? null : new Promise((r) => { p.once("exit", r); setTimeout(r, 5000); })));
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

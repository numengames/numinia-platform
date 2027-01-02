// e2e-lenta
// e2e leg consola-ia (story 1): the console of an AI's bubble, in a REAL browser. Starts its OWN server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT,
// default 8781 / 5281) on a throwaway world folder whose spawn area is 1 m wide, with ONE registered agent: the REAL launcher `tools/mcp-mundo.ts --modelo
// "claude-sonnet-5"` over MCP/stdio (no model, no voice, nothing recorded).
//   1) before the AI joins: no console on the page, and the console's chunk was not fetched (page weight: it loads when you enter the first bubble).
//   2) the AI joins beside the page: the server says `entras` → NO box yet (story 8: it waits for E); E shows the box `#consola-ia` (three big buttons: Hablar, Escuchar, Escribir), E again or Esc puts it away; it is NOT modal (no open <dialog>, the page keeps taking keys), names the
//      AI, says the model the bridge declared («Modelo: claude-sonnet-5»), shows the light and an empty strip; the chunk is fetched now.
//   3) the page says a line to it with the button «Escribir» (the call box of «Hablar con ella»; the first-time notice is accepted): the strip shows «Tú: …»,
//      and the AI's `llamadas` has it. The AI answers with `decir`: the strip shows its answer.
//   4) Enter (the chat key) writes to the AI while the bar is up; Shift+Enter still opens the normal chat; Escape closes the box.
//   5) «Cerrar» hides the bar; the page teleports 45 m away → `sales` → still no bar; coming back → `entras` → the bar shows again with an empty strip.
//   6) no page error.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~40 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8781), VP = Number(process.env.E2E_VITE_PORT ?? 5281);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-ia-"));
const mundo = join(tmp, "mundo"), entorno = join(mundo, "entorno"), claves = join(tmp, "claves"), aventura = join(tmp, "aventura");
for (const d of [entorno, join(mundo, "datos"), join(aventura, "agentes")]) mkdirSync(d, { recursive: true });
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 3, z: 0, radio: 1 } }));
writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({ disparadores: [] }));
const nuevo = spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "hermes", "--carpeta", claves, "--nombre", "Hermes"], { cwd: REPO, encoding: "utf8" });
if (nuevo.status !== 0) { console.error(nuevo.stderr || nuevo.stdout); process.exit(2); }
const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)?.[1];
writeFileSync(join(aventura, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: publica, rol: "administracion" }));

const procs = [];
const arrancar = (cmd, args, env, nombre, stdin = "ignore") => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: [stdin, "pipe", "pipe"] }); let t = ""; p.stderr.on("data", (d) => { t += d; }); if (nombre !== "puente") p.stdout.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-consola", MOTOR_ADMIN: "codigo-de-administracion-largo-consola" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const MOVIL = process.env.CONSOLA_MOVIL === "1"; // a phone: touch screen, 390 x 780
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

// the AI: the real launcher over MCP/stdio, declaring its model
const MODELO = "claude-sonnet-5";
const lanzar = () => arrancar("node", ["tools/mcp-mundo.ts", "--modelo", MODELO], { MUNDO_URL: `ws://127.0.0.1:${SP}/ws`, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, "puente", "pipe");
let hijo = null; // started after step 1: the page must be loaded BEFORE the AI exists
const pendientes = new Map(); let resto = "", idMcp = 0;
const iniciar = () => { hijo = lanzar(); hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) pendientes.get(m.id)?.(m); } }); };
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], errors }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const chunks = [];
  const abrir = async (nombre, viewport = MOVIL ? { width: 390, height: 780 } : { width: 1280, height: 720 }) => {
    const ctx = await browser.newContext({ viewport, ...(MOVIL ? { isMobile: true, hasTouch: true } : {}) });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
    p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${nombre} console: ${m.text()}`); });
    p.on("request", (r) => { const f = new URL(r.url()).pathname.split("/").pop(); if (/^consola-ia/.test(f)) chunks.push(`${nombre}:${f}`); });
    await p.goto(URL_MUNDO);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
    return p;
  };
  const a = await abrir("A");
  const barra = (p) => p.evaluate(() => {
    const s = document.getElementById("consola-ia");
    if (!s || s.hidden) return null;
    const r = s.getBoundingClientRect(), txt = (q) => s.querySelector(q)?.textContent ?? "";
    return { nombre: txt(".nombre"), luz: s.dataset.luz, luzTexto: txt(".luz-texto"), modelo: txt(".modelo"), turnos: [...s.querySelectorAll("ol li")].map((l) => l.textContent), vacia: !!s.querySelector("li.vacia"), botones: [...s.querySelectorAll("button")].filter((b) => !b.hidden && !b.closest("[hidden]") && b.id !== "consola-ia-grabar-cancelar").map((b) => b.id), label: s.getAttribute("aria-label"), dentroDeLaPantalla: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, dialogoAbierto: !!document.querySelector("dialog[open]") };
  });
  const espera = (p, f, msg, ms = 20000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false).then((v) => verifica(v, msg, {}));

  // ---- 1) nobody here: no console, no chunk
  verifica((await barra(a)) === null, "no console before any bubble");
  verifica(chunks.length === 0, "the console's chunk is not fetched before the first bubble", chunks);
  nota("1 sin burbuja: sin barra y sin trozo", { chunks });

  // ---- 2) the AI joins beside the page → `entras` → the bar
  await sleep(1500); // the page has been idle a while: still no bar, still no chunk
  verifica((await barra(a)) === null && chunks.length === 0, "still nothing after a pause", chunks);
  iniciar();
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-ia", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
await espera(a, () => !!globalThis.__numinia.consola?.actual(), "the console knows the bubble you are in");
await sleep(600);
verifica((await barra(a)) === null, "entering the bubble does NOT show the box: it waits for E");
await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
await a.keyboard.press("KeyE");
await espera(a, () => !!document.querySelector("#consola-ia:not([hidden])"), "E shows the box");
await a.keyboard.press("KeyE");
await espera(a, () => !document.querySelector("#consola-ia:not([hidden])"), "E again puts the box away");
await a.keyboard.press("KeyE");
await espera(a, () => !!document.querySelector("#consola-ia:not([hidden])"), "E shows it again");
await a.keyboard.press("Escape");
await espera(a, () => !document.querySelector("#consola-ia:not([hidden])"), "Esc puts the box away");
await a.keyboard.press("KeyE");
await espera(a, () => !!document.querySelector("#consola-ia:not([hidden])"), "E shows it once more");
  await espera(a, () => /claude-sonnet-5/.test(document.querySelector("#consola-ia .modelo")?.textContent ?? ""), "the bar shows the model the bridge declared");
  const b1 = await barra(a);
  nota("2 entras → barra", b1);
  verifica(/Hermes/.test(b1.nombre), "the bar names the AI", b1);
  verifica(b1.modelo === "Modelo: claude-sonnet-5", "the model line", b1);
  verifica(b1.vacia && b1.turnos.length === 1, "an empty strip says so", b1);
  verifica(b1.botones.join() === "consola-ia-cerrar,consola-ia-grabar,consola-ia-escuchar,consola-ia-escribir,consola-ia-mas", "buttons: close, the three big ones (record, listen, write) and «⋯» — conversation and cut stay behind «⋯»", b1);
  verifica(b1.dentroDeLaPantalla && !b1.dialogoAbierto, "the bar is on screen and is not a modal", b1);
  verifica(/Hermes/.test(b1.label ?? ""), "the region is named for a screen reader", b1);
  verifica(chunks.some((c) => /^A:/.test(c)), "the chunk is fetched now", chunks);
  verifica(await a.evaluate(() => { const s = globalThis.__numinia.session, p0 = s.selfPosition(1); return Number.isFinite(p0.x); }), "the page still runs under the bar");

  // ---- 3) write to it with the button; its answer shows
await a.click("#consola-ia-escribir");
await espera(a, () => !document.getElementById("consola-ia-aviso-voz").hidden, "the first time, «Escribir» shows the notice inside the box");
verifica(await a.evaluate(() => document.querySelector("dialog[open]") === null), "no modal dialog opens");
nota("3a aviso dentro de la caja");
await a.click("#consola-ia-aviso-aceptar");
await espera(a, () => !document.getElementById("consola-ia-campo").hidden, "the field unfolds inside the box");
const campo = a.locator("#consola-ia-texto");
await campo.fill("hola, ¿me oyes?");
await campo.press("Enter");
await espera(a, () => document.getElementById("consola-ia-campo").hidden, "the field folds after sending");
  await espera(a, () => /hola, ¿me oyes\?/.test(document.querySelector("#consola-ia ol")?.textContent ?? ""), "the strip shows your turn");
  const b2 = await barra(a);
  nota("3b mi vuelta", b2);
  verifica(b2.turnos[0] === "Tú: hola, ¿me oyes?", "«Tú: …»", b2);
  let ll = await usar("llamadas");
  for (let i = 0; i < 10 && !/hola, ¿me oyes\?/.test(ll.texto); i++) { await sleep(500); ll = await usar("llamadas"); }
  verifica(/hola, ¿me oyes\?/.test(ll.texto), "the AI received the call through the usual flow", ll);
  const r1 = await usar("decir", { texto: "te oigo bien" });
  verifica(!r1.error, "the AI answers", r1);
  await espera(a, () => /te oigo bien/.test(document.querySelector("#consola-ia ol")?.textContent ?? ""), "the strip shows its answer");
  const b3 = await barra(a);
  nota("3c su vuelta", b3);
  if (process.env.CONSOLA_FOTO) await a.screenshot({ path: process.env.CONSOLA_FOTO });
  // the bar overlaps none of the other bottom widgets that are showing (chat line, actions, help line)
  const solapes = await a.evaluate(() => { const r = document.getElementById("consola-ia").getBoundingClientRect(); return ["#chat", "#acciones", "#help", "#interaccion"].map((q) => { const e = document.querySelector(q); if (!e || e.hidden || getComputedStyle(e).display === "none" || getComputedStyle(e).visibility === "hidden") return null; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top ? q : null; }).filter(Boolean); });
  nota("3d solapes con otros controles", { solapes });
  verifica(b3.turnos.length === 2 && /^Hermes.*: te oigo bien$/.test(b3.turnos[1]), "«<IA>: …»", b3);

  // ---- 4) Enter writes to the AI; Shift+Enter keeps the normal chat; Escape closes
  await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
await a.keyboard.press("Enter");
await espera(a, () => !document.getElementById("consola-ia-campo").hidden && document.activeElement?.id === "consola-ia-texto", "Enter unfolds the field and focuses it");
await a.keyboard.press("Escape");
await espera(a, () => document.getElementById("consola-ia-campo").hidden && !!document.querySelector("#consola-ia:not([hidden])"), "Esc folds the field and the box stays");
await a.keyboard.press("Escape");
await espera(a, () => !document.querySelector("#consola-ia:not([hidden])"), "a second Esc puts the box away");
await a.keyboard.press("KeyE");
await espera(a, () => !!document.querySelector("#consola-ia:not([hidden])"), "E brings it back");
  await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await a.keyboard.press("Shift+Enter");
  const chatAbierto = await a.waitForFunction(() => document.querySelector("#chat-form") && !document.querySelector("#chat-form").hidden, null, { timeout: 5000 }).then(() => true, () => false);
  nota("4 Enter = escribir a la IA; Shift+Enter = chat", { chatAbierto });
  verifica(chatAbierto, "Shift+Enter still opens the normal chat");
  await a.keyboard.press("Escape");

  // ---- 5) close hides it; leaving removes it; coming back shows it again, strip empty
  await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await a.click("#consola-ia-cerrar");
  verifica((await barra(a)) === null, "«Cerrar» hides the bar");
  const ia0 = await a.evaluate(() => globalThis.__numinia.session.remotePositions()[0]);
  const lejos = { x: ia0.x + 45, z: ia0.z };
  const viaje = await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), lejos);
  verifica(viaje?.ok !== false, "the page may teleport to a point", viaje);
  await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, lejos, { timeout: 40000 });
  await sleep(1500);
  verifica((await barra(a)) === null, "no bar 45 m away");
  const cerca = { x: ia0.x + 2, z: ia0.z };
  let volvio = false;
  for (let i = 0; i < 6 && !volvio; i++) {
    await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), cerca);
    volvio = await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, cerca, { timeout: 8000 }).then(() => true, () => false);
  }
  verifica(volvio, "the page teleports back beside the AI");
await espera(a, () => !!globalThis.__numinia.consola?.actual(), "entering again: the console knows the bubble");
await sleep(600);
verifica((await barra(a)) === null, "coming back does not bring the box by itself");
await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
await a.keyboard.press("KeyE");
await espera(a, () => !!document.querySelector("#consola-ia:not([hidden])"), "E shows the box again");
  const b4 = await barra(a);
  nota("5 salir, volver", b4);
  verifica(b4.vacia, "old turns are forgotten", b4);

  ok = errors.length === 0;
  if (!ok) out.error = "errores de página";
} catch (e) {
  out.error = String(e).split("\n")[0].slice(0, 800);
} finally {
  out.ok = ok;
  await browser.close().catch(() => {});
  try { hijo?.stdin.end(); } catch { /* gone */ }
  cerrar(procs);
  if (!ok) for (const x of procs) out[`log-${x.nombre}`] = x.log().slice(-600);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ }
  console.log(JSON.stringify(out, null, 1));
  console.log(ok ? "E2E CONSOLA-IA OK" : "E2E CONSOLA-IA FALLA");
  process.exit(ok ? 0 : 1);
}

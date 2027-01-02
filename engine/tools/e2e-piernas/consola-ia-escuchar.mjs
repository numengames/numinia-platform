// e2e-lenta
// e2e leg consola-ia-escuchar (story 2): «Listen» (L, reassignable) says the AI's last spoken answer again, in a REAL browser. Starts its OWN server and page
// (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 8781 / 5281) on a throwaway world folder whose spawn area is 1 m wide, with ONE registered agent: the REAL
// launcher `tools/mcp-mundo.ts --modelo … --voz-cmd "<fake speech program>"` over MCP/stdio. The fake program turns the text it reads on stdin into
// 10 ms of a sine wave per character (raw s16le, 16 kHz), so the test knows how many 20 ms frames each answer is. No microphone, nothing recorded.
//   1) in the bubble, before the AI has spoken: no «Escuchar» button and no chip in the action bar (no dead buttons); L says there is nothing to repeat and plays nothing.
//   2) the AI says 800 ms (`hablar`): the light goes «Hablando» while frames arrive and goes back after; then the button and the chip show, and the console keeps
//      exactly the 40 frames the page received (`data-respuesta` == frames received).
//   3) L repeats it: the frames said again == the frames kept (40), the light says «Hablando» and the button says «Parar»; it ends by itself ≈ 800 ms later;
//      nothing new was received or sent (the microphone stays closed, no frame leaves the page). L again to start and L to stop in the middle: it stops.
//   4) the chip of the action bar does the same as the button (and wears the key); the AI's second, shorter answer (400 ms = 20 frames) REPLACES the first:
//      the console keeps 20 frames and L repeats 20, not 40.
//   5) a second page whose Keymap gives `ia-escuchar` another key (Z): its chip wears Z, L does nothing there, Z repeats.
//   6) leaving the bubble (teleporting 45 m away) removes the console, the chip and the stored answer; coming back shows a console with nothing to repeat.
//   7) no page error.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~45 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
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

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-escuchar-"));
const mundo = join(tmp, "mundo"), entorno = join(mundo, "entorno"), claves = join(tmp, "claves"), aventura = join(tmp, "aventura");
for (const d of [entorno, join(mundo, "datos"), join(aventura, "agentes")]) mkdirSync(d, { recursive: true });
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 3, z: 0, radio: 1 } }));
writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({ disparadores: [] }));
// the fake speech program: 10 ms of sine per character of the text (raw s16le, 16 kHz, mono) → 80 characters = 800 ms = 40 frames of 20 ms
const tts = join(tmp, "tts.mjs");
writeFileSync(tts, [
  "import { readFileSync } from \"node:fs\";",
  "const t = readFileSync(0, \"utf8\").trim();",
  "const n = 160 * t.length, b = Buffer.alloc(n * 2);",
  "for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i * 0.05)), i * 2);",
  "process.stdout.write(b);",
  "",
].join("\n"));
const nuevo = spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "hermes", "--carpeta", claves, "--nombre", "Hermes"], { cwd: REPO, encoding: "utf8" });
if (nuevo.status !== 0) { console.error(nuevo.stderr || nuevo.stdout); process.exit(2); }
const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)?.[1];
writeFileSync(join(aventura, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: publica, rol: "administracion" }));

const procs = [];
const arrancar = (cmd, args, env, nombre, stdin = "ignore") => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: [stdin, "pipe", "pipe"] }); let t = ""; p.stderr.on("data", (d) => { t += d; }); if (nombre !== "puente") p.stdout.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-escuchar", MOTOR_ADMIN: "codigo-de-administracion-largo-escuchar" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const comando = `${JSON.stringify(process.execPath)} ${JSON.stringify(tts)}`;
const hijo = arrancar("node", ["tools/mcp-mundo.ts", "--modelo", "claude-sonnet-5", "--voz-cmd", comando], { MUNDO_URL: `ws://127.0.0.1:${SP}/ws`, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, "puente", "pipe");
const pendientes = new Map(); let resto = "", idMcp = 0;
hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) pendientes.get(m.id)?.(m); } });
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };
const dice = (frames) => "x".repeat(frames * 2); // 10 ms per character → 2 characters per 20 ms frame

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], errors }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const abrir = async (nombre, teclasSuyas) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    if (teclasSuyas) await ctx.addInitScript((t) => { try { localStorage.setItem("numinia.teclas", t); } catch { /* blocked */ } }, JSON.stringify({ v: 1, suyas: teclasSuyas }));
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
    p.on("console", (m) => { if ((m.type() === "error" && !/Failed to load resource/.test(m.text())) || (m.type() === "warning" && /consola-ia/.test(m.text()))) errors.push(`${nombre} console: ${m.text()}`); });
    await p.goto(URL_MUNDO);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
    // every notice the page says to a screen reader, in order
    await p.evaluate(() => { globalThis.__huecos = []; let ult = 0; const v = globalThis.__numinia.session; const f = v.onVoice; v.onVoice = (m) => { const t = performance.now(); if (ult && t - ult > 100) globalThis.__huecos.push(Math.round(t - ult)); ult = t; return f(m); }; });
    await p.evaluate(() => { globalThis.__avisos = []; const box = document.getElementById("avisos"); if (box) new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) globalThis.__avisos.push(n.textContent); }).observe(box, { childList: true }); });
    return p;
  };
  const a = await abrir("A");
  const espera = async (p, f, msg, ms = 20000, arg = null) => { const v = await p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false); verifica(v, msg, v ? {} : await ver(p).catch(() => ({}))); };
  const ver = (p) => p.evaluate(() => {
    const s = document.getElementById("consola-ia"), vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none";
    const eb = document.getElementById("consola-ia-escuchar"), chip = document.getElementById("consola-ia-chip-escuchar");
    const v = globalThis.__numinia.voz.estado;
    return {
      consola: !!s && !s.hidden, luz: s?.dataset.luz ?? null, respuesta: Number(s?.dataset.respuesta ?? 0), sonando: s?.dataset.sonando === "1",
      boton: !!s && !s.hidden && vis(eb), botonTexto: eb?.querySelector("span")?.textContent ?? null, botonTecla: eb?.querySelector("kbd")?.textContent ?? null,
      chip: vis(chip), chipTexto: chip?.querySelector("span")?.textContent ?? null, chipTecla: chip?.querySelector("kbd")?.textContent ?? null, chipEnLaBarra: chip?.parentElement?.id === "acciones",
      recibidas: v.recibidas, enviadas: v.enviadas, repetidas: v.repetidas, microfono: v.encendido,
      avisos: globalThis.__avisos ?? [], huecos: globalThis.__huecos ?? [], // gaps > 100 ms between voice frames (a first-speech stall of ~0.7 s was measured: HUECO_MS must be above it)
    };
  });

  // story 8: the box does not show by itself: E (the page's «use» key) brings it up once the console knows the bubble
  const abrirCaja = async (p, msg) => {
    await espera(p, () => !!globalThis.__numinia.consola?.actual(), `${msg}: the console knows the bubble`);
    let ya = false;
    for (let k = 0; k < 8 && !ya; k++) {
      await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      await p.keyboard.press("KeyE");
      ya = await p.waitForFunction(() => !!document.querySelector("#consola-ia:not([hidden])"), null, { timeout: 2000 }).then(() => true, () => false);
    }
    verifica(ya, `${msg}: E shows the box`, await ver(p).catch(() => ({})));
  };

  // ---- the AI joins; the bubble is entered
  await sleep(500);
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-escuchar", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  await abrirCaja(a, "the AI's bubble is entered");

  // ---- 1) nothing said yet: no dead buttons; L says so and plays nothing
  const v1 = await ver(a);
  nota("1 sin voz aún", v1);
  verifica(v1.boton && v1.respuesta === 0, "story 8: «Escuchar» is one of the three buttons even before the AI has spoken (nothing kept yet)", v1);
  await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await a.keyboard.press("KeyL");
  await sleep(300);
  const v1b = await ver(a);
  verifica(v1b.repetidas === 0 && !v1b.sonando, "L with nothing kept plays nothing", v1b);
  verifica(v1b.avisos.some((x) => /no ha hablado en voz alta|has not spoken out loud/.test(x)), "…and says there is nothing to repeat (screen reader)", v1b.avisos);

  // ---- 2) the AI speaks 800 ms: «Hablando» while frames arrive, then the button and the chip with exactly the frames received
  const rec0 = v1b.recibidas;
  const hablando = usar("hablar", { texto: dice(40) });
  await espera(a, () => document.getElementById("consola-ia")?.dataset.luz === "hablando", "the light says «Hablando» while the AI's voice arrives", 8000);
  const vVivo = await ver(a);
  verifica(vVivo.respuesta === 0, "a live answer is not yet something to repeat", vVivo);
  const hr = await hablando;
  verifica(!hr.error, "hablar works", hr);
  await espera(a, () => { const s = document.getElementById("consola-ia"); return s?.dataset.luz !== "hablando" && Number(s?.dataset.respuesta) > 0; }, "the light goes back and the answer is kept once the voice ends", 8000);
  const v2 = await ver(a);
  nota("2 la IA habla 800 ms", { ...v2, tramasRecibidas: v2.recibidas - rec0 });
  const tramas1 = v2.recibidas - rec0;
  verifica(tramas1 === 40, "the page received the 40 frames of 800 ms", { tramas1 });
  verifica(v2.respuesta === tramas1, "the console keeps exactly the frames received", v2);
  verifica(v2.boton && v2.botonTexto === "Escuchar" && v2.botonTecla === "L", "the «Escuchar» button shows, with its key L", v2);
  verifica(!v2.chip, "story 8: no chip in the action bar any more (the box has the button)", v2);
  verifica(v2.luz !== "hablando" && !v2.sonando, "quiet again", v2);

  // ---- 3) L repeats it: frames said again == frames kept; nothing received or sent
  await a.keyboard.press("KeyL");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.sonando === "1", "L starts the repetition", 4000);
  const v3 = await ver(a);
  nota("3 L repite", v3);
  verifica(v3.repetidas === v2.respuesta, "frames said again == frames kept", v3);
  verifica(v3.luz === "hablando" && v3.botonTexto === "Parar", "the light says «Hablando» and the button offers «Parar»", v3);
  verifica(v3.avisos.some((x) => /Repitiendo la última respuesta de Hermes/.test(x)), "it announces the start", v3.avisos);
  await espera(a, () => document.getElementById("consola-ia")?.dataset.sonando === "0", "the repetition ends by itself", 5000);
  const v3b = await ver(a);
  verifica(v3b.recibidas === v2.recibidas && v3b.enviadas === v2.enviadas && !v3b.microfono, "a repetition receives nothing new, sends nothing and never opens the microphone", { antes: v2, despues: v3b });
  verifica(v3b.avisos.some((x) => /Fin de la repetición/.test(x)), "it announces the end", v3b.avisos);
  verifica(v3b.luz !== "hablando" && v3b.boton && v3b.botonTexto === "Escuchar", "back to «Escuchar»; the answer is still there (repeatable again)", v3b);
  // L to start, L again in the middle: it stops (an interruptor)
  await a.evaluate(async () => { const k = () => dispatchEvent(new KeyboardEvent("keydown", { code: "KeyL", key: "l", bubbles: true })); k(); await new Promise((r) => setTimeout(r, 150)); globalThis.__enMedio = document.getElementById("consola-ia")?.dataset.sonando; k(); });
  verifica(await a.evaluate(() => globalThis.__enMedio === "1"), "L starts it again");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.sonando === "0", "L while it sounds stops it", 1500);
  const v3c = await ver(a);
  nota("3b L en mitad: para", v3c);
  verifica(await a.evaluate(() => !globalThis.__numinia.voz.repitiendo()), "the page's voice is not sounding any more", v3c);
  verifica(v3c.respuesta === v2.respuesta, "stopping does not forget the answer", v3c);

  // ---- 4) the button does the same; a shorter second answer REPLACES the first
  const antes4 = v3c.repetidas;
  // both clicks in the page, 150 ms apart (the repetition lasts 800 ms; a click sent from outside can arrive late on a loaded machine)
  await a.evaluate(async () => { const c = document.getElementById("consola-ia-escuchar"); c.click(); await new Promise((r) => setTimeout(r, 150)); globalThis.__enMedio = document.getElementById("consola-ia")?.dataset.sonando; c.click(); });
  verifica(await a.evaluate(() => globalThis.__enMedio === "1"), "the button starts the repetition");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.sonando === "0", "the button, again, stops it", 2000);
  verifica((await ver(a)).repetidas === antes4 + 40, "the button said the same 40 frames again", await ver(a));
  const rec1 = (await ver(a)).recibidas;
  await sleep(4500); // NUEVA_MS = 4 s without a frame: what comes next is a NEW answer (sooner, it would be added to the first)
  const r2 = await usar("hablar", { texto: dice(20) });
  verifica(!r2.error, "the AI answers again", r2);
  await espera(a, () => { const s = document.getElementById("consola-ia"); return s?.dataset.luz !== "hablando" && s?.dataset.respuesta === "20"; }, "the console keeps only the second answer (20 frames), not 40 + 20", 8000);
  const v4 = await ver(a);
  nota("4 segunda respuesta reemplaza", { ...v4, tramasRecibidas: v4.recibidas - rec1 });
  verifica(v4.recibidas - rec1 === 20 && v4.respuesta === 20, "20 frames received, 20 kept", v4);
  await a.keyboard.press("KeyL");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.sonando === "0" && globalThis.__numinia.voz.estado.repetidas >= 0, "it ends", 4000);
  verifica((await ver(a)).repetidas === v4.repetidas + 20, "L says 20 frames again, not 40", await ver(a));
  if (process.env.CONSOLA_FOTO) await a.screenshot({ path: process.env.CONSOLA_FOTO });

  // ---- 5) a page that moved the key: Z listens, L does not
  const b = await abrir("B", { "ia-escuchar": "KeyZ" });
  await abrirCaja(b, "the second page");
  await sleep(9000); // a page that has just loaded still stalls for seconds (measured 5 s on this machine): let it settle before it hears anything
  const recB0 = (await ver(b)).recibidas;
  await usar("hablar", { texto: dice(15) });
  await espera(b, () => { const s = document.getElementById("consola-ia"); return s?.dataset.luz !== "hablando" && s?.dataset.respuesta === "15"; }, "B keeps its own answer (15 frames)", 8000);
  const vb = await ver(b);
  verifica(vb.recibidas - recB0 === 15, "B received 15 frames", vb);
  verifica(vb.botonTecla === "Z", "the button wears the key it was moved to", vb);
  await b.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await b.keyboard.press("KeyL");
  await sleep(400);
  verifica((await ver(b)).repetidas === 0, "the old key does nothing once moved", await ver(b));
  await b.keyboard.press("KeyZ");
  await espera(b, () => globalThis.__numinia.voz.estado.repetidas === 15, "the new key listens (15 frames)", 4000);
  nota("5 tecla reasignada", await ver(b));
  await b.context().close();

  // ---- 6) leaving the bubble forgets everything; coming back starts empty
  const ia0 = await a.evaluate(() => globalThis.__numinia.session.remotePositions()[0]);
  const lejos = { x: ia0.x + 45, z: ia0.z };
  const viaje = await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), lejos);
  verifica(viaje?.ok !== false, "the page may teleport to a point", viaje);
  await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, lejos, { timeout: 40000 });
  await espera(a, () => !document.querySelector("#consola-ia:not([hidden])"), "leaving the bubble removes the console", 8000);
  const v6 = await ver(a);
  nota("6 fuera de la burbuja", v6);
  verifica(!v6.chip && !v6.boton && !v6.sonando, "no button, nothing sounding outside the bubble", v6);
  const cerca = { x: ia0.x + 2, z: ia0.z };
  let volvio = false;
  for (let i = 0; i < 6 && !volvio; i++) {
    await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), cerca);
    volvio = await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, cerca, { timeout: 8000 }).then(() => true, () => false);
  }
  verifica(volvio, "the page teleports back beside the AI");
  await abrirCaja(a, "entering again");
  const v6b = await ver(a);
  nota("6b volver", v6b);
  verifica(v6b.respuesta === 0, "the stored answer was forgotten: nothing to repeat", v6b);

  ok = errors.length === 0;
  if (!ok) out.error = "errores de página";
} catch (e) {
  out.error = String(e).split("\n")[0].slice(0, 900);
} finally {
  out.ok = ok;
  await browser.close().catch(() => {});
  try { hijo?.stdin.end(); } catch { /* gone */ }
  cerrar(procs);
  if (!ok) for (const x of procs) out[`log-${x.nombre}`] = x.log().slice(-600);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ }
  console.log(JSON.stringify(out, null, 1));
  console.log(ok ? "E2E CONSOLA-IA-ESCUCHAR OK" : "E2E CONSOLA-IA-ESCUCHAR FALLA");
  process.exit(ok ? 0 : 1);
}

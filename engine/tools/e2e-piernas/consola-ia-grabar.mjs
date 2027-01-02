// e2e-lenta
// e2e leg consola-ia-grabar (story 3): «Record» (R, reassignable) sends a voice clip ONLY to the AI of the bubble, in a REAL browser. Starts its OWN server and
// page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 8781 / 5281) on a throwaway world folder with ONE registered agent, whose bridge is the real
// `PuenteMundo` with a stub ear (`oido`: it writes what it received to a file and answers «hola desde la prueba»). The microphone is Chromium's fake device
// (`--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<a 440 Hz wav>`): nothing real is recorded.
//   1) first R in the bubble: a notice asks for a yes; no microphone is opened (getUserMedia never called); «Ahora no»/Esc close it with nothing opened.
//   2) the yes is remembered under its own key and starts recording: the console says «Grabando», the counter runs, the microphone opens ONCE.
//   3) R again sends: the bridge's ear received ONE clip of about the seconds said (µ-law, 16 kHz) with real signal; the console shows what the ear understood,
//      the brain's mailbox has the call «con su voz»; the microphone is closed again (every track ended).
//   4) a SECOND page in the same bubble (nearby) received no piece of it and sent nothing: only the AI's connection got the clip.
//   5) Esc while recording throws the clip away: nothing reaches the bridge.
//   6) a page whose Keymap moved `ia-grabar` to Z: R does nothing there, Z records and sends (its clip reaches the bridge, A's page still hears no piece).
//   7) leaving the bubble while recording cancels it: no clip reaches the bridge, the microphone is closed.
//   8) no page error.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~60 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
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

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-grabar-"));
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
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-grabar", MOTOR_ADMIN: "codigo-de-administracion-largo-grabar" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;


// ---- the AI's bridge: the real PuenteMundo with a stub ear; every clip it hears is written to `oido.log` (one JSON line per clip)
const oidoLog = join(tmp, "oido.log"), puenteJs = join(tmp, "puente.ts");
writeFileSync(oidoLog, "");
writeFileSync(puenteJs, [
  `import { readFileSync, appendFileSync } from "node:fs";`,
  `import { clavePrivada, firmarBillete } from ${JSON.stringify(join(REPO, "packages/agent/src/llave.ts"))};`,
  `import { ServidorMcp } from ${JSON.stringify(join(REPO, "packages/agent/src/mcp.ts"))};`,
  `import { INSTRUCCIONES, PuenteMundo } from ${JSON.stringify(join(REPO, "packages/agent/src/mcp-mundo.ts"))};`,
  `const privada = clavePrivada(readFileSync(${JSON.stringify(join(claves, "hermes.clave"))}, "utf8"));`,
  `const oido = async (pcm) => { let max = 0; for (const v of pcm) max = Math.max(max, Math.abs(v)); appendFileSync(${JSON.stringify(oidoLog)}, JSON.stringify({ muestras: pcm.length, max }) + "\\n"); return "hola desde la prueba"; };`,
  `const puente = new PuenteMundo({ url: "ws://127.0.0.1:${SP}/ws", id: "hermes", modelo: "claude-sonnet-5", oido, firmar: (b) => firmarBillete({ ...b, privada }) });`,
  `new ServidorMcp({ nombre: "numinia-mundo", version: "0", herramientas: () => puente.herramientas(), recursos: () => puente.recursos(), recetas: () => puente.recetas(), instrucciones: INSTRUCCIONES, log: () => {} }).escuchar(process.stdin, process.stdout);`,
  `puente.arrancar();`,
  `process.stdin.on("end", () => { puente.parar(); process.exit(0); });`,
  ``,
].join("\n"));
const hijo = arrancar("node", [puenteJs], {}, "puente", "pipe");
const pendientes = new Map(); let resto = "", idMcp = 0;
hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) pendientes.get(m.id)?.(m); } });
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };
const clips = () => readFileSync(oidoLog, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
// ---- the microphone: Chromium's fake device reads this wav (16 kHz mono 16-bit, 3 s of 440 Hz) in a loop
const wav = join(tmp, "voz.wav");
{ const n = 16000 * 3, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin((2 * Math.PI * 440 * i) / 16000)), 44 + i * 2); writeFileSync(wav, b); }

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"] });
const errors = [], out = { pasos: [], errors }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const abrir = async (nombre, { teclasSuyas, avisoAceptado } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript(([t, aviso]) => {
      try { if (t) localStorage.setItem("numinia.teclas", t); if (aviso) localStorage.setItem("numinia.consola-ia.aviso-voz", "1"); } catch { /* blocked */ }
      // every microphone the page opens, to prove it opens only while recording and closes after
      globalThis.__gum = { n: 0, pistas: [] };
      const md = navigator.mediaDevices, o = md.getUserMedia.bind(md);
      md.getUserMedia = async (c) => { globalThis.__gum.n++; const s = await o(c); globalThis.__gum.pistas.push(...s.getTracks()); return s; };
    }, [teclasSuyas ? JSON.stringify({ v: 1, suyas: teclasSuyas }) : "", !!avisoAceptado]);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
    p.on("console", (m) => { if ((m.type() === "error" && !/Failed to load resource/.test(m.text())) || (m.type() === "warning" && /consola-ia/.test(m.text()))) errors.push(`${nombre} console: ${m.text()}`); });
    await p.goto(URL_MUNDO);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
    await p.evaluate(() => {
      // what reaches this page of the voice-to-an-AI type: pieces (must be none) and lines (the answers to its own clips)
      globalThis.__vozia = { piezas: 0, lineas: [] };
      const s = globalThis.__numinia.session; let cur = s.onVozIA;
      Object.defineProperty(s, "onVozIA", { configurable: true, get: () => cur, set: (f) => { cur = f ? (m) => { if (m.tipo === "pieza") globalThis.__vozia.piezas++; else globalThis.__vozia.lineas.push(m.codigo); f(m); } : f; } });
      globalThis.__avisos = []; const box = document.getElementById("avisos"); if (box) new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) globalThis.__avisos.push(n.textContent); }).observe(box, { childList: true, subtree: true });
    });
    return p;
  };
  const ver = (p) => p.evaluate(() => {
    const s = document.getElementById("consola-ia"), vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none";
    const g = document.getElementById("consola-ia-grabar"), chip = document.getElementById("consola-ia-chip-grabar"), c = document.getElementById("consola-ia-grabar-cancelar");
    const gum = globalThis.__gum;
    return {
      consola: !!s && !s.hidden, grabando: s?.dataset.grabando === "1", linea: s?.querySelector(".grabacion")?.textContent ?? "", lineaVisible: vis(s?.querySelector(".grabacion")),
      aviso: vis(document.getElementById("consola-ia-aviso-voz")), nota: s?.querySelector(".nota")?.textContent ?? "", vueltas: [...(s?.querySelectorAll("ol li") ?? [])].map((x) => x.textContent),
      boton: vis(g), botonTexto: g?.querySelector("span")?.textContent ?? null, botonTecla: g?.querySelector("kbd")?.textContent ?? null,
      chip: vis(chip), chipTecla: chip?.querySelector("kbd")?.textContent ?? null, chipEnLaBarra: chip?.parentElement?.id === "acciones", cancelar: vis(c),
      microfonoAbierto: gum.n, pistasVivas: gum.pistas.filter((t) => t.readyState === "live").length, piezasRecibidas: globalThis.__vozia.piezas, lineas: globalThis.__vozia.lineas,
      guardado: localStorage.getItem("numinia.consola-ia.aviso-voz"), avisos: globalThis.__avisos ?? [], enviadasProximidad: globalThis.__numinia.voz.estado.enviadas,
    };
  });
  const espera = async (p, f, msg, ms = 20000, arg = null) => { const v = await p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false); verifica(v, msg, v ? {} : await ver(p).catch(() => ({}))); };
  const suelta = (p) => p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());

  // ---- the AI joins; both pages are in its bubble
  await sleep(500);
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-grabar", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  const a = await abrir("A"), b = await abrir("B");
  for (const p of [a, b]) { for (let k = 0; k < 20 && !(await p.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await p.evaluate(() => !!globalThis.__numinia.consola?.actual())) await p.keyboard.press("KeyE"); await p.waitForTimeout(1000); } await espera(p, () => !!document.querySelector("#consola-ia:not([hidden])"), "the console shows when the AI's bubble is entered"); }

  // ---- 1) first R: the notice; nothing opened; «Ahora no» and Esc close it
  const v0 = await ver(a);
  nota("0 consola", v0);
  verifica(v0.boton && v0.botonTexto === "Hablar" && v0.botonTecla === "R", "the «Hablar» button shows with its key R", v0);
  verifica(!v0.chip, "story 8: no chip in the action bar (the box has the button)", v0);
  await suelta(a);
  await a.keyboard.press("KeyR");
  await espera(a, () => !document.getElementById("consola-ia-aviso-voz")?.hidden, "R the first time shows the notice", 4000);
  const v1 = await ver(a);
  nota("1 aviso", v1);
  verifica(!v1.grabando && v1.microfonoAbierto === 0 && !v1.guardado, "the notice first: not recording, microphone never opened, nothing remembered", v1);
  await a.keyboard.press("Escape");
  await espera(a, () => document.getElementById("consola-ia-aviso-voz")?.hidden === true, "Esc closes the notice", 3000);
  await a.click("#consola-ia-grabar"); await espera(a, () => !document.getElementById("consola-ia-aviso-voz")?.hidden, "the button also asks first", 3000);
  await a.click("#consola-ia-aviso-no");
  const v1b = await ver(a);
  verifica(!v1b.aviso && !v1b.grabando && v1b.microfonoAbierto === 0 && !v1b.guardado, "«Ahora no»: nothing opened, nothing remembered", v1b);

  // ---- 2) the yes: remembered under its own key, recording starts, the microphone opens once
  await a.click("#consola-ia-grabar");
  const tAcepta = Date.now(); // the clock of THIS test: the clip's length is judged against the time it really spent recording (R to R), not against a fixed window
  await a.click("#consola-ia-aviso-aceptar");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.grabando === "1", "the yes starts recording", 8000);
  const tGraba = Date.now();
  await sleep(2500);
  const v2 = await ver(a);
  nota("2 grabando", v2);
  verifica(v2.guardado === "1", "the yes is remembered under its own key", v2);
  verifica(v2.lineaVisible && /Grabando/.test(v2.linea) && /\d+ s de 20 s/.test(v2.linea) && /Esc/.test(v2.linea), "the console says it is recording, with the counter and how to send/cancel", v2);
  verifica(v2.botonTexto === "Enviar" && v2.cancelar, "the button turns into «Enviar» and «Cancelar» shows", v2);
  verifica(v2.microfonoAbierto === 1 && v2.pistasVivas === 1, "the microphone is opened once", v2);
  verifica(v2.avisos.some((x) => /Grabando un mensaje para Hermes\. R para enviar, Esc para cancelar/.test(x)), "it tells a screen reader", v2.avisos);
  verifica(v2.enviadasProximidad === 0, "the proximity voice sent nothing meanwhile", v2);

  // ---- 3) R again sends; the ear heard it; the console shows what it understood; the brain has the call; the microphone closes
  const tR2 = Date.now();
  await a.keyboard.press("KeyR");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.grabando === "0", "R again stops", 4000);
  const tParo = Date.now();
  await espera(a, () => !!document.querySelector("#consola-ia ol li.tu:last-child") && /voz/.test(document.querySelector("#consola-ia ol li.tu:last-child")?.textContent ?? ""), "the console shows what the AI's ear understood", 15000);
  const v3 = await ver(a), c1 = clips();
  nota("3 enviado", { ...v3, clips: c1 });
  verifica(c1.length === 1, "the bridge's ear received ONE clip", c1);
  // The recording lasted at least from the moment the test SAW it start to the moment it pressed R, and at most from the click on the yes to the moment it SAW it stop;
  // ±1.5 s of slack for the browser's timers and the microphone opening. A slow machine stretches both numbers, so this bound follows it (a fixed 2–4 s window did not).
  const realMin = (tR2 - tGraba) / 1000, realMax = (tParo - tAcepta) / 1000, seg = c1[0].muestras / 16000;
  verifica(seg >= Math.max(0.5, realMin - 1.5) && seg <= realMax + 1.5, `ONE clip lasting what the test really recorded (${seg.toFixed(1)} s heard; between ${realMin.toFixed(1)} and ${realMax.toFixed(1)} s on the test's clock, ±1.5 s)`, { c1, realMin, realMax, seg });
  verifica(c1[0].max > 3000, "with real signal, not silence", c1);
  verifica(v3.vueltas.some((x) => /hola desde la prueba/.test(x)), "the strip shows your turn with what it understood", v3.vueltas);
  verifica(/Te ha entendido/.test(v3.nota) && v3.lineas.includes(0), "and the note says «Te ha entendido»", v3);
  verifica(v3.pistasVivas === 0, "the microphone is closed again (every track ended)", v3);
  const ll = await usar("llamadas");
  verifica(/hola desde la prueba/.test(ll.texto) && /voz/i.test(ll.texto), "the brain's mailbox has the call by voice", ll.texto);

  // ---- 4) the neighbour in the same bubble got nothing
  const vb = await ver(b);
  nota("4 vecino", vb);
  verifica(vb.piezasRecibidas === 0 && vb.lineas.length === 0 && vb.enviadasProximidad === 0, "the second page received no piece, no line and sent nothing", vb);
  verifica((await ver(a)).piezasRecibidas === 0, "and the sender's own page got no piece back", await ver(a));

  // ---- 5) Esc while recording: nothing is sent
  await suelta(a);
  await a.keyboard.press("KeyR");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.grabando === "1", "recording again (no notice any more)", 8000);
  await sleep(1200);
  await a.keyboard.press("Escape");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.grabando === "0", "Esc cancels", 3000);
  await sleep(2500);
  const v5 = await ver(a);
  nota("5 Esc", v5);
  verifica(clips().length === 1, "nothing new reached the bridge", clips());
  verifica(/cancelada/.test(v5.nota) && v5.pistasVivas === 0, "it says so and the microphone is closed", v5);

  // ---- 6) a Keymap that moved the key: Z records, R does not
  const c = await abrir("C", { teclasSuyas: { "ia-grabar": "KeyZ" }, avisoAceptado: true });
  for (let k = 0; k < 20 && !(await c.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await c.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await c.evaluate(() => !!globalThis.__numinia.consola?.actual())) await c.keyboard.press("KeyE"); await c.waitForTimeout(1000); } await espera(c, () => !!document.querySelector("#consola-ia:not([hidden])"), "the third page shows the console");
  await sleep(1500);
  const vc0 = await ver(c);
  verifica(vc0.botonTecla === "Z", "the button wears Z", vc0);
  await suelta(c);
  await c.keyboard.press("KeyR"); await sleep(800);
  verifica(!(await ver(c)).grabando, "the old key does nothing once moved", await ver(c));
  await c.keyboard.press("KeyZ");
  await espera(c, () => document.getElementById("consola-ia")?.dataset.grabando === "1", "Z records (the notice was accepted before)", 8000);
  await sleep(2000);
  await c.keyboard.press("KeyZ");
  // the bridge's ear lives in this process, not in the page: wait for it here (a `clips()` inside `espera` ran in the page and threw there)
  for (let i = 0; i < 60 && clips().length < 2; i++) await sleep(250);
  verifica(clips().length === 2, "the second clip reached the bridge", clips());
  nota("6 tecla reasignada", { clips: clips() });
  verifica((await ver(a)).piezasRecibidas === 0 && (await ver(b)).piezasRecibidas === 0, "still no piece on the other pages", [await ver(a), await ver(b)]);
  await c.context().close();

  // ---- 7) leaving the bubble while recording cancels it
  await suelta(a);
  await a.keyboard.press("KeyR");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.grabando === "1", "recording once more", 8000);
  const ia0 = await a.evaluate(() => globalThis.__numinia.session.remotePositions()[0]);
  const lejos = { x: ia0.x + 45, z: ia0.z };
  await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), lejos);
  await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, lejos, { timeout: 40000 });
  await espera(a, () => !document.querySelector("#consola-ia:not([hidden])"), "leaving the bubble removes the console", 8000);
  await sleep(2500);
  const v7 = await ver(a);
  nota("7 salir grabando", v7);
  verifica(clips().length === 2 && v7.pistasVivas === 0, "nothing was sent and the microphone is closed", { clips: clips().length, v7 });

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
  console.log(ok ? "E2E CONSOLA-IA-GRABAR OK" : "E2E CONSOLA-IA-GRABAR FALLA");
  process.exit(ok ? 0 : 1);
}

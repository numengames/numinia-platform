// e2e-lenta
// e2e leg consola-ia-oido-real (integration A): what a person SAYS comes out as TEXT in the console, with NO mock of the ear. A REAL browser, a REAL server and the
// REAL launcher `tools/mcp-mundo.ts --oido-cmd "<python> tools/oido-whisper.py"` (faster-whisper on the CPU of this machine) over MCP/stdio.
//   - the voice: a sentence synthesised with Piper (a spoken WAV, 16 kHz mono), played as Chromium's fake microphone
//     (`--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>`): nothing real is recorded, but the audio is a human-sounding voice.
//   1) in the AI's bubble R records (the first-time notice is accepted before: its own localStorage key), R again sends.
//   2) the bridge's ear (whisper) turns the clip into text: the strip shows «Te ha entendido: «…»» with words of the sentence (at least two of puerta, almacén, mapa),
//      the note says it, and the time of the turn (R to send → the words on the strip) is measured and printed.
//   3) the same words reached the brain: the AI's `llamadas` has a call «con su voz» with them.
//   4) the bridge's log says WHERE the ear is and never WHAT was said; no page error.
// Env: CHROME / PW_CORE as in the other legs. E2E_OIDO_PYTHON (a Python with faster-whisper; default `python3`), E2E_OIDO_WAV (a ready 16 kHz mono 16-bit wav of speech: skips
// the Piper synthesis), PIPER_BIN / PIPER_VOZ / FFMPEG_BIN (the synthesis), E2E_OIDO_TURNO_S (turn budget, default 90). Ports E2E_SERVER_PORT / E2E_VITE_PORT (default 8793 / 5293).
// Prints JSON; exit 0 only when all is right. ~40–90 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearNota, sleep } from "./_arnes.mjs";
import { ffmpegBin, piperBin, piperVoice } from "./_voz-local.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8793), VP = Number(process.env.E2E_VITE_PORT ?? 5293);
const TURNO_S = Number(process.env.E2E_OIDO_TURNO_S ?? 90);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const FRASE = "Puedes abrir la puerta del almacén y traerme el mapa.";
const PALABRAS = ["puerta", "almacen", "mapa"]; // whisper may miss one; two of three must come out
const sinTildes = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-oido-real-"));

// ---- the spoken sentence: Piper (22.05 kHz) → ffmpeg (16 kHz mono s16le raw). A ready wav can be given instead.
const sintetizar = () => spawnSync("sh", ["-c", `${JSON.stringify(piperBin())} -m ${JSON.stringify(piperVoice())} --output-raw | ${JSON.stringify(ffmpegBin())} -loglevel error -f s16le -ar 22050 -ac 1 -i - -af loudnorm=I=-18:TP=-2 -f s16le -ar 16000 -ac 1 -`],
  { input: `${FRASE}\n`, maxBuffer: 64 << 20, timeout: 60_000 });
let voz; // Buffer of s16le 16 kHz mono
if (process.env.E2E_OIDO_WAV) { const w = readFileSync(process.env.E2E_OIDO_WAV); voz = w.subarray(44); }
else {
  const r = sintetizar();
  if (r.status !== 0 || r.stdout.length < 16000) { console.error(`no pude sintetizar la frase con Piper (${r.stderr?.toString().slice(-200)}); da E2E_OIDO_WAV o PIPER_BIN/PIPER_VOZ/FFMPEG_BIN`); process.exit(2); }
  voz = r.stdout;
}
const vozS = voz.length / 2 / 16000;
// the microphone loops this wav: 0.3 s of silence, the voice, then 8 s of silence (one sentence per loop, never a repeated one in the clip)
const wav = join(tmp, "voz.wav");
{
  const lead = Buffer.alloc(16000 * 0.3 * 2), cola = Buffer.alloc(16000 * 8 * 2), datos = Buffer.concat([lead, voz, cola]);
  const b = Buffer.alloc(44); b.write("RIFF", 0); b.writeUInt32LE(36 + datos.length, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(datos.length, 40);
  writeFileSync(wav, Buffer.concat([b, datos]));
}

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
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-oidoreal", MOTOR_ADMIN: "codigo-de-administracion-largo-oidoreal" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

// ---- the AI's bridge: the REAL launcher with the REAL ear (whisper through tools/oido-whisper.py); no stub anywhere
const python = process.env.E2E_OIDO_PYTHON ?? "python3";
const oidoCmd = `${python} tools/oido-whisper.py`;
const hijo = arrancar("node", ["tools/mcp-mundo.ts", "--modelo", "claude-sonnet-5", "--oido-cmd", oidoCmd], { MUNDO_URL: `ws://127.0.0.1:${SP}/ws`, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, "puente", "pipe");
const pendientes = new Map(); let resto = "", idMcp = 0;
hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) pendientes.get(m.id)?.(m); } });
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"] });
const errors = [], out = { pasos: [], errors, frase: FRASE, vozSegundos: Math.round(vozS * 10) / 10, oidoCmd }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("numinia.consola-ia.aviso-voz", "1"); } catch { /* blocked */ } }); // the first-time notice is the leg consola-ia-grabar's business
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(`A: ${e}`));
  a.on("console", (m) => { if ((m.type() === "error" && !/Failed to load resource/.test(m.text())) || (m.type() === "warning" && /consola-ia/.test(m.text()))) errors.push(`A console: ${m.text()}`); });
  await a.goto(URL_MUNDO);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });

  await sleep(500);
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-oido-real", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  for (let k = 0; k < 20 && !(await a.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await a.evaluate(() => !!globalThis.__numinia.consola?.actual())) await a.keyboard.press("KeyE"); await a.waitForTimeout(1000); }
  await a.waitForFunction(() => !!document.querySelector("#consola-ia:not([hidden])"), null, { timeout: 20000 });
  await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());

  // ---- 1) R records the voice, R again sends
  await a.keyboard.press("KeyR");
  await a.waitForFunction(() => document.getElementById("consola-ia")?.dataset.grabando === "1", null, { timeout: 8000 });
  nota("1 grabando");
  await sleep(Math.ceil((0.3 + vozS + 1.2) * 1000)); // the sentence and a second of silence after it
  const tEnvio = Date.now();
  await a.keyboard.press("KeyR");
  await a.waitForFunction(() => document.getElementById("consola-ia")?.dataset.grabando === "0", null, { timeout: 4000 });

  // ---- 2) whisper answers: the strip shows what it understood
  const llegada = await a.waitForFunction(() => { const li = document.querySelector("#consola-ia ol li.tu:last-child"); return li && /voz/.test(li.textContent ?? "") ? li.textContent : null; }, null, { timeout: TURNO_S * 1000 }).then((h) => h.jsonValue(), () => null);
  const turnoS = (Date.now() - tEnvio) / 1000;
  const v = await a.evaluate(() => ({ vueltas: [...document.querySelectorAll("#consola-ia ol li")].map((x) => x.textContent), nota: document.querySelector("#consola-ia .nota")?.textContent ?? "" }));
  out.turnoSegundos = Math.round(turnoS * 10) / 10;
  nota("2 entendido", { turnoSegundos: out.turnoSegundos, vueltas: v.vueltas, nota: v.nota });
  verifica(llegada, `whisper's words reached the strip within ${TURNO_S} s`, { v, log: procs.find((x) => x.nombre === "puente")?.log().slice(-500) });
  verifica(/Te ha entendido/.test(v.nota), "the note says «Te ha entendido»", v);
  const dicho = sinTildes(llegada);
  const acertadas = PALABRAS.filter((p) => dicho.includes(p));
  out.palabrasAcertadas = acertadas;
  verifica(acertadas.length >= 2, `at least two of ${PALABRAS.join("/")} are in what it understood`, { llegada });

  // ---- 3) the brain has the same words as a call by voice
  const ll = await usar("llamadas");
  nota("3 cerebro", { llamadas: ll.texto.slice(0, 300) });
  verifica(/voz/i.test(ll.texto) && PALABRAS.filter((p) => sinTildes(ll.texto).includes(p)).length >= 2, "the brain's mailbox has the call by voice with the same words", ll.texto);

  // ---- 4) the bridge's log says where the ear is, never what was said
  const log = procs.find((x) => x.nombre === "puente").log();
  verifica(/con oído \(--oido-cmd\)/.test(log) && !PALABRAS.some((p) => sinTildes(log).includes(p)), "the bridge's log names the ear and carries no word of what was said", log.slice(-400));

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
  console.log(ok ? "E2E CONSOLA-IA-OIDO-REAL OK" : "E2E CONSOLA-IA-OIDO-REAL FALLA");
  process.exit(ok ? 0 : 1);
}

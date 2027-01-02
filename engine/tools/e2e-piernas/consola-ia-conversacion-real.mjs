// e2e-lenta
// e2e leg consola-ia-conversacion-real (integration B): the hands-free CONVERSATION by turns and «Cut» with a REAL ear, no mock of it. A REAL browser, a REAL server and the REAL
// launcher `tools/mcp-mundo.ts --oido-cmd "<python> tools/oido-whisper.py"` (faster-whisper on this machine's CPU) over MCP/stdio, plus a fake voice (`--voz-cmd`: a sine of
// 40 ms per character, so a long answer lasts long enough to be cut). The microphone is Chromium's fake device reading ONE wav: 0.3 s of silence, sentence A (Piper, a spoken
// voice), a long silence, sentence B, a long silence (it loops, but never within the run). Nothing real is recorded.
//   1) «Conversación» (the notice was accepted before) opens the microphone ONCE; the console says «escuchando».
//   2) turn 1: you speak sentence A and stop → «grabando» → «enviando» → whisper → the strip shows «Te ha entendido: «…»» with words of A (two of three) → «pensando»;
//      the brain's `esperar_llamada` gets the same words «con su voz»; the brain answers with `hablar` → «hablando» → «escuchando» again (the microphone does not record while it talks).
//   3) turn 2: sentence B, the same way (a SECOND clip to the same ear: the model is asked again); the latency of each turn (end of the speech → the words on the strip) is measured and printed.
//   4) the brain answers a long text; «Cortar» (the button) in the middle: the voice stops, the bridge says «te cortó a los…», the brain's mailbox has «Te han cortado»;
//      the console goes back to «escuchando».
//   5) «Terminar conversación» closes the microphone (every track ended); the bridge's log says WHERE the ear is and never WHAT was said; no page error.
// Env: CHROME / PW_CORE as in the other legs. E2E_OIDO_PYTHON (a Python with faster-whisper; default `python3`), PIPER_BIN / PIPER_VOZ / FFMPEG_BIN (the synthesis),
// E2E_OIDO_TURNO_S (budget for the words of one turn to reach the strip, default 90), E2E_CONV_HUECO_S (silence between A and B, default 30). Ports E2E_SERVER_PORT / E2E_VITE_PORT (default 8793 / 5293).
// Prints JSON; exit 0 only when all is right. ~90-150 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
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

const FRASE = "Puedes abrir la puerta del almacén y traerme el mapa.", FRASE_B = "Dime qué ves junto a la fuente de la plaza.";
const PALABRAS = ["puerta", "almacen", "mapa"], PALABRAS_B = ["ves", "fuente", "plaza"]; // whisper may miss one; two of three must come out
const HUECO_S = Number(process.env.E2E_CONV_HUECO_S ?? 30);
const sinTildes = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-conv-real-"));

// ---- the spoken sentence: Piper (22.05 kHz) → ffmpeg (16 kHz mono s16le raw). A ready wav can be given instead.
const sintetizar = (frase) => spawnSync("sh", ["-c", `${JSON.stringify(piperBin())} -m ${JSON.stringify(piperVoice())} --output-raw | ${JSON.stringify(ffmpegBin())} -loglevel error -f s16le -ar 22050 -ac 1 -i - -af loudnorm=I=-18:TP=-2 -f s16le -ar 16000 -ac 1 -`],
  { input: `${frase}\n`, maxBuffer: 64 << 20, timeout: 60_000 });
const hablada = (frase) => { const r = sintetizar(frase); if (r.status !== 0 || r.stdout.length < 16000) { console.error(`no pude sintetizar la frase con Piper (${r.stderr?.toString().slice(-200)}); da PIPER_BIN/PIPER_VOZ/FFMPEG_BIN`); process.exit(2); } return r.stdout; };
const vozA = hablada(FRASE), vozB = hablada(FRASE_B);
const segs = (b) => b.length / 2 / 16000, silencio = (s) => Buffer.alloc(Math.round(16000 * s) * 2);
// the microphone reads this wav: 0.3 s of silence, A, HUECO_S of silence, B, 60 s of silence (it loops after ~100 s: never within the run)
const tB = 0.3 + segs(vozA) + HUECO_S; // second in the file where sentence B begins
const wav = join(tmp, "voz.wav");
{
  const datos = Buffer.concat([silencio(0.3), vozA, silencio(HUECO_S), vozB, silencio(60)]);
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

// the fake speech program: 40 ms of sine per character of the text (raw s16le, 16 kHz, mono): a 190-character answer lasts 7.6 s, long enough to be cut
const tts = join(tmp, "tts.mjs");
writeFileSync(tts, ['import { readFileSync } from "node:fs";', 'const t = readFileSync(0, "utf8").trim();', "const n = 640 * t.length, b = Buffer.alloc(n * 2);", "for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i * 0.05)), i * 2);", "process.stdout.write(b);", ""].join("\n"));
// ---- the AI's bridge: the REAL launcher with the REAL ear (whisper through tools/oido-whisper.py) and the fake voice; no stub of the ear anywhere
const python = process.env.E2E_OIDO_PYTHON ?? "python3";
const oidoCmd = `${python} tools/oido-whisper.py`;
const hijo = arrancar("node", ["tools/mcp-mundo.ts", "--modelo", "claude-sonnet-5", "--oido-cmd", oidoCmd, "--voz-cmd", `${JSON.stringify(process.execPath)} ${JSON.stringify(tts)}`], { MUNDO_URL: `ws://127.0.0.1:${SP}/ws`, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, "puente", "pipe");
const pendientes = new Map(); let resto = "", idMcp = 0;
hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) pendientes.get(m.id)?.(m); } });
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"] });
const errors = [], out = { pasos: [], errors, frase: FRASE, vozSegundos: [Math.round(segs(vozA) * 10) / 10, Math.round(segs(vozB) * 10) / 10], oidoCmd }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => {
    try { localStorage.setItem("numinia.consola-ia.aviso-voz", "1"); } catch { /* blocked */ } // the first-time notice is the leg consola-ia-grabar's business
    // the microphone: how many times it is opened and which tracks are alive; the history of the conversation's state with its time (what the console shows in data-conv)
    globalThis.__gum = { n: 0, pistas: [] };
    const md = navigator.mediaDevices, o = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => { globalThis.__gum.n++; const s = await o(c); globalThis.__gum.pistas.push(...s.getTracks()); return s; };
    globalThis.__hist = [];
    addEventListener("DOMContentLoaded", () => new MutationObserver((ms) => { for (const m of ms) { if (m.target.id !== "consola-ia") continue; const c = m.target.dataset.conv ?? ""; if (globalThis.__hist.at(-1)?.c !== c) globalThis.__hist.push({ c, t: Math.round(performance.now()) }); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-conv"], subtree: true }));
  });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(`A: ${e}`));
  a.on("console", (m) => { if ((m.type() === "error" && !/Failed to load resource/.test(m.text())) || (m.type() === "warning" && /consola-ia/.test(m.text()))) errors.push(`A console: ${m.text()}`); });
  await a.goto(URL_MUNDO);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });

  await sleep(500);
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-conversacion-real", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  for (let k = 0; k < 20 && !(await a.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await a.evaluate(() => !!globalThis.__numinia.consola?.actual())) await a.keyboard.press("KeyE"); await a.waitForTimeout(1000); }
  await a.waitForFunction(() => !!document.querySelector("#consola-ia:not([hidden])"), null, { timeout: 20000 });
  await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());

  const conv = () => a.evaluate(() => document.getElementById("consola-ia")?.dataset.conv ?? "");
  const hist = () => a.evaluate(() => globalThis.__hist);
  const estado = async (e, ms = 30000) => verifica(await a.waitForFunction((x) => document.getElementById("consola-ia")?.dataset.conv === x, e, { timeout: ms }).then(() => true, () => false), `the conversation reaches «${e}»`, { hist: await hist() });
  const tus = () => a.evaluate(() => [...document.querySelectorAll("#consola-ia ol li.tu")].map((x) => x.textContent));
  const palabrasDe = (t, lista) => lista.filter((p) => sinTildes(t).includes(p));

  // ---- 1) «Conversación»: the microphone opens ONCE and the console listens
  await mas(a); await a.click("#consola-ia-conversar");
  await a.waitForFunction(() => (document.getElementById("consola-ia")?.dataset.conv ?? "") !== "", null, { timeout: 8000 });
  await sleep(300);
  const t0c = Date.now();
  // «escuchando» lasts a blink: the sentence starts 0.3 s into the file; the history proves it was there
  verifica((await hist()).some((x) => x.c === "escuchando"), "the console listened first", await hist());
  const g1 = await a.evaluate(() => ({ abiertos: globalThis.__gum.n, vivas: globalThis.__gum.pistas.filter((t) => t.readyState === "live").length }));
  nota("1 conversación", g1);
  verifica(g1.abiertos === 1 && g1.vivas === 1, "the microphone opened once and is live", g1);

  // ---- one turn: the words of the sentence reach the strip through the real ear and the brain's mailbox; returns what was measured
  const turno = async (n, palabras, esperaDesde) => {
    const antes = (await tus()).length;
    const llegada = await a.waitForFunction((k) => { const li = [...document.querySelectorAll("#consola-ia ol li.tu")]; return li.length > k ? li[li.length - 1].textContent : null; }, antes, { timeout: TURNO_S * 1000 + 60000 }).then((h) => h.jsonValue(), () => null);
    const h = await hist();
    const env = [...h].reverse().find((x) => x.c === "enviando");
    const tPalabras = await a.evaluate(() => Math.round(performance.now()));
    const nota2 = await a.evaluate(() => document.querySelector("#consola-ia .nota")?.textContent ?? "");
    const turnoS = env ? (tPalabras - env.t) / 1000 : null;
    out[`turno${n}`] = { segundosDesdeEnviando: turnoS === null ? null : Math.round(turnoS * 10) / 10, entendido: llegada };
    nota(`${n} entendido`, { segundosDesdeEnviando: out[`turno${n}`].segundosDesdeEnviando, tira: llegada, nota: nota2, hist: h.map((x) => x.c) });
    verifica(llegada, `turn ${n}: whisper's words reached the strip`, { h, tus: await tus(), log: procs.find((x) => x.nombre === "puente")?.log().slice(-500) });
    verifica(/Te ha entendido/.test(nota2) || /voz/.test(llegada), `turn ${n}: the console says it understood`, { nota2, llegada });
    verifica(palabrasDe(llegada, palabras).length >= 2, `turn ${n}: at least two of ${palabras.join("/")} are in what it understood`, { llegada });
    verifica(["escuchando", "grabando", "enviando"].every((x) => h.some((y) => y.c === x)), `turn ${n}: it went listening → recording → sending`, h);
    const ll = await usar("esperar_llamada", { segundos: 20 });
    verifica(/voz/i.test(ll.texto) && palabrasDe(ll.texto, palabras).length >= 2, `turn ${n}: the brain's call by voice carries the same words`, ll.texto);
    return { llegada, turnoS };
  };

  // ---- 2) turn 1: sentence A; the brain answers briefly; hablando → escuchando
  await turno(1, PALABRAS);
  const corta = usar("hablar", { texto: "Claro, voy a la puerta del almacén." });
  const rC = await corta;
  verifica(!rC.error, "the brain spoke", rC);
  await estado("escuchando", 20000);
  const h2 = (await hist()).map((x) => x.c);
  nota("2 hablando", { hist: h2 }); // «hablando» lasts as long as the voice (2 s here): the history proves it was there
  verifica(h2.lastIndexOf("hablando") > h2.lastIndexOf("pensando") && h2.at(-1) === "escuchando", "pensando → hablando → escuchando", h2);
  nota("2 de nuevo escuchando", { cuando: Math.round((Date.now() - t0c) / 1000) });
  verifica(Date.now() - t0c < (tB - 1) * 1000, `turn 1 was done before sentence B begins (${Math.round(tB)} s into the loop); raise E2E_CONV_HUECO_S if the machine is slow`, { sDesdeInicio: (Date.now() - t0c) / 1000, tB });

  // ---- 3) turn 2: sentence B (a second clip to the same ear)
  await turno(2, PALABRAS_B);
  const gmid = await a.evaluate(() => ({ abiertos: globalThis.__gum.n, vivas: globalThis.__gum.pistas.filter((t) => t.readyState === "live").length }));
  verifica(gmid.abiertos === 1 && gmid.vivas === 1, "the microphone stayed open once through two turns", gmid);

  // ---- 4) a long answer, cut in the middle with the button
  const larga = usar("hablar", { texto: "Veo la fuente de la plaza con el agua quieta, dos farolas encendidas y un banco vacío; el camino hacia el almacén sigue despejado y no hay nadie más cerca." });
  const visibleCortar = () => a.evaluate(() => { const c = document.getElementById("consola-ia-cortar"); return !!c && !c.hidden; });
  await a.waitForFunction(() => document.getElementById("consola-ia")?.dataset.conv === "hablando", null, { timeout: 20000 }).catch(() => {});
  verifica((await conv()) === "hablando" && (await visibleCortar()), "while the long answer sounds the console says «hablando» and «Cortar» shows", { conv: await conv(), hist: await hist() });
  await sleep(1500);
  await mas(a); await a.click("#consola-ia-cortar");
  const rL = await larga;
  nota("4 cortada", { respuesta: rL.texto });
  verifica(/te cortó a los|te cortó antes/.test(rL.texto), "the bridge says it was cut", rL.texto);
  await estado("escuchando", 15000);
  const ll2 = await usar("llamadas");
  verifica(/Te han cortado/.test(ll2.texto), "the brain's mailbox has «Te han cortado»", ll2.texto);
  verifica(await a.evaluate(() => { const c = document.getElementById("consola-ia-cortar"); return !c || c.hidden; }), "«Cortar» goes away once nothing is left to cut");

  // ---- 5) end: «Terminar conversación» closes the microphone; the bridge's log never carries what was said
  await mas(a); await a.click("#consola-ia-conversar");
  await a.waitForFunction(() => document.getElementById("consola-ia")?.dataset.conv === "", null, { timeout: 5000 });
  await sleep(300);
  const g2 = await a.evaluate(() => ({ abiertos: globalThis.__gum.n, vivas: globalThis.__gum.pistas.filter((t) => t.readyState === "live").length }));
  nota("5 terminada", g2);
  verifica(g2.vivas === 0, "every track of the microphone ended", g2);
  const log = procs.find((x) => x.nombre === "puente").log();
  verifica(/con oído \(--oido-cmd\)/.test(log) && ![...PALABRAS, ...PALABRAS_B].some((p) => sinTildes(log).includes(p)), "the bridge's log names the ear and carries no word of what was said", log.slice(-400));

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
  console.log(ok ? "E2E CONSOLA-IA-CONVERSACION-REAL OK" : "E2E CONSOLA-IA-CONVERSACION-REAL FALLA");
  process.exit(ok ? 0 : 1);
}

async function mas(p) { if (await p.evaluate(() => document.getElementById("consola-ia-conversar")?.hidden !== false)) await p.click("#consola-ia-mas"); }

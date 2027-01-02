// e2e-lenta
// e2e leg consola-ia-vr (story 6): the AI's console on the WRIST of a headset (Quest 3 emulated with IWER; not a Quest). Own server and page
// (E2E_SERVER_PORT / E2E_VITE_PORT, default 8781 / 5281; story 6 uses 8788 / 5287) on a throwaway world with ONE registered agent whose bridge is the real
// PuenteMundo with a stub ear and a fake voice. Inside the AI's bubble, in VR:
//   1) the watch has a button for the console (the 7th), found by the ray; outside a bubble it is not there (unit-tested in test/consola-ia-vr.test.ts);
//   2) the ray + trigger on it opens the panel on «Consola de la IA»: the state line (name · light · model) and «Hablar»; no row offers «Escribir»;
//   3) with an answer kept the panel lists «Última respuesta» whose «Escuchar» repeats it; «Hablar» asks the first-time notice as a card;
//      «Entendido, grabar» records (the panel says «Grabando…», the watch's button turns red), «Enviar» sends ONE clip to the AI's ear, and «Cancelar» throws one away.
// What a real Quest adds (hands, the real microphone permission prompt, the sound in the ears) is listed in the story's report as «sin comprobar».
// Env: PW_CORE, CHROME, CANVAS=<dir> (the panel's canvas as png). Prints the steps; exit 0 only when all is right. ~90 s (slow: skipped without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8781), VP = Number(process.env.E2E_VITE_PORT ?? 5281);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-vr-"));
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
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-movil", MOTOR_ADMIN: "codigo-de-administracion-largo-vr" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;
process.env.BASE = URL_MUNDO;
process.on("exit", () => { try { hijo.stdin.end(); } catch { /* gone */ } for (const x of procs) { try { x.p.kill("SIGTERM"); } catch { /* gone */ } } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ } });


// ---- the AI's bridge: the real PuenteMundo with a stub ear; every clip it hears is written to `oido.log` (one JSON line per clip)
const oidoLog = join(tmp, "oido.log"), puenteJs = join(tmp, "puente.ts"), tts = join(tmp, "tts.mjs");
// the fake speech program: 40 ms of sine per character (a long answer lasts long enough to be cut) of the text (raw s16le, 16 kHz, mono)
writeFileSync(tts, ["import { readFileSync } from \"node:fs\";", "const t = readFileSync(0, \"utf8\").trim();", "const n = 640 * t.length, b = Buffer.alloc(n * 2);", "for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i * 0.05)), i * 2);", "process.stdout.write(b);", ""].join("\n"));
writeFileSync(oidoLog, "");
writeFileSync(puenteJs, [
  `import { readFileSync, appendFileSync } from "node:fs";`,
  `import { clavePrivada, firmarBillete } from ${JSON.stringify(join(REPO, "packages/agent/src/llave.ts"))};`,
  `import { vozDeComando } from ${JSON.stringify(join(REPO, "packages/agent/src/voz-cmd.ts"))};`,
  `import { ServidorMcp } from ${JSON.stringify(join(REPO, "packages/agent/src/mcp.ts"))};`,
  `import { INSTRUCCIONES, PuenteMundo } from ${JSON.stringify(join(REPO, "packages/agent/src/mcp-mundo.ts"))};`,
  `const privada = clavePrivada(readFileSync(${JSON.stringify(join(claves, "hermes.clave"))}, "utf8"));`,
  `const oido = async (pcm) => { let max = 0; for (const v of pcm) max = Math.max(max, Math.abs(v)); appendFileSync(${JSON.stringify(oidoLog)}, JSON.stringify({ muestras: pcm.length, max }) + "\\n"); return "hola desde la prueba"; };`,
  `const puente = new PuenteMundo({ url: "ws://127.0.0.1:${SP}/ws", id: "hermes", modelo: "claude-sonnet-5", voz: vozDeComando(${JSON.stringify(JSON.stringify(process.execPath) + " " + JSON.stringify(tts))}), oido, firmar: (b) => firmarBillete({ ...b, privada }) });`,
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

import { correr } from "../e2e-menu-vr-comun.mjs";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";
const FLAGS = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"];

await correr("CONSOLA-IA-VR", { args: FLAGS }, async (s) => {
  const { a, paso, ctl, esperar, lienzo, pulsarHasta, pulsarZona, gatillo } = s;
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-vr", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  paso("la IA está en el mundo", !mira.error, { mira: mira.texto.slice(0, 160) });
  paso("al entrar en su burbuja la consola la conoce y NO sale sola (historia 8: espera a E)", await esperar(() => !!globalThis.__numinia.consola?.actual() && !document.querySelector("#consola-ia:not([hidden])"), null, 20000));
  await ctl(() => globalThis.__numinia.consola.abrir()); // what E does on a screen; in the headset the wrist panel's verbs open it by themselves
  paso("abrir la caja la enseña", await esperar(() => !!document.querySelector("#consola-ia:not([hidden])"), null, 8000));
  await s.entrarVR();
  const dicho = await usar("hablar", { texto: "te oigo bien desde el visor" });
  paso("la IA dice algo en voz alta", !dicho.error, dicho);
  paso("la consola guarda esa respuesta", await esperar(() => Number(document.getElementById("consola-ia")?.dataset.respuesta ?? 0) > 0, null, 15000));
  const tieneIa = () => globalThis.__numinia.view.vr.reloj.diagnostico().botones.includes("ia");
  await ctl(() => globalThis.__mirarMuneca());
  paso("la muñeca enseña el reloj", await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 6000));
  paso("dentro de la burbuja el reloj tiene el botón de la consola", await esperar(tieneIa, null, 4000), { botones: await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico().botones) });
  const abrir = async () => {
    await ctl(() => globalThis.__mirarMuneca()); await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 4000); await a.waitForTimeout(300);
    const en = await ctl(() => globalThis.__numinia.view.vr.reloj.botonMundo("ia"));
    if (!en) return false;
    await ctl((w) => globalThis.__apuntar(w), en); await a.waitForTimeout(250);
    await gatillo();
    const ok = await esperar(() => globalThis.__numinia.view.vr.menu.abierto && globalThis.__numinia.view.vr.menu.vista === "ia", null, 4000);
    await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(150);
    return ok;
  };
  paso("rayo + gatillo en el botón abre el panel en «Consola de la IA»", await abrir());
  const estado = () => ctl(() => { const m = globalThis.__numinia.view.vr.menu; m.pintar(); return m.estado(); });
  // A press by LABEL: the panel's rows move while the console changes (a replay that still sounds adds a «Cortar» row, a conversation takes «Mensaje de voz» away),
  // so an index read earlier points at another button. Every try re-reads the panel, finds the button by its text and only then presses it.
  const pulsarFila = async (re, fn, arg) => { for (let i = 0; i < 4; i++) { const ix = (await estado()).filasBotones.findIndex((t) => re.test(t)); if (ix < 0) { await sleep(300); continue; } if (!(await pulsarZona(100 + ix))) return false; if (await esperar(fn, arg, 2500)) return true; } return false; };
  let e = await estado();
  paso("la primera fila es el estado en una línea: nombre · luz · modelo", /^Hermes · .+ · Modelo: claude-sonnet-5$/.test(e.filas[0] ?? ""), { filas: e.filas });
  paso("con respuesta guardada hay «Última respuesta» (Escuchar) y «Mensaje de voz» (Hablar); ninguna fila ofrece escribir",
    e.filas.includes("Última respuesta") && e.filas.includes("Mensaje de voz") && !e.filas.some((f) => /escribir/i.test(f)) && !e.filasBotones.some((f) => /escribir/i.test(f)), { filas: e.filas, botones: e.filasBotones });
  await a.waitForTimeout(300); await lienzo("menu", "vr-consola-ia");
  const iEsc = e.filasBotones.findIndex((t) => t === "Última respuesta"), iGra = e.filasBotones.findIndex((t) => t === "Mensaje de voz");
  paso("el panel dibuja un botón por verbo (Escuchar, Hablar)", iEsc >= 0 && iGra >= 0, { botones: e.filasBotones });
  // Escuchar: the ear hears nothing; the console says it plays the kept answer (its note changes and the bar's «Escuchar» is the same verb)
  const sonaAntes = await ctl(() => document.getElementById("consola-ia").dataset.sonando ?? "0");
  paso("rayo + gatillo en «Escuchar» repite la respuesta (la consola la reproduce)", await pulsarHasta(100 + iEsc, () => document.getElementById("consola-ia").dataset.sonando === "1" || /Parar/.test(document.getElementById("consola-ia-escuchar")?.textContent ?? "")), { sonaAntes });
  await ctl(() => { const b = document.getElementById("consola-ia-escuchar"); if (/Parar/.test(b?.textContent ?? "")) b.click(); }); // stop what is left of it (the bar's own button; only if it still sounds: a second click would start it again)
  await esperar(() => document.getElementById("consola-ia").dataset.sonando !== "1" && !/Parar/.test(document.getElementById("consola-ia-escuchar")?.textContent ?? ""), null, 8000);
  // Grabar: first time, the notice
  paso("rayo + gatillo en «Hablar» enseña el aviso de la primera vez como ficha", await pulsarFila(/^Mensaje de voz$/, () => globalThis.__numinia.view.vr.menu.estado().contenido === "ficha"));
  e = await estado();
  paso("la ficha dice a quién va la voz, con «Ahora no» y «Entendido, grabar»", /Antes de grabar/.test(e.filas.join(" ")) || /Antes de grabar/.test(e.titulo ?? "") , { filas: e.filas, botones: e.filasBotones, titulo: e.titulo });
  await lienzo("menu", "vr-consola-ia-aviso");
  const antes = clips().length;
  // «Entendido, grabar» is the card's step (button 101: «Volver» is 100); the swiftshader loop may need a second press
  paso("rayo + gatillo en «Entendido, grabar» empieza a grabar", await pulsarHasta(101, () => document.getElementById("consola-ia").dataset.grabando === "1"));
  await a.waitForTimeout(1500);
  e = await estado();
  paso("el panel dice «Grabando…» con los segundos y ofrece «Enviar» (esa fila) y «Cancelar» (tirarla)", e.filas.some((f) => /Grabando… \d+ s de \d+ s/.test(f)) && e.filasBotones.some((f) => /Grabando/.test(f)) && e.filasBotones.some((f) => /Tirar la grabación/.test(f)), { filas: e.filas, botones: e.filasBotones });
  await lienzo("menu", "vr-consola-ia-grabando");
  paso("rayo + gatillo en «Cancelar» tira la grabación: nada llega al oído de la IA", await pulsarFila(/Tirar la grabación/, () => document.getElementById("consola-ia").dataset.grabando === "0") && clips().length === antes, { clips: clips().length, antes });
  paso("rayo + gatillo en «Hablar» otra vez graba (el aviso ya está aceptado)", await pulsarFila(/^Mensaje de voz$/, () => document.getElementById("consola-ia").dataset.grabando === "1"));
  await a.waitForTimeout(1500);
  // the recording row carries «Enviar»
  paso("rayo + gatillo en «Enviar» manda UN clip al oído de la IA", await pulsarFila(/Grabando/, () => document.getElementById("consola-ia").dataset.grabando === "0"));
  let n = 0; while (clips().length === antes && n++ < 40) await sleep(250);
  paso("el oído de la IA oyó exactamente un clip", clips().length === antes + 1, { antes, ahora: clips().length });
  // story 5 on the wrist: «Conversación» opens the headset's microphone (the notice was accepted above), the row becomes the live state with «Terminar conversación»,
  // «Hablar» goes away; while the AI talks a «Cortar» row appears and the ray cuts its voice; «Terminar conversación» closes the microphone.
  e = await estado();
  paso("con la burbuja y sin grabar el panel ofrece «Conversación» y no hay «Cortar» (nada que cortar)", e.filasBotones.includes("Conversación sin manos") && !e.filasBotones.some((t) => /Cortar a la IA/.test(t)), { botones: e.filasBotones });
  paso("rayo + gatillo en «Conversación» abre el micro del visor y arranca la conversación", await pulsarFila(/^Conversación sin manos$/, () => (document.getElementById("consola-ia").dataset.conv ?? "") !== ""));
  await a.waitForTimeout(800); e = await estado();
  paso("la fila pasa a «Conversación: …» sin nombrar ninguna tecla, con «Terminar conversación»; ya no hay «Mensaje de voz»", e.filas.some((f) => /^Conversación: /.test(f) && !/\bEsc\b|tecla/.test(f)) && e.filasBotones.some((t) => /^Conversación: /.test(t)) && !e.filasBotones.includes("Mensaje de voz"), { filas: e.filas, botones: e.filasBotones });
  await lienzo("menu", "vr-consola-ia-conversacion");
  const larga = usar("hablar", { texto: "Esta es una respuesta larga de prueba para la conversación desde el visor. ".repeat(2) }); // 156 characters ≈ 6 s of the fake voice (the tool takes at most 190): long enough to be found and cut
  paso("mientras la IA habla aparece la fila «Cortar a la IA»", await (async () => { // `estado()` repaints the panel each time; a try every 250 ms for 10 s (the fake voice lasts ~6 s)
    for (let i = 0; i < 40; i++) { e = await estado(); if (e.filasBotones.some((t) => /Cortar a la IA/.test(t))) return true; await sleep(250); } return false; })(), { botones: e.filasBotones, larga: await Promise.race([larga, sleep(10).then(() => "pendiente")]), consola: await ctl(() => ({ ...document.getElementById("consola-ia").dataset })) });
  await lienzo("menu", "vr-consola-ia-cortar");
  paso("rayo + gatillo en «Cortar» para la voz de la IA: ella lo sabe", await pulsarFila(/Cortar a la IA/, () => !document.getElementById("consola-ia-cortar") || document.getElementById("consola-ia-cortar").hidden) && /te cortó a los|te cortó antes/.test((await larga).texto));
  paso("rayo + gatillo en «Terminar conversación» cierra la conversación", await pulsarFila(/^Conversación: /, () => (document.getElementById("consola-ia").dataset.conv ?? "") === ""));
  await usar("llamadas");
  await ctl(() => globalThis.__numinia.view.vr.exit());
  paso("sale de VR", await esperar(() => !globalThis.__numinia.view.vr.active, null, 8000));
});

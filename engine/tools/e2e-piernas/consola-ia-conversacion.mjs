// e2e-lenta
// e2e leg consola-ia-conversacion (story 5): the hands-free conversation by turns and «Cut», in a REAL browser. Starts its OWN server and page (ports
// E2E_SERVER_PORT / E2E_VITE_PORT, default 8781 / 5281) on a throwaway world folder with ONE registered agent, whose bridge is the real `PuenteMundo` with a stub
// ear (`oido`: answers «turno N») and a stub voice (`voz`: 5 s of a sine). The microphone is Chromium's fake device reading a wav that ALTERNATES speech and
// silence (1.3 s of a 440 Hz tone, then 2.7 s of quiet, looping): nothing real is recorded. The test plays the brain through the bridge's MCP tools.
//   1) the first press asks for the notice of the voice (no microphone yet); the yes starts the conversation: the microphone opens ONCE, the console says «escuchando».
//   2) two complete turns: you speak, you stop → «enviando» → the ear's words → «pensando» → the brain's `hablar` → «hablando» → «escuchando». The ear got exactly one
//      clip per turn (every «enviando» is one clip), and the state is never «grabando» straight after «hablando» (the microphone does not record while the AI talks).
//      The loop's speech bursts that fall while the AI talks make no clip.
//   3) «Cut» (the button, and the key reassigned to Z) in the middle of a long answer: the voice stops here (no more frames after a moment) and there (the bridge says
//      «te cortó a los…» and the brain's mailbox has «Te han cortado»); the console goes back to «escuchando»; the conversation goes on and a later turn still works.
//   4) Esc while a turn is being recorded throws it away (no clip) and the conversation stays; Esc again ends it and the microphone is closed (every track ended).
//   5) the conversation also ends by itself when you leave the bubble (microphone closed), when you press V (the proximity microphone), and when you start to write.
//   6) a person without a notice yet: the yes of the notice also starts the conversation; a second page in the bubble gets no clip, no piece, no «cut».
//   7) no page error.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~120 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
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

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-conv-"));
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
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-grabar", MOTOR_ADMIN: "codigo-de-administracion-largo-conv" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;


// ---- the AI's bridge: the real PuenteMundo with a stub ear (every clip is logged; it answers «turno N») and a stub voice (5 s of a sine)
const oidoLog = join(tmp, "oido.log"), puenteJs = join(tmp, "puente.ts");
writeFileSync(oidoLog, "");
writeFileSync(puenteJs, [
  `import { readFileSync, appendFileSync } from "node:fs";`,
  `import { clavePrivada, firmarBillete } from ${JSON.stringify(join(REPO, "packages/agent/src/llave.ts"))};`,
  `import { ServidorMcp } from ${JSON.stringify(join(REPO, "packages/agent/src/mcp.ts"))};`,
  `import { INSTRUCCIONES, PuenteMundo } from ${JSON.stringify(join(REPO, "packages/agent/src/mcp-mundo.ts"))};`,
  `const privada = clavePrivada(readFileSync(${JSON.stringify(join(claves, "hermes.clave"))}, "utf8"));`,
  `let turno = 0;`,
  `const oido = async (pcm) => { let max = 0; for (const v of pcm) max = Math.max(max, Math.abs(v)); appendFileSync(${JSON.stringify(oidoLog)}, JSON.stringify({ muestras: pcm.length, max }) + "\\n"); return "turno " + (++turno); };`,
  `const voz = async () => Int16Array.from({ length: 16000 * 5 }, (_, i) => Math.round(8000 * Math.sin(i / 9)));`,
  `const puente = new PuenteMundo({ url: "ws://127.0.0.1:${SP}/ws", id: "hermes", modelo: "claude-sonnet-5", oido, voz, firmar: (b) => firmarBillete({ ...b, privada }) });`,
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
// ---- the microphone: Chromium's fake device reads this wav (16 kHz mono 16-bit, 4 s: 1.3 s of 440 Hz then 2.7 s of quiet) in a loop
const wav = join(tmp, "voz.wav");
{ const n = 16000 * 4, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(i < 16000 * 1.3 ? Math.round(9000 * Math.sin((2 * Math.PI * 440 * i) / 16000)) : 0, 44 + i * 2); writeFileSync(wav, b); }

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
      // every microphone the page opens, to prove it opens with the conversation and closes with it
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
      globalThis.__vozia = { piezas: 0, lineas: [] };
      const s = globalThis.__numinia.session; let cur = s.onVozIA;
      Object.defineProperty(s, "onVozIA", { configurable: true, get: () => cur, set: (f) => { cur = f ? (m) => { if (m.tipo === "pieza") globalThis.__vozia.piezas++; else globalThis.__vozia.lineas.push(m.codigo); f(m); } : f; } });
      globalThis.__avisos = []; const box = document.getElementById("avisos"); if (box) new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) globalThis.__avisos.push(n.textContent); }).observe(box, { childList: true, subtree: true });
      // the history of the conversation's state (what the console shows in data-conv), every change once
      globalThis.__hist = []; new MutationObserver((ms) => { for (const m of ms) { if (m.target.id !== "consola-ia") continue; const c = m.target.dataset.conv ?? ""; if (globalThis.__hist.at(-1) !== c) globalThis.__hist.push(c); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-conv"], subtree: true });
    });
    return p;
  };
  const ver = (p) => p.evaluate(() => {
    const s = document.getElementById("consola-ia"), vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none";
    const cv = document.getElementById("consola-ia-conversar"), ct = document.getElementById("consola-ia-cortar"), chip = document.getElementById("consola-ia-chip-conversar"), chipX = document.getElementById("consola-ia-chip-cortar");
    const gum = globalThis.__gum;
    return {
      consola: !!s && !s.hidden, conv: s?.dataset.conv ?? "", linea: document.getElementById("consola-ia-conversacion")?.textContent ?? "", lineaVisible: vis(document.getElementById("consola-ia-conversacion")),
      aviso: vis(document.getElementById("consola-ia-aviso-voz")), nota: s?.querySelector(".nota")?.textContent ?? "",
      conversar: cv?.querySelector("span")?.textContent ?? null, conversarTecla: cv?.querySelector("kbd")?.textContent ?? null, conversarPulsado: cv?.getAttribute("aria-pressed"), chipConversar: vis(chip), chipEnLaBarra: chip?.parentElement?.id === "acciones",
      cortar: vis(ct), cortarTecla: ct?.querySelector("kbd")?.textContent ?? null, chipCortar: vis(chipX), chipCortarEnLaBarra: chipX?.parentElement?.id === "acciones",
      microfonoAbierto: gum.n, pistasVivas: gum.pistas.filter((t) => t.readyState === "live").length, piezasRecibidas: globalThis.__vozia.piezas, lineas: globalThis.__vozia.lineas,
      avisos: globalThis.__avisos ?? [], hist: globalThis.__hist.filter(Boolean), recibidas: globalThis.__numinia.voz.estado.recibidas,
    };
  });
  const espera = async (p, f, msg, ms = 20000, arg = null) => { const v = await p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false); verifica(v, msg, v ? {} : await ver(p).catch(() => ({}))); };
  const suelta = (p) => p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  const conv = (p) => p.evaluate(() => document.getElementById("consola-ia")?.dataset.conv ?? "");
  const aEstado = (p, e, ms = 25000) => espera(p, (x) => document.getElementById("consola-ia")?.dataset.conv === x, `the conversation reaches «${e}»`, ms, e);
  const veces = (h, e) => h.filter((x, i) => x === e && h[i - 1] !== e).length;

  // ---- the AI joins; two pages are in its bubble
  await sleep(500);
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-conversacion", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  const a = await abrir("A", { teclasSuyas: { "ia-conversar": "F9", "ia-cortar": "KeyZ" }, avisoAceptado: true }), b = await abrir("B");
  for (const p of [a, b]) { for (let k = 0; k < 20 && !(await p.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await p.evaluate(() => !!globalThis.__numinia.consola?.actual())) await p.keyboard.press("KeyE"); await p.waitForTimeout(1000); } await espera(p, () => !!document.querySelector("#consola-ia:not([hidden])"), "the console shows when the AI's bubble is entered"); }

  // ---- 1) B has no notice yet: the first press asks; nothing opened; the yes starts the conversation; it ends again at once
  const v0 = await ver(b);
  nota("0 consola B", v0);
  verifica(v0.conversar === "Conversación" && v0.conversarTecla === "" && !v0.chipConversar, "«Conversación» shows as a button behind «⋯» (no chip any more), with no key by default", v0);
  verifica(!v0.cortar && !v0.chipCortar, "«Cortar» is not shown while there is nothing to cut", v0);
  await (await mas(b), b).click("#consola-ia-conversar");
  await espera(b, () => !document.getElementById("consola-ia-aviso-voz")?.hidden, "the first press shows the notice of the voice", 4000);
  const v1 = await ver(b);
  verifica(v1.conv === "" && v1.microfonoAbierto === 0, "the notice first: no conversation, microphone never opened", v1);
  await b.click("#consola-ia-aviso-no");
  verifica((await ver(b)).conv === "" && (await ver(b)).microfonoAbierto === 0, "«Ahora no»: nothing opened", await ver(b));
  await (await mas(b), b).click("#consola-ia-conversar"); await b.click("#consola-ia-aviso-aceptar");
  await espera(b, () => document.getElementById("consola-ia")?.dataset.conv !== "", "the yes also starts the conversation", 8000);
  const v1c = await ver(b);
  nota("1 B en conversación", v1c);
  verifica(v1c.microfonoAbierto === 1 && v1c.pistasVivas === 1 && v1c.lineaVisible && /Conversación/.test(v1c.linea) && /Esc/.test(v1c.linea), "the microphone opened once and the live line says what is going on and how to stop", v1c);
  verifica(v1c.conversar === "Terminar conversación" && v1c.conversarPulsado === "true", "the button turns into «Terminar conversación» (pressed)", v1c);
  verifica(v1c.avisos.some((x) => /Conversación con Hermes encendida/.test(x)), "it tells a screen reader", v1c.avisos);
  await (await mas(b), b).click("#consola-ia-conversar");
  await espera(b, () => document.getElementById("consola-ia")?.dataset.conv === "", "the button ends it", 4000);
  await sleep(300);
  const v1d = await ver(b);
  verifica(v1d.pistasVivas === 0 && v1d.avisos.some((x) => /Conversación terminada\. El micrófono está cerrado/.test(x)), "the microphone is closed and it says so", v1d);
  await sleep(1500); await usar("llamadas"); // whatever B said by chance is read: the mailbox starts clean
  const base = clips().length;

  // ---- 2) two complete turns on A
  await suelta(a);
  await (await mas(a), a).click("#consola-ia-conversar");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.conv !== "", "the conversation starts", 8000);
  const va = await ver(a);
  verifica(va.microfonoAbierto === 1 && va.conversarTecla === "F9", "the microphone opened once; the button wears the key F9", va);
  await aEstado(a, "pensando", 30000); // «grabando» and «enviando» are over in a blink (the stub ear answers at once): the history proves they happened
  const hp = (await ver(a)).hist;
  verifica(["escuchando", "grabando", "enviando", "pensando"].every((x, i) => hp[i] === x), "the first turn went listening → recording → sending → thinking", hp);
  const e1 = await usar("esperar_llamada", { segundos: 20 });
  verifica(/turno 1/.test(e1.texto) && /voz/i.test(e1.texto), "the brain was called with what the ear understood", e1.texto);
  const ver1 = await ver(a);
  verifica(ver1.cortar, "while the AI thinks «Cortar» shows", ver1);
  const h1 = usar("hablar", { texto: "Primera respuesta, larga de prueba" });
  await aEstado(a, "hablando", 15000);
  const vh = await ver(a);
  verifica(/habla/.test(vh.linea) && /silencio/.test(vh.linea), "while it talks the line says the microphone is quiet", vh);
  verifica((await h1).texto.length > 0, "the first answer was spoken");
  await aEstado(a, "pensando", 40000); // its voice ended → listening again → a second turn (the history shows the road)
  const hp2 = (await ver(a)).hist, k = hp2.indexOf("hablando");
  verifica(k > 0 && hp2.slice(k, k + 4).join() === "hablando,escuchando,grabando,enviando", "after its voice the microphone listens again and takes a second turn", hp2);
  const e2 = await usar("esperar_llamada", { segundos: 20 });
  verifica(/turno 2/.test(e2.texto), "the second turn reached the brain", e2.texto);
  nota("2 dos turnos", { clips: clips().length - base, hist: (await ver(a)).hist });

  // ---- 3) «Cut» (the key reassigned to Z) in the middle of the second answer
  const h2 = usar("hablar", { texto: "Segunda respuesta, muy larga, que va a ser cortada" });
  await aEstado(a, "hablando", 15000);
  await sleep(1200);
  await suelta(a);
  const antesCorte = await ver(a);
  await a.keyboard.press("KeyZ");
  await aEstado(a, "escuchando", 4000);
  const r2 = await h2;
  verifica(/te cortó a los/.test(r2.texto), "the bridge says it was cut part of the way", r2.texto);
  await sleep(1600);
  const r0 = (await ver(a)).recibidas; await sleep(2500);
  const vc = await ver(a);
  nota("3 cortada", { antes: antesCorte.recibidas, r0, despues: vc.recibidas });
  verifica(vc.recibidas === r0, "no more of its voice arrives after the cut", { r0, ahora: vc.recibidas });
  verifica(r0 - antesCorte.recibidas < 150, "and what came after the cut was a few frames of what was already on the way, not the rest of 5 s (250 frames)", { r0, antes: antesCorte.recibidas });
  verifica(vc.avisos.some((x) => /Has cortado a Hermes: deja de hablar/.test(x)), "it tells a screen reader", vc.avisos);
  const ll = await usar("llamadas");
  verifica(/Te han cortado/.test(ll.texto) && /mientras hablabas/.test(ll.texto), "the brain's mailbox says it was cut while talking", ll.texto);
  verifica(vc.conv !== "" && vc.pistasVivas === 1, "the conversation goes on (microphone still open)", vc);
  // it still works after a cut: the next turn arrives, and this time the AI is cut while it THINKS (the button)
  await aEstado(a, "pensando", 30000);
  const e3 = /turno 3/.test(ll.texto) ? ll : await usar("esperar_llamada", { segundos: 20 }); // the third turn may already have come with the cut news
  verifica(/turno 3/.test(e3.texto), "a turn after the cut still arrives", e3.texto);
  await (await mas(a), a).click("#consola-ia-cortar");
  await aEstado(a, "escuchando", 4000);
  const ll3 = await usar("llamadas");
  verifica(/Te han cortado/.test(ll3.texto) && /no hablabas/.test(ll3.texto), "a cut while it thinks reaches the brain too", ll3.texto);
  const tarde = await usar("hablar", { texto: "Mi respuesta, llegó tarde" });
  verifica(/solo escrito: una persona de tu burbuja te cortó mientras pensabas/.test(tarde.texto), "the answer thought up before the cut is written, not spoken", tarde.texto);

  // ---- 4) Esc: first the turn in the air, then the conversation
  await suelta(a);
  await aEstado(a, "grabando", 15000);
  await a.keyboard.press("Escape");
  await sleep(300);
  const ve = await ver(a);
  verifica(ve.conv !== "" && ve.pistasVivas === 1, "the first Esc cancels the turn and keeps the conversation (microphone still open)", ve);
  verifica(ve.avisos.some((x) => /Turno cancelado/.test(x)), "it says the turn was cancelled", ve.avisos);
  for (let i = 0; i < 8 && (await conv(a)) !== ""; i++) { await a.keyboard.press("Escape"); await sleep(250); }
  await espera(a, () => document.getElementById("consola-ia")?.dataset.conv === "", "Esc, pressed again, ends the conversation", 4000);
  await sleep(400);
  const vf = await ver(a);
  verifica(vf.pistasVivas === 0 && vf.avisos.some((x) => /Conversación terminada/.test(x)), "the microphone is closed (every track ended) and it says so", vf);
  await sleep(1500);
  const hist = vf.hist, enviadas = veces(hist, "enviando"), recibidas = clips().length - base;
  nota("4 Esc", { hist, enviadas, recibidas });
  verifica(enviadas === recibidas, "every «enviando» was one clip at the ear, and no clip came without it", { enviadas, recibidas });
  verifica(!hist.some((x, i) => x === "grabando" && hist[i - 1] === "hablando"), "the microphone never records straight after the AI talked", hist);
  verifica(!hist.some((x, i) => x === "grabando" && hist[i - 1] === "pensando"), "nor while it thinks", hist);

  // ---- 5) it ends by itself: leaving the bubble, the proximity microphone, writing
  await suelta(a);
  await a.keyboard.press("F9");
  await espera(a, () => document.getElementById("consola-ia")?.dataset.conv !== "", "X starts the conversation", 8000);
  const ia0 = await a.evaluate(() => globalThis.__numinia.session.remotePositions()[0]);
  const lejos = { x: ia0.x + 45, z: ia0.z };
  await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), lejos);
  await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, lejos, { timeout: 40000 });
  await espera(a, () => !document.querySelector("#consola-ia:not([hidden])"), "leaving the bubble removes the console", 8000);
  await sleep(500);
  const vs = await ver(a);
  nota("5 salir", vs);
  verifica(vs.pistasVivas === 0 && vs.avisos.some((x) => /Has salido de la burbuja: la conversación terminó y el micrófono está cerrado/.test(x)), "leaving ended it, the microphone is closed and it says so", vs);
  await a.context().close();

  const c = await abrir("C", { avisoAceptado: true });
  for (let k = 0; k < 20 && !(await c.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await c.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await c.evaluate(() => !!globalThis.__numinia.consola?.actual())) await c.keyboard.press("KeyE"); await c.waitForTimeout(1000); } await espera(c, () => !!document.querySelector("#consola-ia:not([hidden])"), "the third page shows the console");
  await suelta(c); await (await mas(c), c).click("#consola-ia-conversar"); await espera(c, () => document.getElementById("consola-ia")?.dataset.conv !== "", "it starts", 8000);
  await c.keyboard.press("KeyV");
  await espera(c, () => document.getElementById("consola-ia")?.dataset.conv === "", "V (the proximity microphone) ends the conversation", 5000);
  const vv = await ver(c);
  verifica(vv.avisos.some((x) => /micrófono de proximidad: la conversación terminó/.test(x)), "it says why", vv.avisos);
  await c.keyboard.press("KeyV"); await sleep(500); // the proximity microphone off again
  await suelta(c); await (await mas(c), c).click("#consola-ia-conversar"); await espera(c, () => document.getElementById("consola-ia")?.dataset.conv !== "", "it starts again", 8000);
  await suelta(c); await c.keyboard.press("Enter");
  await espera(c, () => document.getElementById("consola-ia")?.dataset.conv === "", "writing (Enter) ends the conversation", 5000);
  const vw = await ver(c);
  nota("5b V y escribir", vw);
  verifica(vw.avisos.some((x) => /empezado a escribir: la conversación terminó/.test(x)), "it says why", vw.avisos);

  // ---- 6) the neighbour in the bubble got no piece of anything
  const vb = await ver(b);
  nota("6 vecino", vb);
  verifica(vb.piezasRecibidas === 0, "the second page received no piece of a clip", vb);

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
  console.log(ok ? "E2E CONSOLA-IA-CONVERSACION OK" : "E2E CONSOLA-IA-CONVERSACION FALLA");
  process.exit(ok ? 0 : 1);
}

async function mas(p) { if (await p.evaluate(() => document.getElementById("consola-ia-conversar")?.hidden !== false)) await p.click("#consola-ia-mas"); }

// e2e-lenta
// e2e leg consola-ia-movil (story 6): the AI's console on a PHONE, in a real Chromium with a touch screen (isMobile + hasTouch; every press is a real touch).
// Own server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 8781 / 5281; story 6 uses 8787 / 5287) on a throwaway world with ONE registered agent whose bridge is the
// real PuenteMundo with a stub ear and a fake voice (nothing real is recorded or said). For each of three screens — 360x640, 390x780 and landscape 780x390 — it:
//   1) enters the bubble: the bar shows, the page says it is a phone (html[data-aparato^="movil"]), the bar lies wholly on the screen;
//   2) every button of the bar and of the action bar that belongs to the console is at least 48 px high and wide, and none of them is cut off by the screen;
//   3) the bar covers none of the phone's controls: the joystick, its ghost, the big action, the jump, «…», the top buttons, the chat, the minimap, the followed mission
//      (not the «drag to look» hint: it has no touch target and fades out by itself);
//   4) with the AI's answer kept, «Escuchar» shows; a TOUCH on «Hablar» starts recording (the first time through the notice), a second touch sends: the ear got ONE clip;
//   4b) story 5: a touch on «Conversación» opens the microphone; the bar shows «Terminar conversación» and no «Hablar», its line names no key; while the AI talks «Cortar» shows (≥ 48 px,
//      covering nothing) and a touch on it cuts the AI's voice; a touch on «Terminar conversación» closes the microphone;
//   5) a touch on «Cancelar» throws a recording away; a touch on «Escribir» opens the box to write; «Cerrar» hides the bar;
//   6) a screenshot of each screen idle and recording (CONSOLA_FOTOS=<dir>), to be read by a person.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~60 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~60 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearFoto, crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8781), VP = Number(process.env.E2E_VITE_PORT ?? 5281);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-movil-"));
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
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-movil", MOTOR_ADMIN: "codigo-de-administracion-largo-movil" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;


// ---- the AI's bridge: the real PuenteMundo with a stub ear; every clip it hears is written to `oido.log` (one JSON line per clip)
const oidoLog = join(tmp, "oido.log"), puenteJs = join(tmp, "puente.ts"), tts = join(tmp, "tts.mjs");
// the fake speech program: 40 ms of sine per character (a long answer lasts long enough to be cut by a touch) of the text (raw s16le, 16 kHz, mono)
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

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"] });
const errors = [], out = { pasos: [], errors }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
const FOTOS = process.env.CONSOLA_FOTOS ?? "";
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const PANTALLAS = [{ id: "360x640", w: 360, h: 640 }, { id: "390x780", w: 390, h: 780 }, { id: "780x390", w: 780, h: 390 }];
let ok = false;
try {
  // the AI: initialize, wait until it is in the world, then it says something out loud (so there is an answer to repeat)
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-movil", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200) });

  const abrir = async (nombre, pantalla) => {
    const ctx = await browser.newContext({ viewport: { width: pantalla.w, height: pantalla.h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => {
      try { localStorage.removeItem("numinia.consola-ia.aviso-voz"); } catch { /* blocked */ }
      globalThis.__gum = { n: 0, pistas: [] };
      const md = navigator.mediaDevices, o = md.getUserMedia.bind(md);
      md.getUserMedia = async (c) => { globalThis.__gum.n++; const s = await o(c); globalThis.__gum.pistas.push(...s.getTracks()); return s; };
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
    p.on("console", (m) => { if ((m.type() === "error" && !/Failed to load resource/.test(m.text())) || (m.type() === "warning" && /consola-ia/.test(m.text()))) errors.push(`${nombre} console: ${m.text()}`); });
    await p.goto(URL_MUNDO);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
    return p;
  };
  const espera = (p, f, msg, ms = 20000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false).then((v) => verifica(v, msg, {}));
  // every control of the console on screen (the bar's buttons and the chips it adds to the action bar), with its box
  const medir = (p) => p.evaluate(() => {
    const vis = (e) => !!e && !e.hidden && !e.closest("[hidden]") && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
    const caja = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    const s = document.getElementById("consola-ia");
    const mios = [...document.querySelectorAll("#consola-ia button, #acciones #consola-ia-chip-escuchar, #acciones #consola-ia-chip-grabar, #acciones #consola-ia-chip-conversar, #acciones #consola-ia-chip-cortar")].filter(vis);
    const sel = ["#joy", "#joy-fantasma", "#accion", "#impulso-toque", "#mas", "#mas-menu", "#barra-arriba", "#chat", "#minimapa", "#mision-seguida", "#acciones"];
    const otros = sel.flatMap((q) => [...document.querySelectorAll(q)].filter(vis).map((e) => ({ q, ...caja(e) }))).filter((c) => c.w > 0 && c.h > 0);
    return {
      aparato: document.documentElement.dataset.aparato ?? "", pantalla: { w: innerWidth, h: innerHeight },
      barra: s && !s.hidden ? caja(s) : null,
      botones: mios.map((b) => ({ id: b.id, texto: [...b.childNodes].filter((n) => !(n.classList && n.classList.contains("icono"))).map((n) => n.textContent).join("").trim(), ...caja(b), enBarra: !!b.closest("#consola-ia") })),
      otros, grabando: s?.dataset.grabando === "1", respuesta: Number(s?.dataset.respuesta ?? 0),
      linea: s?.querySelector(".grabacion")?.textContent ?? "", conv: s?.dataset.conv ?? "", lineaConv: vis(document.getElementById("consola-ia-conversacion")) ? document.getElementById("consola-ia-conversacion").textContent : "", aviso: vis(document.getElementById("consola-ia-aviso-voz")), vueltas: [...(s?.querySelectorAll("ol li") ?? [])].map((l) => l.textContent),
      gum: { abiertos: globalThis.__gum.n, vivas: globalThis.__gum.pistas.filter((t) => t.readyState === "live").length },
    };
  });
  const cruza = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const toque = async (p, id) => { const c = (await medir(p)).botones.find((b) => b.id === id); verifica(c, `button ${id} is there to touch`, {}); await p.touchscreen.tap(c.x + c.w / 2, c.y + c.h / 2); };
  const foto = crearFoto(FOTOS);
  const clipsAntes = () => clips().length;

  for (const pant of PANTALLAS) {
    const p = await abrir(pant.id, pant);
    for (let k = 0; k < 20 && !(await p.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await p.evaluate(() => !!globalThis.__numinia.consola?.actual())) await p.keyboard.press("KeyE"); await p.waitForTimeout(1000); } await espera(p, () => !!document.querySelector("#consola-ia:not([hidden])"), `${pant.id}: the bar shows when the AI's bubble is entered`);
    await espera(p, () => /Hermes/.test(document.querySelector("#consola-ia .nombre")?.textContent ?? ""), `${pant.id}: the bar names the AI`);
    // the AI says an answer out loud: the bar keeps it for «Escuchar»
    const dicho = await usar("hablar", { texto: `te oigo bien en ${pant.id}` });
    verifica(!dicho.error, `${pant.id}: the AI speaks`, dicho);
    await espera(p, () => Number(document.getElementById("consola-ia")?.dataset.respuesta ?? 0) > 0, `${pant.id}: the answer is kept (Escuchar appears)`);
    await sleep(600);
    await toque(p, "consola-ia-mas"); await sleep(300); // «Conversación» and «Cortar» live behind «⋯»
    const m1 = await medir(p);
    nota(`${pant.id} reposo`, { aparato: m1.aparato, barra: m1.barra, botones: m1.botones.map((b) => `${b.texto} ${b.w}x${b.h}`) });
    verifica(/^movil/.test(m1.aparato), `${pant.id}: the page took the phone layout`, m1);
    verifica(m1.barra && m1.barra.x >= 0 && m1.barra.y >= 0 && m1.barra.x + m1.barra.w <= pant.w && m1.barra.y + m1.barra.h <= pant.h, `${pant.id}: the bar lies on the screen`, m1.barra);
    const verbos = m1.botones.map((b) => b.id);
    for (const id of ["consola-ia-grabar", "consola-ia-escuchar", "consola-ia-escribir", "consola-ia-cerrar", "consola-ia-conversar"]) verifica(verbos.includes(id), `${pant.id}: the verb ${id} is on the bar`, verbos);
    verifica(!verbos.includes("consola-ia-cortar") && !verbos.includes("consola-ia-chip-cortar"), `${pant.id}: «Cortar» is not shown while there is nothing to cut (no dead button)`, verbos);
    for (const b of m1.botones) {
      verifica(b.h >= 48 && b.w >= 48, `${pant.id}: «${b.texto}» is at least 48 x 48 px`, b);
      verifica(b.x >= 0 && b.y >= 0 && b.x + b.w <= pant.w && b.y + b.h <= pant.h, `${pant.id}: «${b.texto}» is not cut off by the screen`, b);
    }
    for (const b of m1.botones.filter((x) => x.enBarra)) for (const o of m1.otros.filter((x) => x.q !== "#acciones" && x.q !== "#consola-ia")) verifica(!cruza(b, o), `${pant.id}: «${b.texto}» covers ${o.q}`, { b, o });
    for (const o of m1.otros.filter((x) => x.q !== "#acciones")) verifica(!cruza(m1.barra, o), `${pant.id}: the bar covers ${o.q}`, { barra: m1.barra, o });
    await foto(p, `${pant.id}-1-reposo`);

    // a TOUCH on «Hablar»: the first time, the notice; a touch on «Entendido, grabar» records; a second touch on the same button sends
    const antes = clipsAntes();
    await toque(p, "consola-ia-grabar");
    await espera(p, () => !document.getElementById("consola-ia-aviso-voz").hidden, `${pant.id}: the first touch on «Hablar» asks for the yes`);
    verifica((await medir(p)).gum.abiertos === 0, `${pant.id}: no microphone before the yes`);
    const mAviso = await medir(p);
    for (const id of ["consola-ia-aviso-aceptar", "consola-ia-aviso-no"]) { const b = await p.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x, y: r.y }; }, id); verifica(b.h >= 48 && b.w >= 48 && b.x + b.w <= pant.w && b.y + b.h <= pant.h, `${pant.id}: the notice's button ${id} is touchable`, b); }
    await foto(p, `${pant.id}-2-aviso`);
    await p.touchscreen.tap(...(await p.evaluate(() => { const r = document.getElementById("consola-ia-aviso-aceptar").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })));
    await espera(p, () => document.getElementById("consola-ia").dataset.grabando === "1", `${pant.id}: the yes starts the recording`);
    await sleep(1800);
    const mG = await medir(p);
    nota(`${pant.id} grabando`, { linea: mG.linea, botones: mG.botones.map((b) => `${b.texto} ${b.w}x${b.h}`), gum: mG.gum });
    verifica(mG.gum.abiertos === 1 && mG.gum.vivas === 1, `${pant.id}: the microphone is open once while recording`, mG.gum);
    verifica(/Grabando/.test(mG.linea), `${pant.id}: the bar says it records`, mG);
    verifica(!/Esc|\bR:/.test(mG.linea), `${pant.id}: a phone names no key (there is no keyboard)`, mG);
    const idsG = mG.botones.map((b) => b.texto);
    verifica(idsG.some((t) => t.startsWith("Enviar")) && idsG.some((t) => t.startsWith("Cancelar")), `${pant.id}: while recording, «Enviar» and «Cancelar» are there`, idsG);
    for (const b of mG.botones) verifica(b.h >= 48 && b.w >= 48 && b.x >= 0 && b.y >= 0 && b.x + b.w <= pant.w && b.y + b.h <= pant.h, `${pant.id}: «${b.texto}» (recording) is touchable and on screen`, b);
    for (const o of mG.otros.filter((x) => x.q !== "#acciones")) verifica(!cruza(mG.barra, o), `${pant.id}: the recording bar covers ${o.q}`, { barra: mG.barra, o });
    await foto(p, `${pant.id}-3-grabando`);
    await toque(p, "consola-ia-grabar-cancelar");
    await espera(p, () => document.getElementById("consola-ia").dataset.grabando === "0", `${pant.id}: «Cancelar» stops the recording`);
    await sleep(300);
    verifica(clipsAntes() === antes, `${pant.id}: a cancelled recording reached nobody`, { antes, ahora: clipsAntes() });
    verifica((await medir(p)).gum.vivas === 0, `${pant.id}: the microphone is closed after cancelling`);
    await toque(p, "consola-ia-grabar");
    await espera(p, () => document.getElementById("consola-ia").dataset.grabando === "1", `${pant.id}: a touch on «Hablar» records (the yes is remembered)`);
    await sleep(1500);
    await toque(p, "consola-ia-grabar");
    let n = 0; while (clipsAntes() === antes && n++ < 40) await sleep(250);
    verifica(clipsAntes() === antes + 1, `${pant.id}: the second touch sent ONE clip to the AI's ear`, { antes, ahora: clipsAntes() });
    await espera(p, () => document.getElementById("consola-ia").dataset.grabando === "0", `${pant.id}: sending stops the recording`);
    await espera(p, () => /hola desde la prueba/.test(document.querySelector("#consola-ia")?.textContent ?? ""), `${pant.id}: what the ear understood comes back`);
    verifica((await medir(p)).gum.vivas === 0, `${pant.id}: the microphone is closed after sending`);
    await foto(p, `${pant.id}-4-enviado`);

    // story 5 on the phone: a TOUCH on «Conversación» opens the microphone (the yes is remembered); the bar shows «Terminar conversación» and no «Hablar»; the line names no key;
    // while the AI talks «Cortar» appears (≥ 48 px, on screen, covering nothing); a touch on it cuts its voice; a touch on «Terminar conversación» closes the microphone
    await toque(p, "consola-ia-conversar");
    await espera(p, () => (document.getElementById("consola-ia")?.dataset.conv ?? "") !== "", `${pant.id}: a touch on «Conversación» starts the conversation`);
    await sleep(700);
    const mC = await medir(p);
    nota(`${pant.id} conversación`, { conv: mC.conv, linea: mC.lineaConv, botones: mC.botones.map((b) => `${b.texto} ${b.w}x${b.h}`), gum: mC.gum });
    verifica(mC.gum.vivas === 1, `${pant.id}: the microphone is open (once) for the conversation`, mC.gum);
    verifica(/Conversación/.test(mC.lineaConv) && !/Esc|\bR:|tecla/.test(mC.lineaConv), `${pant.id}: the conversation line says what goes on and names no key`, mC.lineaConv);
    verifica(mC.botones.some((b) => b.id === "consola-ia-conversar" && /^Terminar conversación/.test(b.texto)), `${pant.id}: the button turns into «Terminar conversación»`, mC.botones.map((b) => b.texto));
    verifica(!mC.botones.some((b) => b.id === "consola-ia-grabar"), `${pant.id}: «Hablar» is not drawn while the conversation is on (it would be refused)`, mC.botones.map((b) => b.texto));
    verifica(!mC.botones.some((b) => b.id === "consola-ia-cortar"), `${pant.id}: nothing to cut yet: no «Cortar»`, mC.botones.map((b) => b.texto));
    for (const b of mC.botones) verifica(b.h >= 48 && b.w >= 48 && b.x >= 0 && b.y >= 0 && b.x + b.w <= pant.w && b.y + b.h <= pant.h, `${pant.id}: «${b.texto}» (conversation) is touchable and on screen`, b);
    for (const o of mC.otros.filter((x) => x.q !== "#acciones")) verifica(!cruza(mC.barra, o), `${pant.id}: the conversation bar covers ${o.q}`, { barra: mC.barra, o });
    await foto(p, `${pant.id}-4b-conversacion`);
    const larga = usar("hablar", { texto: "Esta es una respuesta larga de prueba para el modo conversación del móvil. ".repeat(2) });
    await espera(p, () => !!document.getElementById("consola-ia-cortar") && !document.getElementById("consola-ia-cortar").hidden, `${pant.id}: while the AI talks «Cortar» appears`);
    const mX = await medir(p);
    nota(`${pant.id} cortable`, { botones: mX.botones.map((b) => `${b.texto} ${b.w}x${b.h}`) });
    for (const b of mX.botones) verifica(b.h >= 48 && b.w >= 48 && b.x >= 0 && b.y >= 0 && b.x + b.w <= pant.w && b.y + b.h <= pant.h, `${pant.id}: «${b.texto}» (cuttable) is touchable and on screen`, b);
    for (const b of mX.botones.filter((x) => x.enBarra)) for (const o of mX.otros.filter((x) => x.q !== "#acciones")) verifica(!cruza(b, o), `${pant.id}: «${b.texto}» covers ${o.q}`, { b, o });
    for (const o of mX.otros.filter((x) => x.q !== "#acciones")) verifica(!cruza(mX.barra, o), `${pant.id}: the bar with «Cortar» covers ${o.q}`, { barra: mX.barra, o });
    await foto(p, `${pant.id}-4c-cortar`);
    await sleep(600);
    await toque(p, "consola-ia-cortar");
    const rCorte = await larga;
    verifica(/te cortó a los|te cortó antes/.test(rCorte.texto), `${pant.id}: a touch on «Cortar» stopped the AI's voice`, rCorte.texto);
    await espera(p, () => !document.getElementById("consola-ia-cortar") || document.getElementById("consola-ia-cortar").hidden, `${pant.id}: «Cortar» goes away once nothing is left to cut`);
    await toque(p, "consola-ia-conversar");
    await espera(p, () => (document.getElementById("consola-ia")?.dataset.conv ?? "") === "", `${pant.id}: a touch on «Terminar conversación» ends it`);
    await sleep(300);
    verifica((await medir(p)).gum.vivas === 0, `${pant.id}: the microphone is closed after ending the conversation`);
    await usar("llamadas"); // read the cut news: the next screen starts clean

    // «Escribir» by touch opens the box; «Cerrar» hides the bar
    await toque(p, "consola-ia-escribir");
    await espera(p, () => !document.getElementById("consola-ia-campo")?.hidden || !document.getElementById("consola-ia-aviso-voz")?.hidden, `${pant.id}: a touch on «Escribir» unfolds the field (or its first-time notice) in the box`);
    if (await p.evaluate(() => !document.getElementById("consola-ia-aviso-voz")?.hidden)) { await toque(p, "consola-ia-aviso-aceptar"); await espera(p, () => !document.getElementById("consola-ia-campo")?.hidden, `${pant.id}: the field unfolds once the notice is accepted`); }
    const caja = await p.evaluate(() => { const r = document.getElementById("consola-ia").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    verifica(caja.x >= 0 && caja.x + caja.w <= pant.w + 1 && caja.y + caja.h <= pant.h, `${pant.id}: the box with its field fits the screen`, caja);
    await foto(p, `${pant.id}-5-escribir`);
    await p.evaluate(() => document.getElementById("consola-ia-texto").focus()); await p.keyboard.press("Escape");
    await espera(p, () => document.getElementById("consola-ia-campo").hidden, `${pant.id}: Esc folds the field`);
    await toque(p, "consola-ia-cerrar");
    verifica((await medir(p)).barra === null, `${pant.id}: «Cerrar» hides the bar`);
    await p.context().close();
    nota(`${pant.id} hecho`);
  }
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
  console.log(ok ? "E2E CONSOLA-IA-MOVIL OK" : "E2E CONSOLA-IA-MOVIL FALLA");
  process.exit(ok ? 0 : 1);
}

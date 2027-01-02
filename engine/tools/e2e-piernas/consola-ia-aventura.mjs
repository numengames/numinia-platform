// e2e-lenta
// e2e leg consola-ia-aventura (story 7): the QA adventure of the AI console, walked by a REAL browser as a tester would, through the real judge. Starts its OWN
// server in QA mode (MOTOR_QA=1; ports E2E_SERVER_PORT / E2E_VITE_PORT, default 8785 / 5285) on a throwaway world folder whose spawn area is 1 m wide, with ONE registered
// agent: the REAL launcher `tools/mcp-mundo.ts --modelo … --voz-cmd "<fake speech program>"` over MCP/stdio (10 ms of sine per character: no real voice, no microphone).
// The world's OWN files hold the judge «qa-juez-consola» and its adventure: the leg writes them with the offline generator
// (packages/cli/src/qa-catalog.ts, data: packages/server/src/qa-pruebas.json); QA mode itself adds no content.
// The world's ficha says `idioma: "es"` (the judge speaks the world's language; the QA world is Spanish).
//   0) the judge offers the adventure and the tester accepts it: enter, write, listen, keys, record, conversation, leave, visit the corner.
//   1) enter the bubble → the console shows with the AI's name and model, not a modal → the judge asks «consola-entrar»: Pass.
//   2) Enter, write «hola» → «Tú: hola» and the AI's answer in the strip → «consola-escribir»: Pass.
//   3) the AI speaks 800 ms; L says it again (the same 40 frames), L in the middle stops it → «consola-escuchar»: Partly.
//   4) Settings › Controls: «Listen again» gets Z; the console's button and chip wear Z; L does nothing, Z listens → «consola-teclas»: Pass.
//   5) the recording step is on the judge now (stories 3 and 4 are in): this leg SKIPS it («Saltar»: no record is made here, the real recording with a real ear is the leg consola-ia-oido-real).
//   6) the conversation step is on the judge too (story 5 woke it): this leg checks its words name the real buttons and keys and SKIPS it («Saltar»; the real conversation with a real ear is the leg consola-ia-conversacion-real).
//   7) walking out of the bubble removes the console, the button and the chip → «consola-salir»: Pass.
//   8) verify the corner question and skip it: this world has no live model. No extra verdict is recorded.
//   The QA session log (sesiones-<day>.jsonl) holds exactly those five `prueba` lines with the verdicts given, none for recording, conversation or the corner.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~60 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, globSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearNota, sleep } from "./_arnes.mjs";
import { ACCIONES, nombreTecla } from "../../apps/plaza/teclas.ts";
import catalogoQA from "../../packages/server/src/qa-pruebas.json" with { type: "json" };

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8785), VP = Number(process.env.E2E_VITE_PORT ?? 5285);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-consola-aventura-"));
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
writeFileSync(join(aventura, "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Prueba de la consola", idioma: "es" })); // the world speaks Spanish, as the QA world does
// the junta has fourteen judges around the spawn: this world pins the console's judge between the spawn and the spot 7 m beyond the AI (both within 4 m of it), where the leg walks (qa-puestos.json, docs/extender/modo-qa.md)
writeFileSync(join(aventura, "qa-puestos.json"), JSON.stringify({ "qa-juez-consola": { x: 3.5, z: 3.9, giro: 180 } }));
writeFileSync(join(aventura, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: publica, rol: "administracion" }));

const procs = [];
const arrancar = (cmd, args, env, nombre, stdin = "ignore") => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: [stdin, "pipe", "pipe"] }); let t = ""; p.stderr.on("data", (d) => { t += d; }); if (nombre !== "puente") p.stdout.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
// the judges are ordinary files of this world (the server brings none), written before it reads them
const catalogo = spawnSync(process.execPath, ["packages/cli/src/qa-catalog.ts", aventura, "--center", "3,0"], { cwd: REPO, encoding: "utf8" });
if (catalogo.status !== 0) { console.error(catalogo.stderr || catalogo.stdout); process.exit(2); }
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_QA: "1", MOTOR_SECRET: "una-clave-de-prueba-larga-aventura", MOTOR_ADMIN: "codigo-de-administracion-largo-aventura" }, "servidor");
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
const JUEZ = "qa-juez-consola", MISION = "qa-pruebas-consola";
const lineasDelDiario = () => { // the `prueba` lines of the QA session log (written by the server only in QA mode)
  const r = [];
  for (const f of globSync(`${join(mundo, "sesiones")}/sesiones-*.jsonl`)) for (const l of readFileSync(f, "utf8").split("\n")) { try { const o = JSON.parse(l); if (o.k === "prueba") r.push({ clave: o.clave, veredicto: o.veredicto }); } catch { /* not a line */ } }
  return r;
};
try {
  const estado = await (await fetch(`http://127.0.0.1:${SP}/status`)).json();
  verifica(estado.qa === true, "the server runs in QA mode", estado);

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(`A: ${e}`));
  a.on("console", (m) => { if ((m.type() === "error" && !/Failed to load resource/.test(m.text())) || (m.type() === "warning" && /consola-ia/.test(m.text()))) errors.push(`A console: ${m.text()}`); });
  await a.goto(URL_MUNDO);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
  await a.evaluate(() => { globalThis.__avisos = []; const box = document.getElementById("avisos"); if (box) new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) globalThis.__avisos.push(n.textContent); }).observe(box, { childList: true }); });
  const espera = async (f, msg, ms = 20000, arg = null) => { const v = await a.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false); verifica(v, msg, v ? {} : { dialogo: await a.evaluate(() => globalThis.__numinia.misiones.dialogo()).catch(() => null) }); };
  const consola = () => a.evaluate(() => {
    const s = document.getElementById("consola-ia"), vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none";
    const eb = document.getElementById("consola-ia-escuchar"), chip = document.getElementById("consola-ia-chip-escuchar");
    return { hay: !!s && !s.hidden, nombre: s?.querySelector(".nombre")?.textContent ?? "", modelo: s?.querySelector(".modelo")?.textContent ?? "", turnos: [...(s?.querySelectorAll("ol li") ?? [])].map((l) => l.textContent), luz: s?.dataset.luz ?? null, sonando: s?.dataset.sonando === "1", respuesta: Number(s?.dataset.respuesta ?? 0),
      boton: !!document.getElementById("consola-ia") && !document.getElementById("consola-ia").hidden && vis(eb), botonTecla: eb?.querySelector("kbd")?.textContent ?? null, chip: vis(chip), chipTecla: chip?.querySelector("kbd")?.textContent ?? null, dialogoAbierto: !!document.querySelector("dialog[open]"), repetidas: globalThis.__numinia.voz.estado.repetidas };
  });
  const soltarFoco = () => a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  // the judge: talk, answer with the n-th option (1 = «Pasa», 2 = «A medias», 3 = «No pasa», 4 = «Saltar»), say goodbye
  const dialogo = () => a.evaluate(() => globalThis.__numinia.misiones.dialogo());
  let ultimo = null;
  const hablarAlJuez = async () => { for (let i = 0; i < 20; i++) { const r = ultimo = await a.evaluate((j) => globalThis.__numinia.misiones.hablar(j), JUEZ); if (r?.ok !== false) { const d = await a.waitForFunction((j) => globalThis.__numinia.misiones.dialogo()?.pnj === j, JUEZ, { timeout: 4000 }).then(() => true, () => false); if (d) return dialogo(); } await sleep(500); } throw new Error(`the judge does not answer ${JSON.stringify({ ultimo, yo: await a.evaluate(() => globalThis.__numinia.session.selfPosition(1)), ia: await a.evaluate(() => globalThis.__numinia.session.remotePositions()[0]) })}`); };
  const responder = async (paso, opcion) => { // the judge asks the test of this step; we answer
    const d = await hablarAlJuez();
    verifica(d.opciones.length === 4 && /\?/.test(d.texto), `the judge asks «${paso}»`, d);
    const r = await a.evaluate((n) => globalThis.__numinia.misiones.elegir(n), opcion);
    verifica(r?.ok !== false, "the answer is taken", r);
    await a.waitForFunction(() => !globalThis.__numinia.misiones.dialogo(), null, { timeout: 8000 }).catch(() => a.evaluate(() => globalThis.__numinia.misiones.adios()));
    return d;
  };
  const PASOS = ["consola-entrar", "consola-escribir", "consola-escuchar", "consola-teclas", "consola-grabar", "consola-conversacion", "consola-salir", "consola-rincon"];
  const pruebas = catalogoQA.pruebas.filter(p => p.juez === JUEZ);
  verifica(pruebas.map(p => p.clave).join() === PASOS.join(), "the judge offers all console steps in order", pruebas.map(p => p.clave));
  const pasoActual = () => a.evaluate((m) => { const x = globalThis.__numinia.misiones.libro().find((q) => q.id === m); return x ? { estado: x.estado, n: x.paso, lista: x.lista.map((l) => l.texto) } : null; }, MISION).then((x) => (x ? { ...x, paso: PASOS[x.n] ?? null } : x));

  // ---- 0) the judge offers the adventure; nothing of the console exists yet; we accept it
  const oferta = await hablarAlJuez();
  nota("0 el juez de la consola ofrece la aventura", oferta);
  verifica(/Empezar las pruebas de la consola/.test(oferta.opciones[0]), "the offer says what it starts", oferta);
  await a.evaluate(() => globalThis.__numinia.misiones.elegir(1)); // «Empezar las pruebas de la consola»
  await a.waitForFunction(() => /Lista empezada/.test(globalThis.__numinia.misiones.dialogo()?.texto ?? ""), null, { timeout: 8000 });
  await a.evaluate(() => globalThis.__numinia.misiones.elegir(1)); // «Entendido»
  await a.waitForFunction(() => !globalThis.__numinia.misiones.dialogo(), null, { timeout: 8000 });
  let m0 = await pasoActual();
  nota("0b aceptada", m0);
  verifica(m0?.estado === "activa" && m0.paso === "consola-entrar", "the adventure starts at its first step", m0);
  verifica(m0.lista.length === PASOS.length && pruebas.every((p, i) => m0.lista[i] === p.es), "the book shows each console step in order", m0.lista);
  verifica(m0.lista.some((t) => /Consola, grabar/.test(t)), "the recording test is a step now", m0.lista);
  verifica(m0.lista.some((t) => /Consola, conversación/.test(t)), "the conversation test is a step now (story 5 is in)", m0.lista);

  // ---- step 1, «enter the bubble» (the AI joined beside the page when the world started)
  await sleep(500);
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "consola-aventura", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  for (let k = 0; k < 20 && !(await a.evaluate(() => !!document.querySelector("#consola-ia:not([hidden])"))); k++) { await a.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); if (await a.evaluate(() => !!globalThis.__numinia.consola?.actual())) await a.keyboard.press("KeyE"); await a.waitForTimeout(1000); } nota("prompt de E", await a.evaluate(() => ({ accion: document.getElementById("interactuar")?.textContent ?? null, oculto: document.getElementById("interactuar")?.hidden, actual: globalThis.__numinia.consola?.actual() ?? null, dialogo: globalThis.__numinia.misiones.dialogo() ? 1 : 0, avisos: globalThis.__avisos ?? [] }))); await espera(() => !!document.querySelector("#consola-ia:not([hidden])") && /claude-sonnet-5/.test(document.querySelector("#consola-ia .modelo")?.textContent ?? ""), "the console shows with the model");
  const c1 = await consola();
  nota("1 entrar en la burbuja", c1);
  verifica(/Hermes/.test(c1.nombre) && c1.modelo === "Modelo: claude-sonnet-5" && !c1.dialogoAbierto, "name, model, not a modal (what the test asks the tester to see)", c1);
  await responder("consola-entrar", 1);
  let m1 = await pasoActual();
  verifica(m1.paso === "consola-escribir", "the next step is writing", m1);

  // ---- step 2: write «hola» with Enter, see «Tú: hola» and the answer
  await a.evaluate(() => globalThis.__numinia.libro?.cerrar?.()); // the book (opened by the judge's answer) sits above the box
  await soltarFoco();
  await a.keyboard.press("Enter");
  await espera(() => !document.getElementById("consola-ia-campo")?.hidden || !document.getElementById("consola-ia-aviso-voz")?.hidden, "Enter unfolds the field (or its first-time notice) inside the box");
  if (await a.evaluate(() => !document.getElementById("consola-ia-aviso-voz")?.hidden)) await a.click("#consola-ia-aviso-aceptar", { timeout: 6000 }).catch(async (e) => { nota("click del aviso falla", await a.evaluate(() => { const b = document.getElementById("consola-ia-aviso-aceptar"), r = b.getBoundingClientRect(), q = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { rect: [r.x, r.y, r.width, r.height], encima: q ? (q.id || q.className || q.tagName) : null, encimaPadre: q?.parentElement?.id ?? null }; })); if (process.env.CONSOLA_FOTO) await a.screenshot({ path: process.env.CONSOLA_FOTO }); throw e; });
  await a.waitForSelector("#consola-ia-texto", { state: "visible", timeout: 8000 });
  const campo = a.locator("#consola-ia-texto");
  await campo.fill("hola");
  await campo.press("Enter");
  await espera(() => /Tú: hola/.test(document.querySelector("#consola-ia ol")?.textContent ?? ""), "the strip shows «Tú: hola»");
  let ll = await usar("llamadas");
  for (let i = 0; i < 10 && !/hola/.test(ll.texto); i++) { await sleep(500); ll = await usar("llamadas"); }
  verifica(/hola/.test(ll.texto), "the AI received it", ll);
  verifica(!(await usar("decir", { texto: "hola, te oigo" })).error, "the AI answers");
  await espera(() => /hola, te oigo/.test(document.querySelector("#consola-ia ol")?.textContent ?? ""), "the strip shows its answer");
  nota("2 escribir", await consola());
  await responder("consola-escribir", 1);
  verifica((await pasoActual()).paso === "consola-escuchar", "the next step is listening");

  // ---- step 3: it speaks out loud (800 ms = 40 frames), L hears it again, L in the middle stops it
  await soltarFoco();
  const habla = usar("hablar", { texto: dice(40) });
  await espera(() => document.getElementById("consola-ia")?.dataset.luz === "hablando", "the light says «Hablando» while the AI speaks", 8000);
  verifica(!(await habla).error, "hablar works");
  await espera(() => { const s = document.getElementById("consola-ia"); return s?.dataset.luz !== "hablando" && Number(s?.dataset.respuesta) === 40; }, "the console keeps the 40 frames", 8000);
  const c3 = await consola();
  const escuchar = ACCIONES.find(x => x.id === "ia-escuchar");
  const anterior = escuchar.defecto[0];
  verifica(c3.boton && c3.botonTecla === nombreTecla(anterior), "the listen button shows the default key", c3);
  await a.keyboard.press(anterior);
  await espera(() => document.getElementById("consola-ia")?.dataset.sonando === "1", "L repeats it", 4000);
  await espera(() => document.getElementById("consola-ia")?.dataset.sonando === "0", "it ends by itself", 5000);
  const c3b = await consola();
  verifica(c3b.repetidas === 40, "the same 40 frames were said again", c3b);
  await a.keyboard.press(anterior);
  await sleep(150);
  verifica((await consola()).sonando, "the shortcut starts playback again");
  await a.keyboard.press(anterior);
  await espera(() => document.getElementById("consola-ia")?.dataset.sonando === "0", "L in the middle stops it", 1500);
  nota("3 escuchar y parar", await consola());
  await responder("consola-escuchar", 2); // «A medias»: the verdict is whatever the tester says
  verifica((await pasoActual()).paso === "consola-teclas", "the next step is the keys");

  // ---- step 4: Settings › Controls: give «Listen again» another key (Z); the button and the chip wear it; L does nothing, Z listens
  await a.keyboard.press(ACCIONES.find(x => x.id === "menu").defecto[0]);
  const ajustes = a.locator("#ajustes[open]");
  await ajustes.waitFor({ timeout: 15000 });
  const tab = ajustes.locator('[role="tab"][data-cat="controles"]');
  if (await tab.isVisible()) await tab.click();
  else {
    const cab = ajustes.locator("#ajustes-cab-controles");
    if (await cab.getAttribute("aria-expanded") !== "true") await cab.click();
  }
  const fila = ajustes.locator('[data-accion="ia-escuchar"]');
  const asignar = fila.getByRole("button", { name: /Press to choose a key$|Pulsa para elegir una tecla$/ });
  await asignar.waitFor({ timeout: 15000 });
  const nombreFila = await fila.innerText();
  const nombre = await a.evaluate(() => document.documentElement.lang) === "es" ? escuchar.es : escuchar.nombre;
  verifica(nombreFila.includes(nombre), "the row names the Listen again action in the interface language", { nombreFila });
  await asignar.click();
  await a.keyboard.press("KeyZ");
  await asignar.filter({ hasText: /^Z$/ }).waitFor({ timeout: 15000 });
  await a.keyboard.press("Escape");
  await ajustes.waitFor({ state: "hidden", timeout: 5000 });
  await sleep(300);
  await soltarFoco();
  const c4 = await consola();
  nota("4 tecla reasignada", c4);
  verifica(c4.boton && c4.botonTecla === "Z", "the console's button wears the new key", c4);
  const antesDeL = c4.repetidas;
  await a.keyboard.press(anterior);
  await sleep(400);
  verifica((await consola()).repetidas === antesDeL && !(await consola()).sonando, "the old key does nothing", await consola());
  await a.keyboard.press("KeyZ");
  await espera((n) => globalThis.__numinia.voz.estado.repetidas === n + 40, "the new key listens again (the 40 frames kept)", 4000, antesDeL);
  await espera(() => document.getElementById("consola-ia")?.dataset.sonando === "0", "it ends", 4000);
  await responder("consola-teclas", 1);
  const m4 = await pasoActual();
  nota("4b siguiente paso", m4);
  verifica(m4.paso === "consola-grabar", "after the keys comes recording", m4);
  const textoGrabar = m4.lista.find((t) => /Consola, grabar/.test(t)) ?? "";
  verifica(/«Hablar» \(R\)/.test(textoGrabar) && /«Enviar» \(R\)/.test(textoGrabar) && /Esc/.test(textoGrabar), "the recording step names the real buttons and key", textoGrabar);
  await responder("consola-grabar", 4); // «Saltar la prueba»: the recording itself is walked by the leg consola-ia-oido-real
  const m5 = await pasoActual();
  nota("5 grabar saltado", m5);
  verifica(m5.paso === "consola-conversacion", "after the skipped recording comes the conversation", m5);
  const textoConv = m5.lista.find((t) => /Consola, conversación/.test(t)) ?? "";
  verifica(/«Conversación»/.test(textoConv) && /«Cortar»/.test(textoConv) && /Esc/.test(textoConv) && /Ajustes › Controles/.test(textoConv) && /sin tecla|no tiene tecla/.test(textoConv), "the conversation step names the real buttons, Esc and where to bind a key", textoConv);
  await responder("consola-conversacion", 4); // «Saltar la prueba»: the real conversation is walked by the leg consola-ia-conversacion-real
  const m6 = await pasoActual();
  nota("6 conversación saltada", m6);
  verifica(m6.paso === "consola-salir", "after the skipped conversation comes leaving", m6);

  // ---- step 7: walk out of the bubble (7 m from the AI: out of its 4 m, still within 8 m of the judge); the console goes away with its chip
  const ia0 = await a.evaluate(() => globalThis.__numinia.session.remotePositions()[0]);
  const fuera = { x: ia0.x, z: ia0.z + 7 };
  const viaje = await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), fuera);
  verifica(viaje?.ok !== false, "the page may teleport to a point", viaje);
  await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 3; }, fuera, { timeout: 40000 });
  await espera(() => !document.querySelector("#consola-ia:not([hidden])"), "leaving the bubble removes the console", 8000);
  const c7 = await consola();
  nota("7 fuera de la burbuja", c7);
  verifica(!c7.hay && !c7.boton && !c7.sonando, "no console, no button", c7);
  await responder("consola-salir", 1);
  const m7 = await pasoActual();
  verifica(m7.estado === "activa" && m7.paso === "consola-rincon", "leaving leads to the corner", m7);
  const esquina = await responder("consola-rincon", 4);
  verifica(esquina.texto.includes(pruebas.at(-1).esAsk), "the judge asks the corner question", esquina);
  const m8 = await pasoActual();
  nota("8 rincón saltado, aventura terminada", m8);
  verifica(m8.estado === "hecha", "the adventure is done after the last step", m8);
  const d7 = await hablarAlJuez();
  verifica(/Todas las pruebas de la consola están marcadas/.test(d7.texto), "the judge thanks us", d7);
  await a.evaluate(() => globalThis.__numinia.misiones.adios());

  // ---- the QA session log has one line per verdict, with the verdict the tester gave, and none for the tests that wait for their story
  let lineas = [];
  for (let i = 0; i < 40; i++) { lineas = lineasDelDiario(); if (lineas.length >= 5) break; await sleep(500); }
  nota("log de la sesión", { lineas });
  const esperado = [["consola-entrar", "pasa"], ["consola-escribir", "pasa"], ["consola-escuchar", "en_parte"], ["consola-teclas", "pasa"], ["consola-salir", "pasa"]];
  verifica(JSON.stringify(lineas.map((l) => [l.clave, l.veredicto])) === JSON.stringify(esperado), "the session log keeps the five verdicts, in order", lineas);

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
  console.log(ok ? "E2E CONSOLA-IA-AVENTURA OK" : "E2E CONSOLA-IA-AVENTURA FALLA");
  process.exit(ok ? 0 : 1);
}

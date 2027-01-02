// e2e-lenta
// e2e leg VOZ1: an AI inhabitant's sentence reaches a person as a CAPTION (chat line + bubble) AND as a speech-synthesis call, in real browsers.
// Starts its OWN server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 9690 / 9691) on a throwaway world folder whose spawn area is 1 m wide,
// with ONE registered agent: the REAL launcher process `tools/mcp-mundo.ts` over MCP/stdio, with NO speech engine (so the AI only writes: `decir`; this is
// the case of the headset session where nobody could hear it). The speech engine of the page is a FAKE that records every call (nothing is heard).
// Three pages of one browser, none with a microphone: A on the flat page, V in the headset (IWER, a Meta Quest 3 emulator — not a real Quest), N on a
// device WITHOUT speech synthesis.
//   1) switch OFF (no voz-ia.json): the AI says a line, A, V and N read it, and not one speech call is made (zero cost off).
//   2) A directs the world (/dueño) and switches «AI voice» on: the server's state entry reaches every page.
//   3) the AI says a line: A and V read it AND the fake speech gets it ONCE (text without markup, volume ≈ the notices volume at that distance), the bubble
//      is the raw line; N reads it, makes no call, says so once («no voice… captions») and `vozIA.estado().capaz` is false.
//   4) the notices volume (sonido.avisos) at 50 halves the call's volume; at 0, no call (the caption stays).
//   5) a PERSON's near line (N speaks) is never spoken by A or V.
//   6) A teleports 45 m away: the AI's next line is neither read nor spoken by A (V, beside it, gets both).
//   7) no page error.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9690), VP = Number(process.env.E2E_VITE_PORT ?? 9691);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");
const ADMIN = "codigo-de-administracion-largo-voz1";

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-voz-ia-"));
const mundo = join(tmp, "mundo"), entorno = join(mundo, "entorno"), claves = join(tmp, "claves"), aventura = join(tmp, "aventura");
for (const d of [entorno, join(mundo, "datos"), join(aventura, "agentes")]) mkdirSync(d, { recursive: true });
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 3, z: 0, radio: 1 } }));
writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({ disparadores: [] }));
const nuevo = spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "ayudante", "--carpeta", claves, "--nombre", "Ayudante"], { cwd: REPO, encoding: "utf8" });
if (nuevo.status !== 0) { console.error(nuevo.stderr || nuevo.stdout); process.exit(2); }
const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)?.[1];
writeFileSync(join(aventura, "agentes", "ayudante.json"), JSON.stringify({ formato: "agente@1", id: "ayudante", nombre: "Ayudante", responsable: "Prueba", clave: publica, rol: "administracion" }));

const procs = [];
const arrancar = (cmd, args, env, nombre, stdin = "ignore") => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: [stdin, "pipe", "pipe"] }); let t = ""; p.stderr.on("data", (d) => { t += d; }); if (nombre !== "puente") p.stdout.on("data", (d) => { t += d; }); procs.push({ nombre, p, log: () => t }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-voz1", MOTOR_ADMIN: ADMIN }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

// the AI: the real launcher over MCP/stdio, with no speech engine
const hijo = arrancar("node", ["tools/mcp-mundo.ts"], { MUNDO_URL: `ws://127.0.0.1:${SP}/ws`, AGENTE_ID: "ayudante", AGENTE_CLAVE: join(claves, "ayudante.clave") }, "puente", "pipe");
const pendientes = new Map(); let resto = "", idMcp = 0;
hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) { pendientes.get(m.id)?.(m); pendientes.delete(m.id); } } });
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };

// the fake mouth: records every call, starts and ends the utterance by itself
const BOCA = `;(() => {
  const dichas = []; globalThis.__dichas = dichas;
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.volume = 1; this.rate = 1; this.lang = ""; this.onstart = null; this.onend = null; this.onerror = null; } };
  Object.defineProperty(globalThis, "speechSynthesis", { configurable: true, value: { speak(u) { dichas.push({ texto: u.text, volume: u.volume, lang: u.lang }); setTimeout(() => { u.onstart?.(); setTimeout(() => u.onend?.(), 250); }, 20); }, cancel() {}, getVoices() { return [{ name: "fake" }]; }, addEventListener() {} } });
})();`;
const SIN_BOCA = `;(() => { globalThis.__dichas = []; delete globalThis.SpeechSynthesisUtterance; Object.defineProperty(globalThis, "speechSynthesis", { configurable: true, value: undefined }); })();`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], errors }, t0 = Date.now();
const nota = crearNota(out, t0);
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const abrir = async (nombre, guion, vr = false) => {
    const ctx = await browser.newContext({ viewport: { width: vr ? 640 : 480, height: vr ? 420 : 300 } });
    await ctx.addInitScript(guion + (vr ? `;${IWER};
      Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
      const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;` : ""));
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
    p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${nombre} console: ${m.text()}`); });
    await p.goto(URL_MUNDO);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who && !!globalThis.__numinia.vozIA, null, { timeout: 60000 });
    return p;
  };
  const a = await abrir("A", BOCA), n = await abrir("N", SIN_BOCA), v = await abrir("V", BOCA, true);
  // V enters the headset (its page asks the emulator for an immersive session)
  await v.waitForFunction(() => document.getElementById("vr")?.getAttribute("aria-disabled") !== "true", null, { timeout: 20000 }).catch(() => {});
  await v.evaluate(() => document.getElementById("vr").click());
  verifica(await v.waitForFunction(() => globalThis.__numinia.view.vr.active, null, { timeout: 30000 }).then(() => true, () => false), "V enters the headset");

  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "voz-ia", version: "0" } });
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });
  await a.waitForFunction(() => globalThis.__numinia.session.remotePositions().length >= 2, null, { timeout: 20000 });

  const ver = (p) => p.evaluate(() => ({ lineas: globalThis.__numinia.chat.lineas.map((l) => l.texto), dichas: globalThis.__dichas.map((d) => ({ ...d })), est: globalThis.__numinia.vozIA.estado(), avisos: (globalThis.__numinia.cajaChat?.avisos ?? null) }));
  const yoIA = (p) => p.evaluate(() => globalThis.__numinia.session.remotePositions().map((r) => r.id));
  const quien = async (p) => (await p.evaluate(() => globalThis.__numinia.session.entity));
  const idA = await quien(a), idN = await quien(n), idV = await quien(v);
  const idIA = (await yoIA(a)).find((i) => i !== idN && i !== idV);
  verifica(idIA !== undefined, "A sees the AI as the remote that is neither N nor V", { idA, idN, idV });
  verifica(await a.evaluate((i) => globalThis.__numinia.ia.es(i), idIA), "the server lists that remote as an AI");

  // ---- 1) switch off: lines arrive, no speech
  const L1 = "Hola, estoy aquí con todos.";
  const d1 = await usar("decir", { texto: L1 });
  verifica(!d1.error, "decir works", d1);
  await sleep(1500);
  const o1 = { A: await ver(a), N: await ver(n), V: await ver(v) };
  nota("1 apagada: se lee, no se dice", { A: o1.A.lineas.includes(L1), dichasA: o1.A.dichas.length, dichasV: o1.V.dichas.length, activaA: o1.A.est.activa });
  verifica(o1.A.lineas.includes(L1) && o1.N.lineas.includes(L1) && o1.V.lineas.includes(L1), "everybody near reads the line", { A: o1.A.lineas, N: o1.N.lineas, V: o1.V.lineas });
  verifica(o1.A.dichas.length === 0 && o1.V.dichas.length === 0, "switch off: not one speech call", { A: o1.A.dichas, V: o1.V.dichas });
  verifica(o1.A.est.activa === false, "the page says it is off");

  // ---- 2) A directs and turns it on
  await a.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  await sleep(1500);
  const enc = await a.evaluate(() => globalThis.__numinia.session.features.send("voz-ia", "encender", { activa: true }));
  verifica(enc?.ok !== false, "A sends the switch", enc);
  for (const [nombre, p] of [["A", a], ["V", v], ["N", n]]) verifica(await p.waitForFunction(() => globalThis.__numinia.vozIA.estado().activa === true, null, { timeout: 15000 }).then(() => true, () => false), `${nombre} sees the AI voice on`);
  nota("2 encendida por quien dirige, la ven todas las páginas");

  // ---- 3) the AI speaks: caption + one speech call (A, V); only the caption and one notice (N)
  const L3 = "**Bienvenida**, mira [este enlace](https://example.test/x) y dime qué buscas.";
  const d3 = await usar("decir", { texto: L3 });
  verifica(!d3.error, "decir (on)", d3);
  for (const p of [a, v]) await p.waitForFunction(() => globalThis.__dichas.length >= 1, null, { timeout: 8000 }).catch(() => {});
  await sleep(1200);
  const o3 = { A: await ver(a), N: await ver(n), V: await ver(v) };
  const esperado = "Bienvenida, mira este enlace y dime qué buscas.";
  nota("3 la IA habla: subtítulo + voz", { A: { linea: o3.A.lineas.includes(L3), dichas: o3.A.dichas, est: o3.A.est }, V: { linea: o3.V.lineas.includes(L3), dichas: o3.V.dichas }, N: { linea: o3.N.lineas.includes(L3), dichas: o3.N.dichas.length, capaz: o3.N.est.capaz, motivo: o3.N.est.motivo, omitidas: o3.N.est.omitidas } });
  for (const [nombre, o] of [["A", o3.A], ["V", o3.V]]) {
    verifica(o.lineas.includes(L3), `${nombre} reads the line (caption)`, o.lineas.slice(-3));
    verifica(o.dichas.length === 1 && o.dichas[0].texto === esperado, `${nombre}: ONE speech call with the plain text`, o.dichas);
    verifica(o.dichas[0].volume > 0.3 && o.dichas[0].volume <= 1, `${nombre}: volume in range`, o.dichas);
    verifica(o.est.dichas === 1 && o.est.capaz === true, `${nombre}: the page counts it`, o.est);
  }
  verifica(await v.evaluate(() => globalThis.__numinia.view.vr.active), "V is still in the headset");
  verifica(o3.N.lineas.includes(L3), "N (no voice) still reads the line");
  verifica(o3.N.dichas.length === 0 && o3.N.est.capaz === false && o3.N.est.motivo === "sin-sintesis", "N: no speech call, and the page knows why", o3.N.est);
  const avisoN = await n.evaluate(() => [...document.querySelectorAll("[aria-live]")].map((e) => e.textContent).join(" | "));
  verifica(/no tiene voz|has no voice/.test(avisoN), "N is told once, in text, that it gets captions", avisoN.slice(0, 300));
  const volA3 = o3.A.dichas[0].volume;

  // ---- 4) the notices volume
  await a.evaluate(() => globalThis.__numinia.ajustes.set("sonido.avisos", 50));
  await usar("decir", { texto: "Segunda frase con otro volumen." }); await sleep(1500);
  const o4 = await ver(a);
  nota("4a avisos al 50 %", { antes: volA3, ahora: o4.dichas.at(-1)?.volume });
  verifica(o4.dichas.length === 2 && Math.abs(o4.dichas[1].volume - volA3 / 2) < 0.02, "the volume follows the notices volume", { volA3, dichas: o4.dichas });
  await a.evaluate(() => globalThis.__numinia.ajustes.set("sonido.avisos", 0));
  await usar("decir", { texto: "Tercera frase en silencio." }); await sleep(1500);
  const o4b = await ver(a);
  verifica(o4b.dichas.length === 2 && o4b.lineas.includes("Tercera frase en silencio."), "volume 0: caption only", { dichas: o4b.dichas.length });
  await a.evaluate(() => globalThis.__numinia.ajustes.set("sonido.avisos", 100));
  nota("4b avisos a 0: solo subtítulo");

  // ---- 5) a person's near line is never spoken
  const antesA = (await ver(a)).dichas.length, antesV = (await ver(v)).dichas.length;
  await n.evaluate(() => globalThis.__numinia.chat.decir("Una persona dice algo cerca de ti"));
  await sleep(2000);
  const o5 = { A: await ver(a), V: await ver(v) };
  nota("5 una persona habla cerca", { A: o5.A.lineas.includes("Una persona dice algo cerca de ti"), dichasA: o5.A.dichas.length - antesA });
  verifica(o5.A.lineas.includes("Una persona dice algo cerca de ti"), "A reads the person's line");
  // (V is a slower page: the AI's earlier lines may still be said here; what must never appear is the person's own text)
  const gente = (o) => o.dichas.filter((d) => /persona/i.test(d.texto));
  verifica(gente(o5.A).length === 0 && gente(o5.V).length === 0 && o5.A.dichas.length === antesA, "a person's line is never spoken", { A: o5.A.dichas, V: o5.V.dichas.slice(antesV) });

  // ---- 6) far away: neither read nor spoken
  const ia = await a.evaluate((i) => { const r = globalThis.__numinia.session.remotePositions().find((q) => q.id === i); return { x: r.x, z: r.z }; }, idIA);
  const lejos = { x: ia.x + 45, z: ia.z };
  await a.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), lejos);
  verifica(await a.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, lejos, { timeout: 40000 }).then(() => true, () => false), "A teleports 45 m away");
  await v.waitForFunction(() => globalThis.__numinia.vozIA.estado().dichas >= 3, null, { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  const antesA6 = (await ver(a)).dichas.length, antesV6 = (await ver(v)).dichas.length;
  const L6 = "¿Me oye alguien desde lejos?";
  await usar("decir", { texto: L6 }); await sleep(2000);
  const o6 = { A: await ver(a), V: await ver(v) };
  nota("6 A a 45 m", { A: { linea: o6.A.lineas.includes(L6), dichas: o6.A.dichas.length - antesA6 }, V: { linea: o6.V.lineas.includes(L6), dichas: o6.V.dichas.length - antesV6 } });
  verifica(!o6.A.lineas.includes(L6) && o6.A.dichas.length === antesA6, "far A: neither line nor speech");
  verifica(o6.V.lineas.includes(L6) && o6.V.dichas.length === antesV6 + 1, "V, beside the AI: line and speech", { V: o6.V.dichas.length - antesV6 });

  ok = errors.length === 0;
  if (!ok) out.error = "errores de página";
} catch (e) {
  out.error = String(e).split("\n")[0].slice(0, 800);
} finally {
  out.ok = ok;
  await browser.close().catch(() => {});
  try { hijo.stdin.end(); } catch { /* gone */ }
  cerrar(procs);
  if (!ok) for (const x of procs) out[`log-${x.nombre}`] = x.log().slice(-600);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ }
  console.log(JSON.stringify(out, null, 1));
  console.log(ok ? "E2E VOZ-IA OK" : "E2E VOZ-IA FALLA");
  process.exit(ok ? 0 : 1);
}

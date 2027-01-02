// e2e leg (first entry fails): the page's first access cannot complete and the person is told, with a way on and a way out.
// Starts its OWN vite (E2E_VITE_PORT, default 5335) unless BASE is given, and a server on a throwaway world only when a case needs it
// (E2E_SERVER_PORT + 6, else 8935). Everything else it plays against is a port nobody listens on, a silent socket, or a relay that drops the world.
//   A  nothing listens (Spanish chosen): notice with role=alert in Spanish, above the loading screen, «Reintentar» focused, «Salir» by keyboard;
//      keys and a click during the wait; screenshots at 390 and 1440 px; the server comes up; «Reintentar» (Enter) enters, language kept.
//   B  «Salir»: Tab + Enter leaves the person outside: final text, loading screen gone, no avatar, connection closed.
//   C  a socket that opens and says nothing (`?tope=1500`, English): the notice comes only after the cap, never before.
//   D  the welcome arrives and the world does not (relay drops everything after it; `?tope=2500`): notice «mundo» with the same two buttons.
// Arg 1 (optional): folder for the screenshots. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_SERVER_PORT ? Number(process.env.E2E_SERVER_PORT) + 6 : 8935), VP = Number(process.env.E2E_VITE_PORT ?? 5335);
const ORIGEN = process.env.BASE ? new URL(process.env.BASE).origin : `http://127.0.0.1:${VP}`;
const CAPTURAS = process.argv[2] ?? null;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const req = createRequire(import.meta.url);
const { chromium } = req(PW);
const { WebSocketServer, WebSocket } = req(join(REPO, "node_modules/ws"));

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-carga-fallo-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1" }, null, 2));
const procs = [], cierres = [];
const arrancar = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push(p); return { p, log: () => t }; };
const arrancarServidor = async () => {
  arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "", MOTOR_SECRET: "e2e-carga-clave-larga-0123456789abcdef" });
  for (let i = 0; i < 80; i++) { const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (s?.ok) return; await sleep(250); }
  throw new Error("the server did not start");
};
if (!process.env.BASE) arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 120; i++) { const r = await fetch(`${ORIGEN}/`).catch(() => null); if (r?.ok) break; await sleep(500); }

const PUERTO_MUDO = SP + 4, PUERTO_RELE = SP + 5, PUERTO_B = SP + 2; // nobody listens on SP (A), nor on SP+2 (B) until a case says so
// C: a socket that opens and never says a word
const mudo = new WebSocketServer({ port: PUERTO_MUDO, host: "127.0.0.1" }); cierres.push(() => mudo.close());
// D: a relay to the real server that lets only the first message (the welcome) through to the page
const rele = new WebSocketServer({ port: PUERTO_RELE, host: "127.0.0.1" }); cierres.push(() => rele.close());
rele.on("connection", (cli, rq) => {
  const sv = new WebSocket(`ws://127.0.0.1:${SP}${rq.url ?? "/"}`); const pend = []; let n = 0;
  sv.on("open", () => { for (const m of pend.splice(0)) sv.send(m); });
  sv.on("message", (d, bin) => { if (n++ === 0) cli.send(d, { binary: bin }); });
  cli.on("message", (d, bin) => { if (sv.readyState === 1) sv.send(d, { binary: bin }); else pend.push(d); });
  cli.on("close", () => sv.close()); sv.on("close", () => cli.close());
});

const base = (puerto, extra = "") => `${ORIGEN}/?webgl2&server=ws://127.0.0.1:${puerto}${extra}`;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
const requiere = (c, m) => { if (!c) throw new Error(m); };
const abrir = async (url, { idioma, ancho = 900, alto = 640 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, locale: "en-US" });
  if (idioma) await ctx.addInitScript((i) => { try { localStorage.setItem("numinia.idioma", i); } catch { /* blocked */ } }, idioma);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(url);
  return p;
};
const aviso = (p) => p.evaluate(() => { const a = document.querySelector("[role=alert][data-causa]"); if (!a) return null; const r = a.getBoundingClientRect(), c = document.elementFromPoint(r.x + r.width / 2, r.y + 8), carga = document.getElementById("carga"); return { id: a.id, causa: a.dataset.causa, texto: a.querySelector("p")?.textContent, botones: [...a.querySelectorAll("button")].map((b) => ({ id: b.id, texto: b.textContent, h: Math.round(b.getBoundingClientRect().height) })), foco: document.activeElement?.id, encima: a.contains(c), dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, cargaVisible: !!carga && !carga.hidden, hora: Math.round(performance.now()) }; });
const esperarAviso = (p, ms) => p.waitForFunction(() => !!document.querySelector("[role=alert][data-causa]"), null, { timeout: ms, polling: 100 });
const dentro = (p) => p.waitForFunction(() => globalThis.__numinia?.session?.entity >= 0 && globalThis.__numinia.session.who, null, { timeout: 40000, polling: 200 });
let ok = false;
try {
  // A: nothing listens; Spanish chosen
  const A = await abrir(base(SP), { idioma: "es", ancho: 390, alto: 780 });
  await esperarAviso(A, 20000);
  const a1 = await aviso(A);
  nota("A aviso con el servidor caído", a1);
  requiere(a1.id === "carga-fallo" && a1.causa === "conexion", `unexpected notice: ${JSON.stringify(a1)}`);
  requiere(/No hemos podido conectar/.test(a1.texto) && !/npm|servidor arrancado|ws:/i.test(a1.texto), `the text is not for people / not Spanish: ${a1.texto}`);
  requiere(a1.botones.map((b) => b.texto).join("|") === "Reintentar|Salir", `buttons: ${JSON.stringify(a1.botones)}`);
  requiere(a1.botones.every((b) => b.h >= 44), `a button is below 44 px: ${JSON.stringify(a1.botones)}`);
  requiere(a1.foco === "fallo-reintentar", `focus should start on Retry: ${a1.foco}`);
  requiere(a1.encima && a1.dentro, `the notice is covered or off screen (390 px): ${JSON.stringify(a1)}`);
  if (CAPTURAS) { mkdirSync(CAPTURAS, { recursive: true }); await A.screenshot({ path: join(CAPTURAS, "aviso-390.png") }); }
  // keys and a click during the wait (not Space or Enter: on a focused button they press it): nothing may be queued for later
  await A.keyboard.down("KeyW"); await A.keyboard.press("KeyE"); await A.keyboard.up("KeyW");
  await A.keyboard.press("Tab"); { const f = await A.evaluate(() => `${document.activeElement?.tagName}#${document.activeElement?.id}`); requiere(f === "BUTTON#fallo-salir", `Tab should reach «Salir»: ${f}`); }
  await A.keyboard.press("Shift+Tab"); requiere(await A.evaluate(() => document.activeElement?.id) === "fallo-reintentar", "Shift+Tab should come back to «Reintentar»");
  await A.mouse.click(195, 100); // a click on the page behind the notice
  await A.setViewportSize({ width: 1440, height: 900 }); await sleep(200);
  const a2 = await aviso(A); requiere(a2.encima && a2.dentro, `the notice is covered or off screen (1440 px): ${JSON.stringify(a2)}`);
  if (CAPTURAS) await A.screenshot({ path: join(CAPTURAS, "aviso-1440.png") });
  // the server comes up on that port; «Reintentar» with the keyboard
  await arrancarServidor();
  await A.locator("#fallo-reintentar").focus(); await A.keyboard.press("Enter");
  await dentro(A);
  const a3 = await A.evaluate(() => ({ aviso: !!document.querySelector("[role=alert][data-causa]"), lang: document.documentElement.lang, guardado: localStorage.getItem("numinia.idioma"), entidad: globalThis.__numinia.session.entity }));
  nota("A tras «Reintentar» con el servidor arriba", a3);
  requiere(!a3.aviso && a3.entidad >= 0 && a3.lang === "es" && a3.guardado === "es", `retry did not enter in Spanish: ${JSON.stringify(a3)}`);

  // B: «Salir» with the keyboard (nobody listens on SP+2)
  const B = await abrir(base(PUERTO_B), { idioma: "es" });
  await esperarAviso(B, 20000);
  await B.keyboard.press("KeyD"); await B.keyboard.press("Tab"); await B.keyboard.press("Enter");
  await B.waitForFunction(() => !document.querySelector("[role=alert][data-causa]"), null, { timeout: 5000, polling: 100 });
  const b1 = await B.evaluate(() => { const f = document.getElementById("mundo-lleno"), c = document.getElementById("carga"); return { final: f.textContent, finalVisible: !f.hidden, rol: f.getAttribute("role"), carga: c ? !c.hidden : false, entidad: globalThis.__numinia.session.entity }; });
  nota("B «Salir»", b1);
  requiere(b1.finalVisible && b1.rol === "alert" && /Has salido del mundo/.test(b1.final), `no final notice: ${JSON.stringify(b1)}`);
  requiere(!b1.carga && b1.entidad < 0, `the person is not left outside cleanly: ${JSON.stringify(b1)}`);
  await sleep(1500);
  requiere(!(await aviso(B)), "the notice came back after «Salir»");

  // C: a socket that opens and says nothing (English)
  const C = await abrir(base(PUERTO_MUDO, "&tope=1500"));
  await sleep(1000); requiere(!(await aviso(C)), "the notice came BEFORE the cap");
  await esperarAviso(C, 10000);
  const c1 = await aviso(C); nota("C socket mudo, tras el tope", c1);
  requiere(c1.causa === "conexion" && /We could not connect/.test(c1.texto) && c1.botones.map((b) => b.texto).join("|") === "Retry|Leave", `case C: ${JSON.stringify(c1)}`);
  requiere(c1.encima && c1.cargaVisible, `case C: ${JSON.stringify(c1)}`);
  await C.keyboard.down("KeyW"); await C.keyboard.press("KeyE"); await C.keyboard.up("KeyW");
  requiere(await C.evaluate(() => globalThis.__numinia.session.entity) < 0, "input reached a world that is not there");

  // D: welcome in, world missing
  const D = await abrir(base(PUERTO_RELE, "&tope=2500"));
  await esperarAviso(D, 30000);
  const d1 = await aviso(D); nota("D bienvenida sin mundo", d1);
  requiere(d1.causa === "mundo" && /taking too long/.test(d1.texto) && d1.botones.map((b) => b.texto).join("|") === "Retry|Leave" && d1.foco === "fallo-reintentar", `case D: ${JSON.stringify(d1)}`);
  await D.locator("#fallo-salir").click();
  await D.waitForFunction(() => !document.querySelector("[role=alert][data-causa]") && !document.getElementById("mundo-lleno").hidden, null, { timeout: 5000 });
  nota("D «Salir» con el ratón");
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
} finally {
  await browser.close().catch(() => {});
  for (const c of cierres) try { c(); } catch { /* closing */ }
  for (const p of procs) p.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

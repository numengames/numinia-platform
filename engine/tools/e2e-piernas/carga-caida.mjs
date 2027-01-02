// e2e leg (the connection drops while the world loads): the loading screen must not hide «Retry».
// Starts its OWN server on a throwaway world (E2E_SERVER_PORT + 7, else 8937) and a relay in front of it (SP + 1): the relay lets only the
// welcome through to the page (so the world never arrives and the loading screen stays up), and when the leg says so it drops every socket
// at once and refuses new ones. The page comes from the battery's vite (`BASE`); run alone, it starts its own (E2E_VITE_PORT, default 5337).
// Two people (two contexts), both with `?reintentos=2` (give up after two failed attempts):
//   M (mouse)    welcome in, loading screen up; the relay drops; the notice with «Retry» (a button) shows, is the topmost thing at its own centre
//                (`elementFromPoint`), is inside the screen, has an accessible name and a live alert role; the relay comes back fully; a click enters.
//   K (keyboard) the same; «Retry» holds the focus by itself; with the focus taken away, Tab walks back to it (counted) and Enter enters.
// Prints JSON; exit 0 only when all is right.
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
const SP = Number(process.env.E2E_SERVER_PORT ? Number(process.env.E2E_SERVER_PORT) + 7 : 8937), VP = Number(process.env.E2E_VITE_PORT ?? 5337), RP = SP + 1;
const ORIGEN = process.env.BASE ? new URL(process.env.BASE).origin : `http://127.0.0.1:${VP}`;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const req = createRequire(import.meta.url);
const { chromium } = req(PW);
const { WebSocketServer, WebSocket } = req(join(REPO, "node_modules/ws"));

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-carga-caida-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1" }, null, 2));
const procs = [];
const arrancar = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push(p); return { p, log: () => t }; };
const servidor = arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "", MOTOR_SECRET: "e2e-carga-caida-clave-larga-0123456789abcdef" });
if (!process.env.BASE) arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 120; i++) { const r = await fetch(`${ORIGEN}/`).catch(() => null); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r?.ok && s?.ok) break; await sleep(500); }

// the relay: mode «welcome» (only the first message reaches the page), «off» (nothing: no new socket either), «open» (all of it)
let modo = "welcome", rele = null, releAbierto = false; const vivos = new Set();
const abrirRele = () => new Promise((ok) => {
  releAbierto = true;
  rele = new WebSocketServer({ port: RP, host: "127.0.0.1" }, ok);
  rele.on("connection", (cli, rq) => {
    const sv = new WebSocket(`ws://127.0.0.1:${SP}${rq.url ?? "/"}`); const pend = []; let n = 0; const par = { cli, sv }; vivos.add(par);
    sv.on("open", () => { for (const m of pend.splice(0)) sv.send(m); });
    sv.on("message", (d, bin) => { if (modo === "open" || n++ === 0) cli.send(d, { binary: bin }); });
    cli.on("message", (d, bin) => { if (sv.readyState === 1) sv.send(d, { binary: bin }); else pend.push(d); });
    cli.on("close", () => { vivos.delete(par); sv.close(); }); sv.on("close", () => cli.close());
  });
});
const cerrarRele = () => new Promise((ok) => { if (!releAbierto) { ok(); return; } releAbierto = false; for (const { cli, sv } of vivos) { cli.terminate(); sv.terminate(); } vivos.clear(); rele.close(ok); });
await abrirRele();

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
const requiere = (c, m) => { if (!c) throw new Error(m); };
const URL_PAG = `${ORIGEN}/?webgl2&server=ws://127.0.0.1:${RP}&reintentos=2`;
// what a person could do with the notice: is «Retry» there, on top, with a name, inside the screen
const estadoAviso = (p) => p.evaluate(() => {
  const a = document.getElementById("mundo-lleno"), b = document.getElementById("reconectar"), c = document.getElementById("carga");
  const cv = c && !c.hidden && getComputedStyle(c).display !== "none" && getComputedStyle(c).opacity !== "0";
  if (!b || !a || a.hidden) return { hayBoton: false, cargaVisible: !!cv, conexion: globalThis.__numinia.conexion().estado };
  const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y);
  return { hayBoton: true, cargaVisible: !!cv, encima: top === b || b.contains(top), dentro: r.width > 0 && r.height > 0 && r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    nombre: (b.getAttribute("aria-label") ?? b.textContent ?? "").trim(), rol: a.getAttribute("role"), conexion: globalThis.__numinia.conexion().estado, x, y };
});
const abrir = async () => {
  modo = "welcome";
  if (!releAbierto) await abrirRele();
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 }, locale: "en-US" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(URL_PAG);
  await p.waitForFunction(() => !!globalThis.__numinia?.session?.welcome, null, { timeout: 40000, polling: 100 });
  const antes = await estadoAviso(p);
  requiere(antes.cargaVisible && !antes.hayBoton, `the loading screen should be up before the drop: ${JSON.stringify(antes)}`);
  return p;
};
const caer = async (p) => {
  await cerrarRele();
  await p.waitForFunction(() => globalThis.__numinia.conexion().estado === "caida", null, { timeout: 30000, polling: 200 });
  return estadoAviso(p);
};
const verificar = (e, quien) => {
  requiere(e.hayBoton, `${quien}: no «Retry» button after the drop: ${JSON.stringify(e)}`);
  requiere(e.cargaVisible, `${quien}: the leg lost its premise (no loading screen up): ${JSON.stringify(e)}`);
  requiere(e.dentro, `${quien}: «Retry» is off screen: ${JSON.stringify(e)}`);
  requiere(e.encima, `${quien}: «Retry» is covered (elementFromPoint is not the button): ${JSON.stringify(e)}`);
  requiere(/^(Retry|Reintentar)$/.test(e.nombre) && e.rol === "alert", `${quien}: name/role: ${JSON.stringify(e)}`);
};
const entrar = (p) => p.waitForFunction(() => globalThis.__numinia.conexion().estado === "conectada" && globalThis.__numinia.session.entity >= 0 && document.getElementById("mundo-lleno").hidden, null, { timeout: 40000, polling: 200 });
let ok = false;
try {
  // M: the mouse
  const M = await abrir();
  const m1 = await caer(M); nota("M la conexión cae con la carga puesta", m1); verificar(m1, "M");
  await abrirRele(); modo = "open";
  await M.mouse.click(m1.x, m1.y); // a real click at the button's centre: what the person's hand does, not a DOM click
  await entrar(M);
  nota("M «Reintentar» con el ratón entra", await M.evaluate(() => ({ entidad: globalThis.__numinia.session.entity, aviso: document.getElementById("mundo-lleno").hidden })));
  await cerrarRele();

  // K: the keyboard
  const K = await abrir();
  const k1 = await caer(K); nota("K la conexión cae con la carga puesta", k1); verificar(k1, "K");
  // the notice takes the focus by itself (reconexion-ui.ts) and, if the person moved it elsewhere, Tab must walk back to «Retry»
  requiere(await K.evaluate(() => document.activeElement?.id) === "reconectar", "K: «Retry» should hold the focus when the notice shows");
  await K.evaluate(() => document.activeElement?.blur?.());
  let f = "", n = 0; const ruta = [];
  for (; n < 60 && f !== "reconectar"; n++) { await K.keyboard.press("Tab"); f = await K.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? ""); ruta.push(f); }
  nota("K Tab hasta «Reintentar»", { pulsaciones: n, ruta });
  requiere(f === "reconectar", `K: Tab never reached «Retry» in 60 presses (last: ${f})`);
  await abrirRele(); modo = "open";
  await K.keyboard.press("Enter");
  await entrar(K);
  nota("K «Reintentar» con Tab + Enter entra", await K.evaluate(() => ({ entidad: globalThis.__numinia.session.entity, aviso: document.getElementById("mundo-lleno").hidden })));
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.servidor = servidor.log().split("\n").slice(-8);
} finally {
  await browser.close().catch(() => {});
  try { await cerrarRele(); } catch { /* closing */ }
  for (const p of procs) p.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

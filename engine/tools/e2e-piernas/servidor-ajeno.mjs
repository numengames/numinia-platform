// e2e-lenta
// e2e leg «servidor-ajeno»: a link with `?server=` pointing at somebody else's server must not take the page (nor the credential it keeps)
// there. The BUILT page is served by the engine under an invented name that is not this machine's (mundo.test, resolved here by a browser
// flag), a second local listener plays the other server and counts what reaches it. The page must ignore it, join its own world, and
// the other server must see 0 connections. A second page on 127.0.0.1 checks that both ends on this machine still work.
// Env: E2E_SERVER_PORT / E2E_AJENO_PORT (default 8826 / 8827), E2E_WWW=<built page> (default: builds one in a temporary folder).
// Prints JSON; exit 0 only when right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { WebSocketServer } from "ws";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_SERVER_PORT ?? 8826), AP = Number(process.env.E2E_AJENO_PORT ?? 8827);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-servidor-ajeno-"));
let www = process.env.E2E_WWW ?? "";
if (!www) {
  www = join(tmp, "www");
  const b = spawnSync("npx", ["vite", "build", "--config", "apps/plaza/vite.config.mjs", "--outDir", www], { cwd: REPO, encoding: "utf8" });
  if (b.status !== 0) { console.error(b.stderr.slice(-2000)); process.exit(2); }
}

let registro = "", conexionesAjenas = 0, mensajesAjenos = 0;
const ajeno = new WebSocketServer({ port: AP, host: "127.0.0.1" });
ajeno.on("connection", (ws) => { conexionesAjenas++; ws.on("message", () => { mensajesAjenos++; }); });
const motor = spawn("node", ["packages/server/src/main.ts"], {
  cwd: REPO, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), WWW_DIR: www, MOTOR_HABITANTES: "no" },
});
for (const s of [motor.stdout, motor.stderr]) s.on("data", (d) => { registro += d; });
for (let i = 0; i < 120; i++) { if ((await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null))?.ok) break; await new Promise((r) => setTimeout(r, 500)); }

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--host-resolver-rules=MAP mundo.test 127.0.0.1, MAP ajeno.test 127.0.0.1"] });
const out = { ok: false, errores: [] };
/** Opens an address and says which servers the page's sockets went to and whether it joined a world. */
async function abrir(url, segundos) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const p = await ctx.newPage(), sockets = [];
  p.on("pageerror", (e) => out.errores.push(String(e))); p.on("websocket", (w) => sockets.push(new URL(w.url()).host));
  await p.goto(url);
  const dentro = await p.waitForFunction(() => (globalThis.__numinia?.session.entity ?? -1) >= 0, null, { timeout: segundos * 1000 }).then(() => true, () => false);
  await ctx.close();
  return { dentro, sockets: [...new Set(sockets)] };
}
try {
  out.ajena = await abrir(`http://mundo.test:${SP}/?webgl2&server=${encodeURIComponent(`ws://ajeno.test:${AP}/ws`)}`, 60);
  out.conexionesAjenas = conexionesAjenas; out.mensajesAjenos = mensajesAjenos;
  out.local = await abrir(`http://127.0.0.1:${SP}/?webgl2&server=${encodeURIComponent(`ws://localhost:${SP}/ws`)}`, 60);
  out.ok = out.ajena.dentro && out.ajena.sockets.join() === `mundo.test:${SP}` && conexionesAjenas === 0 && mensajesAjenos === 0
    && out.local.dentro && out.local.sockets.join() === `localhost:${SP}` && out.errores.length === 0;
} catch (e) { out.error = String(e).slice(0, 400); }
await browser.close();
motor.kill(); ajeno.close();
if (!out.ok) out.servidor = registro.split("\n").slice(-12);
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);

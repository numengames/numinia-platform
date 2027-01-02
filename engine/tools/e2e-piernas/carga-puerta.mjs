// e2e leg (first entry fails, the three ways that used to stay on «Loading» with no buttons): each one must show the notice with
// «Retry» and «Leave» (focus, keyboard, 44 px) in under 20 s. No world server: a silent socket and a port that hangs up.
//   P1  the socket opens and drops before the welcome (Spanish, house loading cap: the drop itself has to be enough)
//   P2  the socket stays silent and the network goes before the cap arrives (English, `?tope=4000`): nothing can be downloaded any more
//   P3  the server is down (the handshake is cut) and the network is already gone (Spanish): nothing can be downloaded any more
// «The network goes» = the whole context goes offline once the page's script has run to its end; no file is picked out to be blocked.
// Starts its OWN vite (E2E_VITE_PORT, default 5339) unless BASE is given. Sockets: E2E_PUERTA_PORT (else E2E_SERVER_PORT + 8, else 8939)
// and the next one. Arg 1 (optional): folder for the screenshots. Prints JSON; exit 0 only when the three cases are right.
import { createRequire } from "node:module";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { existsSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
import { sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const PUERTO = Number(process.env.E2E_PUERTA_PORT ?? (process.env.E2E_SERVER_PORT ? Number(process.env.E2E_SERVER_PORT) + 8 : 8939));
const VP = Number(process.env.E2E_VITE_PORT ?? 5339);
const ORIGEN = process.env.BASE ? new URL(process.env.BASE).origin : `http://127.0.0.1:${VP}`;
const CAPTURAS = process.argv[2] ?? null;
const PLAZO_MS = 20000;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const req = createRequire(import.meta.url);
const { chromium } = req(PW);
const { WebSocketServer } = req(join(REPO, "node_modules/ws"));

const vite = process.env.BASE ? null : spawn("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { cwd: REPO, env: { ...process.env, PLAZA_PORT: String(VP) }, stdio: "ignore", detached: true });
for (let i = 0; i < 120; i++) { const r = await fetch(`${ORIGEN}/`).catch(() => null); if (r?.ok) break; await sleep(500); }

// a socket that opens and says nothing; `cortar` drops it without a close frame
const mudo = new WebSocketServer({ port: PUERTO, host: "127.0.0.1" });
// a port that takes the connection and never answers the handshake, until it hangs up: what a server that is down looks like
const colgados = [];
const sordo = createServer((s) => { s.on("error", () => {}); colgados.push(s); });
await new Promise((ok) => sordo.listen(PUERTO + 1, "127.0.0.1", ok));

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const out = { casos: [] };
const requiere = (c, m) => { if (!c) throw new Error(m); };
const TEXTOS = {
  es: { aviso: /No hemos podido conectar/, botones: "Reintentar|Salir", final: /Has salido del mundo/ },
  en: { aviso: /We could not connect/, botones: "Retry|Leave", final: /You left the world/ },
};
const mirar = (p) => p.evaluate(() => {
  const a = document.querySelector("[role=alert][data-causa]"); if (!a) return null;
  const botones = [...a.querySelectorAll("button")].map((b) => { const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return { id: b.id, texto: b.textContent, w: Math.round(q.width), h: Math.round(q.height), alcanzable: e === b }; });
  return { causa: a.dataset.causa, texto: a.querySelector("p")?.textContent, botones, foco: document.activeElement?.id };
});

async function caso(nombre, { puerto, idioma, extra = "", romper }) {
  const r = { caso: nombre, idioma, ok: false }; out.casos.push(r);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: "en-US" });
  try {
    await ctx.addInitScript((i) => { try { localStorage.setItem("numinia.idioma", i); } catch { /* blocked */ } }, idioma);
    const p = await ctx.newPage(), errores = []; p.on("pageerror", (e) => errores.push(String(e).slice(0, 160)));
    const conectado = puerto === PUERTO ? new Promise((ok) => mudo.once("connection", ok)) : null;
    await p.goto(`${ORIGEN}/?webgl2&server=ws://127.0.0.1:${puerto}${extra}`);
    const socket = await conectado;
    await p.waitForFunction(() => !!globalThis.__numinia, null, { timeout: 60000, polling: 100 }); // the page's script has run to its end
    requiere(!(await mirar(p)), "the notice is there before anything failed");
    const t0 = Date.now();
    await romper({ ctx, socket });
    await p.waitForFunction(() => !!document.querySelector("[role=alert][data-causa]"), null, { timeout: PLAZO_MS, polling: 100 })
      .catch(() => { throw new Error(`no notice ${PLAZO_MS / 1000} s after the failure; page errors: ${JSON.stringify(errores)}`); });
    r.avisoEnMs = Date.now() - t0;
    const a = await mirar(p); r.aviso = a;
    const t = TEXTOS[idioma];
    requiere(a.causa === "conexion" && t.aviso.test(a.texto), `text: ${JSON.stringify(a)}`);
    requiere(a.botones.map((b) => b.texto).join("|") === t.botones, `buttons: ${JSON.stringify(a.botones)}`);
    requiere(a.botones.every((b) => b.w >= 44 && b.h >= 44 && b.alcanzable), `a button is small or covered: ${JSON.stringify(a.botones)}`);
    requiere(a.foco === "fallo-reintentar", `focus should start on Retry: ${a.foco}`);
    if (CAPTURAS) { mkdirSync(CAPTURAS, { recursive: true }); await p.screenshot({ path: join(CAPTURAS, `puerta-${nombre}.png`) }); }
    await p.keyboard.press("Tab"); requiere((await mirar(p)).foco === "fallo-salir", "Tab should reach Leave");
    await p.keyboard.press("Shift+Tab"); requiere((await mirar(p)).foco === "fallo-reintentar", "Shift+Tab should come back to Retry");
    await p.keyboard.press("Tab"); await p.keyboard.press("Enter");
    const f = await p.evaluate(() => { const m = document.getElementById("mundo-lleno"), c = document.getElementById("carga"); return { final: m.hidden ? null : m.textContent, carga: !!c && !c.hidden, aviso: !!document.querySelector("[role=alert][data-causa]") }; });
    requiere(f.final && t.final.test(f.final) && !f.carga && !f.aviso, `Leave did not leave the person outside: ${JSON.stringify(f)}`);
    r.ok = true;
  } catch (e) {
    r.fallo = String(e?.message ?? e);
  } finally {
    await ctx.close();
  }
}

try {
  await caso("P1", { puerto: PUERTO, idioma: "es", romper: ({ socket }) => socket.terminate() });
  await caso("P2", { puerto: PUERTO, idioma: "en", extra: "&tope=4000", romper: ({ ctx }) => ctx.setOffline(true) });
  await caso("P3", { puerto: PUERTO + 1, idioma: "es", romper: async ({ ctx }) => { await ctx.setOffline(true); for (const s of colgados.splice(0)) s.destroy(); } });
} finally {
  await browser.close().catch(() => {});
  for (const c of mudo.clients) c.terminate();
  mudo.close(); for (const s of colgados) s.destroy(); sordo.close();
  if (vite) try { process.kill(-vite.pid, "SIGTERM"); } catch { /* already gone */ }
}
out.ok = out.casos.length === 3 && out.casos.every((c) => c.ok);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);

// e2e leg (DSH2): the roll on a phone. Starts its OWN server and page (E2E_VOLTERETA_MOVIL_SERVER_PORT / E2E_VOLTERETA_MOVIL_VITE_PORT, default 9932 / 9933)
// on a throwaway world with the roll on, then for 390×844 and 360×640 (touch, phone HUD):
//   1. «Voltereta» (#voltereta-toque) is shown, at least 44 px, inside the screen and overlapping no other control (jump, dash, «…», map, chat, mission line);
//   2. a TAP on it rolls the avatar about 3 m along the ground;
//   3. while it rolls, the avatar's move is «voltereta» (the clip is held while the body moves: polled every 30 ms, it must be seen), and it ends after;
//   4. the button shows its recharge right after the tap.
// Env: SHOTS=<folder> takes one screenshot ~300 ms into the first roll; CHROME. Prints JSON; exit 0 only if right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearArrancar, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_VOLTERETA_MOVIL_SERVER_PORT ?? 9932), VP = Number(process.env.E2E_VOLTERETA_MOVIL_VITE_PORT ?? 9933);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-voltereta-movil-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 0.1 } }, null, 2));
writeFileSync(join(entorno, "voltereta.json"), JSON.stringify({ schema: "numinia-engine/voltereta@1", activa: true }, null, 2));

const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], out = { errors, fallos, pantallas: {} };
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const solapa = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
let ok = false;
try {
  for (const [ancho, alto] of [[390, 844], [360, 640]]) {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errors.push(String(e)));
    pg.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
    await pg.goto(BASE);
    await pg.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
    await pg.waitForFunction(() => globalThis.__numinia.session.features.stateOf("voltereta").size > 0, null, { timeout: 15000 });
    await pg.waitForFunction(() => { const b = document.getElementById("voltereta-toque"); return !!b && !b.hidden; }, null, { timeout: 15000 });
    await sleep(600);
    const clave = `${ancho}x${alto}`;
    const cajas = await pg.evaluate(() => {
      const r = (id) => { const e = document.getElementById(id); if (!e || e.hidden || getComputedStyle(e).visibility === "hidden" || getComputedStyle(e).display === "none") return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
      return { vw: innerWidth, vh: innerHeight, voltereta: r("voltereta-toque"), otros: Object.fromEntries(["accion", "impulso-toque", "mas", "minimapa", "mision-seguida", "chat", "barra-arriba", "joy-fantasma"].map((id) => [id, r(id)])) };
    });
    out.pantallas[clave] = cajas;
    const v = cajas.voltereta;
    afirma(!!v && v.w >= 44 && v.h >= 44, `${clave}: the roll button is at least 44 px`, v);
    afirma(!!v && v.x >= 0 && v.y >= 0 && v.x + v.w <= cajas.vw && v.y + v.h <= cajas.vh, `${clave}: it is inside the screen`, v);
    for (const [id, c] of Object.entries(cajas.otros)) if (v && c) afirma(!solapa(v, c), `${clave}: no overlap with #${id}`, { v, c });
    const yo = () => pg.evaluate(() => { const p = globalThis.__numinia.session.selfPosition(1); return { x: p.x, y: p.y, z: p.z }; });
    const a = await yo();
    // sample the avatar's move every 30 ms for 1.3 s from the tap
    await pg.evaluate(() => { globalThis.__vistos = []; globalThis.__t0 = performance.now(); globalThis.__iv = setInterval(() => { const l = globalThis.__numinia.view.avatares?.().lista?.find((x) => x.id === "yo"); globalThis.__vistos.push([Math.round(performance.now() - globalThis.__t0), l?.movimiento ?? null, l?.estado ?? null]); }, 30); });
    await pg.touchscreen.tap(v.x + v.w / 2, v.y + v.h / 2);
    await sleep(300);
    const enfria = await pg.evaluate(() => document.getElementById("voltereta-toque")?.classList.contains("enfriando") ?? false);
    afirma(enfria, `${clave}: the button shows its recharge`, enfria);
    if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await pg.screenshot({ path: join(process.env.SHOTS, `voltereta-movil-${clave}.png`) }); }
    await sleep(1200);
    const vistos = await pg.evaluate(() => { clearInterval(globalThis.__iv); return globalThis.__vistos; });
    const b = await yo();
    const m = Math.hypot(b.x - a.x, b.z - a.z);
    afirma(m > 2.4 && m < 3.6, `${clave}: a tap rolls about 3 m`, r2(m));
    afirma(Math.abs(b.y - a.y) < 0.05, `${clave}: stays on the ground`, [a.y, b.y]);
    const conMov = vistos.filter(([, mov]) => mov === "voltereta");
    const enMarcha = conMov.filter(([, , est]) => est !== "quieto");
    afirma(conMov.length >= 3, `${clave}: the roll move is seen playing`, vistos.slice(0, 40));
    afirma(enMarcha.length >= 1, `${clave}: it keeps playing while the body is moving`, vistos.slice(0, 40));
    afirma(vistos.length > 0 && vistos[vistos.length - 1][1] === null, `${clave}: and it ends`, vistos[vistos.length - 1]);
    out.pantallas[clave].metros = r2(m); out.pantallas[clave].muestras = { conMov: conMov.length, enMarcha: enMarcha.length, total: vistos.length };
    await ctx.close();
  }
  afirma(errors.length === 0, "no page errors", errors.slice(0, 3));
  ok = fallos.length === 0;
} catch (e) { out.excepcion = String(e?.stack ?? e).slice(0, 600); }
finally {
  await browser.close().catch(() => {});
  cerrar(procs);
}
console.log(JSON.stringify({ ok, ...out }, null, 1));
process.exit(ok ? 0 : 1);

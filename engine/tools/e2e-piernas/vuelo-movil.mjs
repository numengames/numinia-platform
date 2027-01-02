// e2e-lenta
// e2e leg vuelo-movil (MOV1): flying on a PHONE, in a real Chromium with a touch screen (isMobile + hasTouch; every press is a real touch, sent with CDP touch events).
// Own servers and page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 9970 / 9971; the second world, where nobody flies, takes E2E_SERVER2_PORT, default 9972)
// on a throwaway world whose entorno.json says `vuelo: "todos"`. For 390x844 (portrait), 375x667, 360x640 and 780x390 (landscape) it:
//   1) «Volar» shows (the server said `permiso`), ≥ 44 px, wholly on the screen, covering none of the phone's controls (the big action, the dash, «…», the chat, the
//      minimap, the followed mission, the top bar, the stick's ghost, the slot bar and its «⇧») and not covered by any (elementFromPoint at its centre is itself);
//   2) a touch on «Volar» takes off: the page knows it flies, and «Subir», «Bajar» and «Aterrizar» take its place (same checks);
//   3) holding a touch on «Subir» climbs 2 m; letting go holds the height; holding «Bajar» comes down; a touch on «Aterrizar» lands (back on the ground);
//   4) in a world where nobody flies, no flight button shows;
//   5) a screenshot mid-flight of each screen (VUELO_FOTOS=<dir>), to be read by a person.
// Env: CHROME / PW_CORE as in the other legs. Prints JSON; exit 0 only when all is right. ~40 s (slow: `tools/auto.sh e2e` skips it without E2E_LENTAS=1).
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findChrome, sharedCache, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearArrancar, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? findChrome({ caches: [sharedCache()] }) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9970), VP = Number(process.env.E2E_VITE_PORT ?? 9971), SP2 = Number(process.env.E2E_SERVER2_PORT ?? SP + 2);
const FOTOS = process.env.VUELO_FOTOS ?? "";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-vuelo-movil-"));
const mundoDe = (nombre, vuelo) => {
  const mundo = join(tmp, nombre), entorno = join(mundo, "entorno");
  for (const d of [entorno, join(mundo, "datos")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 3, z: 0, radio: 1 }, ...(vuelo ? { vuelo } : {}) }));
  writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({ disparadores: [] }));
  return { entorno, datos: join(mundo, "datos"), sesiones: join(mundo, "sesiones") };
};
const procs = [];
const arrancar = crearArrancar(procs, REPO);
const servidor = (puerto, m, nombre) => arrancar("node", ["packages/server/src/main.ts"], { PORT: String(puerto), MUNDO_DIR: m.entorno, DATOS_DIR: m.datos, SESIONES_DIR: m.sesiones, MOTOR_SECRET: "una-clave-de-prueba-larga-vuelo", MOTOR_ADMIN: "codigo-de-administracion-largo-vuelo" }, nombre);
servidor(SP, mundoDe("todos", "todos"), "servidor-todos");
servidor(SP2, mundoDe("nadie", null), "servidor-nadie");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const a = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); const b = await fetch(`http://127.0.0.1:${SP2}/health`).catch(() => null); if (r.ok && a?.ok && b?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const url = (sp) => `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${sp}`;

const out = { pantallas: {}, errores: [] };
let ok = true;
const verifica = (c, msg, extra = {}) => { if (!c) { ok = false; (out.fallos ??= []).push({ msg, ...extra }); } return !!c; };
const SOLO = process.env.VUELO_SOLO ?? "";
const PANTALLAS = [["390x844", { w: 390, h: 844 }], ["375x667", { w: 375, h: 667 }], ["360x640", { w: 360, h: 640 }], ["780x390", { w: 780, h: 390 }]].filter(([n]) => !SOLO || n === SOLO);
const CONTROLES = ["#accion", "#impulso-toque", "#mas", "#chat", "#minimapa", "#mision-seguida", "#barra-arriba", "#joy-fantasma", ".barra-huecos", ".bh-mas", "#pista-mirar"];

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const abrir = async (nombre, pantalla, sp) => {
    const ctx = await browser.newContext({ viewport: { width: pantalla.w, height: pantalla.h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => out.errores.push(`${nombre}: ${e}`));
    await p.goto(url(sp));
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 90000 });
    await p.waitForFunction(() => { const c = document.getElementById("carga"); return !c || getComputedStyle(c).display === "none" || c.hidden; }, null, { timeout: 60000 }).catch(() => {});
    await p.waitForFunction(() => document.documentElement.dataset.aparato?.startsWith("movil"), null, { timeout: 20000 });
    const cdp = await ctx.newCDPSession(p);
    return { ctx, p, cdp };
  };
  // where every control is, and what covers the flight buttons
  const medir = (p) => p.evaluate((controles) => {
    const vis = (e) => { if (!e || e.hidden) return null; const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden") return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
    const vuelo = {};
    for (const id of ["vuelo-volar", "vuelo-subir", "vuelo-bajar", "vuelo-aterrizar"]) vuelo[id] = vis(document.getElementById(id));
    const otros = {};
    for (const sel of controles) otros[sel] = vis(document.querySelector(sel));
    const centro = (r) => { const e = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2); return e?.id ?? e?.closest?.("[id]")?.id ?? ""; };
    const tapados = {};
    for (const [id, r] of Object.entries(vuelo)) if (r) tapados[id] = centro(r);
    return { vuelo, otros, tapados, ancho: innerWidth, alto: innerHeight, caja: vis(document.getElementById("vuelo-toque")) };
  }, CONTROLES);
  const choca = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
  const revisa = (nombre, m, cuales) => {
    for (const id of cuales) {
      const r = m.vuelo[id];
      if (!verifica(r, `${nombre}: ${id} shows`)) continue;
      verifica(r.w >= 44 && r.h >= 44, `${nombre}: ${id} is at least 44 px`, { r });
      verifica(r.x >= 0 && r.y >= 0 && r.x + r.w <= m.ancho && r.y + r.h <= m.alto, `${nombre}: ${id} is wholly on the screen`, { r, ancho: m.ancho, alto: m.alto });
      verifica(m.tapados[id] === id, `${nombre}: nothing covers ${id} at its centre`, { tapa: m.tapados[id] });
      for (const [sel, o] of Object.entries(m.otros)) if (o) verifica(!choca(r, o), `${nombre}: ${id} does not overlap ${sel}`, { r, o });
    }
    for (const a of cuales) for (const b of cuales) if (a < b && m.vuelo[a] && m.vuelo[b]) verifica(!choca(m.vuelo[a], m.vuelo[b]), `${nombre}: ${a} and ${b} do not overlap`);
  };
  const tocar = (cdp, r) => ({
    abajo: () => cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r.x + r.w / 2, y: r.y + r.h / 2, id: 1 }] }),
    arriba: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
  });
  const toque = async (cdp, r) => { const t = tocar(cdp, r); await t.abajo(); await sleep(80); await t.arriba(); };
  const y = (p) => p.evaluate(() => globalThis.__numinia.session.predicho().y);
  const volando = (p) => p.evaluate(() => globalThis.__numinia.session.volando());
  const esperar = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(100); } return false; };
  const visible = (p, id) => p.evaluate((i) => { const b = document.getElementById(i); return !!b && !b.hidden && getComputedStyle(b).display !== "none"; }, id);

  for (const [nombre, pantalla] of PANTALLAS) {
    const { ctx, p, cdp } = await abrir(nombre, pantalla, SP);
    const r = (out.pantallas[nombre] = {});
    verifica(await esperar(() => visible(p, "vuelo-volar"), 15000), `${nombre}: «Volar» shows once the server said the person may fly`);
    let m = await medir(p);
    revisa(nombre, m, ["vuelo-volar"]);
    verifica(!m.vuelo["vuelo-subir"] && !m.vuelo["vuelo-bajar"] && !m.vuelo["vuelo-aterrizar"], `${nombre}: on foot only «Volar» shows`);
    r.volar = m.vuelo["vuelo-volar"];
    if (!m.vuelo["vuelo-volar"]) { await ctx.close(); continue; }
    const suelo = await y(p);
    await toque(cdp, m.vuelo["vuelo-volar"]);
    verifica(await esperar(() => volando(p), 6000), `${nombre}: a touch on «Volar» takes off`);
    verifica(await esperar(() => visible(p, "vuelo-subir"), 5000), `${nombre}: «Subir» takes the place of «Volar»`);
    m = await medir(p);
    revisa(nombre, m, ["vuelo-subir", "vuelo-bajar", "vuelo-aterrizar"]);
    verifica(!m.vuelo["vuelo-volar"], `${nombre}: «Volar» is gone in the air`);
    r.aire = { subir: m.vuelo["vuelo-subir"], bajar: m.vuelo["vuelo-bajar"], aterrizar: m.vuelo["vuelo-aterrizar"], caja: m.caja };
    if (!m.vuelo["vuelo-subir"] || !m.vuelo["vuelo-bajar"] || !m.vuelo["vuelo-aterrizar"]) { await ctx.close(); continue; }
    // hold «Subir» until 2 m up (or 8 s)
    const sube = tocar(cdp, m.vuelo["vuelo-subir"]);
    await sube.abajo();
    const subio = await esperar(async () => (await y(p)) >= suelo + 2, 8000);
    if (FOTOS) { mkdirSync(FOTOS, { recursive: true }); await p.screenshot({ path: join(FOTOS, `vuelo-${nombre}.png`) }); }
    await sube.arriba();
    const alto = await y(p);
    verifica(subio, `${nombre}: holding «Subir» climbs 2 m`, { suelo, alto });
    await sleep(800);
    const parado = await y(p);
    await sleep(700);
    verifica(Math.abs((await y(p)) - parado) < 0.1, `${nombre}: letting go holds the height`, { parado });
    // hold «Bajar» a moment
    const baja = tocar(cdp, m.vuelo["vuelo-bajar"]);
    await baja.abajo(); await sleep(1200); await baja.arriba();
    const bajo = await y(p);
    verifica(bajo < parado - 0.8, `${nombre}: holding «Bajar» comes down`, { parado, bajo });
    // land
    await toque(cdp, m.vuelo["vuelo-aterrizar"]);
    verifica(await esperar(async () => !(await volando(p)), 6000), `${nombre}: a touch on «Aterrizar» lands`);
    const traza = [];
    await esperar(async () => { const v = await y(p); traza.push(+v.toFixed(1)); return v < suelo + 0.4; }, 8000);
    const fin = await y(p);
    if (fin >= suelo + 0.5) out.diagnostico = { nombre, predicho: await p.evaluate(() => JSON.parse(JSON.stringify({ ...globalThis.__numinia.session.cur })), null), volando: await volando(p), cuadros: await p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })), visibles: await medir(p).then((q) => Object.entries(q.vuelo).filter(([, v]) => v).map(([k]) => k)) };
    verifica(fin < suelo + 0.5, `${nombre}: back on the ground`, { suelo, fin, traza: traza.filter((_, i) => i % 5 === 0) });
    verifica(await esperar(() => visible(p, "vuelo-volar"), 5000), `${nombre}: «Volar» is back on the ground`);
    Object.assign(r, { suelo: +suelo.toFixed(2), alto: +alto.toFixed(2), bajo: +bajo.toFixed(2), fin: +fin.toFixed(2) });
    await ctx.close();
  }
  // a world where nobody flies: no flight button at all
  {
    const { ctx, p } = await abrir("nadie", { w: 390, h: 844 }, SP2);
    await sleep(2500);
    const m = await medir(p);
    verifica(Object.values(m.vuelo).every((v) => !v), "nobody-flies world: no flight button shows", { vuelo: m.vuelo });
    out.nadie = { botones: Object.entries(m.vuelo).filter(([, v]) => v).map(([k]) => k) };
    await ctx.close();
  }
  verifica(out.errores.length === 0, "no page errors", { errores: out.errores });
} catch (e) {
  ok = false; out.excepcion = String(e?.stack ?? e).slice(0, 800);
} finally {
  await browser.close().catch(() => {});
  cerrar(procs);
  if (!ok) for (const x of procs) out[`log-${x.nombre}`] = x.log().slice(-500);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ }
  out.ok = ok;
  console.log(JSON.stringify(out, null, 1));
  process.exit(ok ? 0 : 1);
}

// e2e leg (EFX2): the hit mark and the view shake, in a real page. Starts its OWN server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT,
// default 8941 / 5471) on a throwaway world: the player appears within 1 m (the spawn square is 2 m wide, the minimum) of a spot a metre or two from a training dummy; nothing of the house's worlds is touched. Then:
//  1) A plain blow (`lucha.golpear`) asks the view for ONE normal mark ON the dummy's box (at chest height, towards me), no shake; the effects
//     code loaded by itself (the fight preloads it); the mark is gone after 220 ms (+ slack) and the pool built one mark.
//  2) The view shake in all four sizes moves the WORLD camera (never more than a few centimetres) and ends with the camera exactly where it was;
//     the page's own HUD is a DOM layer that no shake touches (its box does not move).
//  3) An ability (key 1) is a strong blow: a strong mark and a small shake of the view.
//  4) A second page with «reduce motion» (the system preference): a blow still shows its mark (only fading), every shake size is refused
//     (the camera never moves).
//  5) ONE picture mid-mark (EFX_SHOT=<file>): the page clock is frozen 110 ms after the mark starts, so the screenshot shows it whole.
// Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOT = process.env.EFX_SHOT ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8941), VP = Number(process.env.E2E_VITE_PORT ?? 5471);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-efectos-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 21, z: 12, radio: 1 } }, null, 2));
writeFileSync(join(entorno, "lucha.json"), JSON.stringify({ schema: "numinia-engine/lucha@1", criaturas: [{ id: "muneco-1", especie: "muneco-entrenamiento", x: 21, y: 0, z: 10.3 }] }));
const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
let ok = false;

/** Installed in the page BEFORE anything is asked: records every call to the view's effects and samples the effects state + camera each frame. */
const GRABAR = () => {
  const E = globalThis.__numinia.view.efectos, rec = { llamadas: [], sacTras: [], marcasMax: 0, muestras: [], grabando: true, congelar: false };
  for (const f of ["marcaGolpe", "sacudir"]) {
    const orig = E[f].bind(E);
    E[f] = (...a) => {
      rec.llamadas.push({ f, a: JSON.parse(JSON.stringify(a)), t: performance.now() });
      const r = orig(...a);
      { const e = globalThis.__numinia.view.efectosEstado(); if (f === "marcaGolpe") rec.marcasMax = Math.max(rec.marcasMax, e.marcas); else rec.sacTras.push(e.sacudida); }   // read at once: a frame may take a second under software GL
      if (f === "marcaGolpe" && rec.congelar) { const quieto = performance.now() + 110; rec.real = performance.now.bind(performance); performance.now = () => quieto; rec.congelado = true; }
      return r;
    };
  }
  const V = globalThis.__numinia.view, c = V.camera;
  const lazo = () => { if (!rec.grabando) return; const e = V.efectosEstado(); rec.marcasMax = Math.max(rec.marcasMax, e.marcas); rec.muestras.push({ t: performance.now(), marcas: e.marcas, sac: e.sacudida, p: c.position.toArray() }); requestAnimationFrame(lazo); };
  requestAnimationFrame(lazo);
  globalThis.__efx = rec;
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await a.waitForFunction(() => globalThis.__numinia.lucha.activo() && globalThis.__numinia.lucha.criaturas().length > 0, null, { timeout: 15000 });
  await a.waitForFunction(() => globalThis.__numinia.view.efectosEstado().cargado, null, { timeout: 15000 });
  nota("0 the effects code loaded by itself once fighting was heard of", await a.evaluate(() => globalThis.__numinia.view.efectosEstado()));
  await sleep(1500);   // let the arrival settle (camera, ground)
  await a.evaluate(GRABAR);
  const cercaDelMuneco = () => a.evaluate(() => { const c = globalThis.__numinia.lucha.criaturas()[0], yo = globalThis.__numinia.view.camera; return { c: { x: c.x, z: c.z, bx0: c.bx0, bx1: c.bx1, bz0: c.bz0, bz1: c.bz1, by0: c.by0, by1: c.by1 }, cam: yo.position.toArray() }; });
  const dummy = await cercaDelMuneco();
  const yoPos = await a.evaluate(() => globalThis.__numinia.view.here?.() ?? null);

  // 1) a plain blow: one normal mark on the dummy's box, no shake
  await a.evaluate(() => { globalThis.__efx.llamadas.length = 0; globalThis.__efx.marcasMax = 0; globalThis.__efx.congelar = true; });
  const antes = Date.now();
  const resGolpe = await a.evaluate(() => globalThis.__numinia.lucha.golpear());
  nota("1a blow sent", { resGolpe, yo: yoPos });
  await a.waitForFunction(() => globalThis.__efx.llamadas.some((l) => l.f === "marcaGolpe"), null, { timeout: 8000 }).catch(async (e) => {
    const d = await a.evaluate(() => ({ aviso: globalThis.__numinia.lucha.aviso(), cam: globalThis.__numinia.view.camera.position.toArray(), claves: Object.keys(globalThis.__numinia), criaturas: globalThis.__numinia.lucha.criaturas().map((c) => ({ key: c.key, x: c.x, y: c.y, z: c.z, modo: c.modo, radio: c.radio, entrena: c.entrena })), llamadas: globalThis.__efx.llamadas }));
    throw new Error(`no mark after the blow: ${JSON.stringify(d)} (${e.message})`);
  });
  const r1 = await a.evaluate(() => ({ llamadas: globalThis.__efx.llamadas, congelado: !!globalThis.__efx.congelado }));
  const marcas = r1.llamadas.filter((l) => l.f === "marcaGolpe"), m = marcas[0];
  const [p, fuerza] = [m.a[0], m.a[1] ?? "normal"], c = dummy.c;
  nota("1 a plain blow: one normal mark on the dummy's box, no shake", { marcas: marcas.length, fuerza, punto: p, caja: c, sacudidas: r1.llamadas.filter((l) => l.f === "sacudir").length });
  if (marcas.length !== 1 || fuerza !== "normal") throw new Error(`expected one normal mark: ${JSON.stringify(marcas)}`);
  if (!(p.x >= c.bx0 - 1e-3 && p.x <= c.bx1 + 1e-3 && p.z >= c.bz0 - 1e-3 && p.z <= c.bz1 + 1e-3 && p.y > c.by0 && p.y < c.by1)) throw new Error(`mark ${JSON.stringify(p)} is not on the box ${JSON.stringify(c)}`);
  if (r1.llamadas.some((l) => l.f === "sacudir")) throw new Error("a plain blow shook the view");
  if (!r1.congelado) throw new Error("the clock was not frozen on the mark (no screenshot)");
  // 5) the picture mid-mark: the page clock stands at +110 ms of the mark, so one frame is drawn with the mark whole
  await sleep(1200);
  const mid = await a.evaluate(() => ({ marcas: globalThis.__numinia.view.efectosEstado().marcas }));
  if (SHOT) await a.screenshot({ path: SHOT });
  nota("5 picture mid-mark", { archivo: SHOT || "(EFX_SHOT not set)", marcasVivasEnLaFoto: mid.marcas });
  if (mid.marcas < 1) throw new Error("no mark alive in the frozen frame");
  await a.evaluate(() => { performance.now = globalThis.__efx.real; globalThis.__efx.congelar = false; });
  await a.waitForFunction(() => globalThis.__numinia.view.efectosEstado().marcas === 0, null, { timeout: 4000 });
  const construidas = await a.evaluate(() => globalThis.__numinia.view.efectosEstado().construidas);
  nota("1b the mark ended; the pool built", { construidas });
  if (construidas < 1 || construidas > 8) throw new Error(`pool ${construidas}`);

  // 2) the four shake sizes move the world camera a little and give it back exactly; the HUD does not move.
  //    Software GL draws a frame every second or so, which would miss a 0.18 s shake: so the page clock is held and the frames are drawn BY HAND
  //    (`view.draw`) at 20 ms steps of the shake's own time, and the camera is read after each one. Deterministic, and every phase is seen.
  const hudCaja = () => a.evaluate(() => { const r = (document.getElementById("habilidades") ?? document.getElementById("hud-personaje") ?? document.body).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  const hud0 = await hudCaja();
  for (const tam of ["pequena", "mediana", "grande", "continua"]) {
    const dur = { pequena: 180, mediana: 300, grande: 460, continua: 2200 }[tam];
    const r = await a.evaluate(({ tam, dur }) => {
      const V = globalThis.__numinia.view, real = performance.now.bind(performance), base = real();
      let T = base; performance.now = () => T;
      try {
        V.draw(0.02);                                              // the rest pose, at the held clock
        const reposo = V.camera.position.toArray(), q0 = V.camera.quaternion.toArray();
        V.efectos.sacudir(tam);
        let maxD = 0, maxX = 0, maxY = 0, maxRoll = 0, cuadros = 0;
        const ejeX = [1, 0, 0];
        for (let ms = 20; ms < dur; ms += 20) {
          T = base + ms; V.draw(0.02); cuadros++;
          const p = V.camera.position.toArray(), q = V.camera.quaternion.toArray();
          const d = [p[0] - reposo[0], p[1] - reposo[1], p[2] - reposo[2]];
          maxD = Math.max(maxD, Math.hypot(...d)); maxY = Math.max(maxY, Math.abs(d[1]));
          maxX = Math.max(maxX, Math.hypot(d[0], d[2]));
          maxRoll = Math.max(maxRoll, 2 * Math.acos(Math.min(1, Math.abs(q[0] * q0[0] + q[1] * q0[1] + q[2] * q0[2] + q[3] * q0[3]))));
        }
        T = base + dur + 40; V.draw(0.02);                         // after its time: untouched
        const fin = V.camera.position.toArray(), qf = V.camera.quaternion.toArray();
        return { cuadros, maxD, maxY, maxX, maxRoll, finM: Math.hypot(fin[0] - reposo[0], fin[1] - reposo[1], fin[2] - reposo[2]), finQ: Math.hypot(qf[0] - q0[0], qf[1] - q0[1], qf[2] - q0[2], qf[3] - q0[3]), sigue: V.efectosEstado().sacudida };
      } finally { performance.now = real; }
    }, { tam, dur });
    const hudN = await hudCaja();
    nota(`2 shake ${tam}`, { ...r, hud: hudN });
    if (r.maxD > 0.25) throw new Error(`${tam}: moved the camera ${r.maxD} m`);
    if (r.maxD < 0.001) throw new Error(`${tam}: the camera never moved (${r.maxD} m)`);
    if (r.finM > 1e-6 || r.finQ > 1e-6) throw new Error(`${tam}: the camera did not come back (${r.finM} m, ${r.finQ})`);
    if (r.sigue !== null) throw new Error(`${tam}: the shake did not end`);
    if (JSON.stringify(hudN) !== JSON.stringify(hud0)) throw new Error(`${tam}: the HUD moved ${JSON.stringify(hud0)} → ${JSON.stringify(hudN)}`);
    if (r.maxRoll < 0.003 || r.maxRoll > 0.08) throw new Error(`${tam}: the view must tilt a little (${r.maxRoll} rad, seen on screen as a shake): ${JSON.stringify(r)}`);
    if (tam === "pequena" && r.maxX > 0.5 * r.maxY + 0.02) throw new Error(`pequena must be mostly vertical: ${JSON.stringify(r)}`);
  }

  // 3) an ability (`lucha.habilidad("corte-breve")`, the key 1 of the HUD) is a strong blow: strong mark + small shake (my view)
  await sleep(1200);
  await a.evaluate(() => { globalThis.__efx.llamadas.length = 0; });
  await a.evaluate(() => globalThis.__numinia.lucha.habilidad("corte-breve"));
  await a.waitForFunction(() => globalThis.__efx.llamadas.some((l) => l.f === "marcaGolpe"), null, { timeout: 8000 });
  await sleep(300);
  const r3 = await a.evaluate(() => globalThis.__efx.llamadas);
  nota("3 an ability (Corte Breve)", { llamadas: r3.map((l) => `${l.f} ${JSON.stringify(l.a[1] ?? l.a[0])}`) });
  if (!r3.some((l) => l.f === "marcaGolpe" && l.a[1] === "fuerte")) throw new Error(`no strong mark: ${JSON.stringify(r3)}`);
  if (!r3.some((l) => l.f === "sacudir" && l.a[0] === "pequena")) throw new Error(`no small shake: ${JSON.stringify(r3)}`);
  await a.evaluate(() => { globalThis.__efx.grabando = false; });

  // 4) «reduce motion» (the system preference): the mark stays (only a fade), the shake never plays
  await ctx.close();   // one page at a time: two under software GL starve each other
  const ctxR = await browser.newContext({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const b = await ctxR.newPage();
  b.on("pageerror", (e) => errors.push(String(e)));
  await b.goto(BASE);
  await b.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  await b.waitForFunction(() => globalThis.__numinia.lucha.activo() && globalThis.__numinia.lucha.criaturas().length > 0, null, { timeout: 15000 });
  await b.waitForFunction(() => globalThis.__numinia.view.efectosEstado().cargado, null, { timeout: 15000 });
  await sleep(1500);
  await b.evaluate(GRABAR);
  for (const tam of ["pequena", "mediana", "grande", "continua"]) await b.evaluate((tam) => globalThis.__numinia.view.efectos.sacudir(tam), tam);
  await b.evaluate(() => globalThis.__numinia.lucha.golpear());
  await b.waitForFunction(() => globalThis.__efx.llamadas.some((l) => l.f === "marcaGolpe"), null, { timeout: 8000 });
  // the camera: frames drawn by hand at the held clock over the length of the longest shake; it never leaves its rest pose
  const r4 = await b.evaluate(() => {
    const V = globalThis.__numinia.view, real = performance.now.bind(performance), base = real();
    let T = base; performance.now = () => T;
    try {
      V.draw(0.02); const reposo = V.camera.position.toArray(); let maxD = 0;
      for (let ms = 20; ms < 2300; ms += 20) { T = base + ms; V.draw(0.02); const p = V.camera.position.toArray(); maxD = Math.max(maxD, Math.hypot(p[0] - reposo[0], p[1] - reposo[1], p[2] - reposo[2])); }
      return { maxD, marcasMax: globalThis.__efx.marcasMax, sacTras: globalThis.__efx.sacTras, llamadasSacudir: globalThis.__efx.llamadas.filter((l) => l.f === "sacudir").length };
    } finally { performance.now = real; }
  });
  nota("4 reduce motion: the mark shows, no shake", r4);
  if (r4.sacTras.some((x) => x !== null) || r4.maxD > 1e-9) throw new Error(`reduce motion: the view shook (${JSON.stringify(r4)})`);
  if (r4.llamadasSacudir !== 4) throw new Error(`the four shakes were not even asked: ${JSON.stringify(r4)}`);
  if (r4.marcasMax < 1) throw new Error("reduce motion: the mark did not show at all");
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").slice(-12);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

// e2e leg (EFX4): an explosion in four beats, fired from the cable, in a real page. Starts its OWN server and page (ports E2E_SERVER_PORT /
// E2E_VITE_PORT, default 9790 / 9791) on a throwaway world: the player appears next to two buttons wired by the cable (`explota`): one blows a
// point 4 m away on the ground, the other a point 70 m away (out of the 40 m the server tells). Then:
//  0) cold: before the first blast the drawing code is not loaded and nothing is built.
//  1) pressing the near button makes the page ask the view for ONE explosion at that point (ground, size 1), the drawing code loads by itself,
//     the view shakes «mediana» (the page is near), and the page clock held, frames drawn BY HAND at +40, +400, +1200 and +1600 ms
//     show the explosion alive until the fade ends (1.5 s) and gone after it; the camera comes back exactly.
//  2) the far button: the server tells nobody near, so the page is never asked (no call, nothing built beyond the first one).
//  3) a second page with «reduce motion»: the explosion shows (one fade) but the view never shakes, and it is over in well under 1 s.
//  4) ONE picture mid-fireball (EXP_SHOT=<file>), the clock held at +500 ms.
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
const SHOT = process.env.EXP_SHOT ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9790), VP = Number(process.env.E2E_VITE_PORT ?? 9791);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-explosion-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 21, z: 12, radio: 1 } }, null, 2));
writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({
  disparadores: [
    { id: "cerca", nombre: "Near blast", tipo: "boton", x: 21, z: 11, frase: "E: pulsar", cooldown: 2, receptores: [{ accion: "explota", x: 21, y: 0, z: 8, sitio: "suelo", tamano: 1 }] },
    { id: "lejos", nombre: "Far blast", tipo: "boton", x: 22, z: 11, frase: "E: pulsar", cooldown: 2, receptores: [{ accion: "explota", x: 21, y: 0, z: -58, sitio: "suelo", tamano: 1 }] },
  ],
}));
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

/** In the page, BEFORE anything is pressed: records every call to the view's explosion and shake; on an explosion it holds the page clock at that instant. */
const GRABAR = () => {
  const E = globalThis.__numinia.view.efectos, rec = { llamadas: [], base: 0, real: performance.now.bind(performance) };
  for (const f of ["explosion", "sacudir"]) {
    const orig = E[f].bind(E);
    E[f] = (...a) => {
      rec.llamadas.push({ f, a: JSON.parse(JSON.stringify(a)) });
      if (f === "explosion" && rec.sujetar) { rec.base = performance.now(); performance.now = () => rec.base; }
      return orig(...a);
    };
  }
  globalThis.__exp = rec;
};
/** Draws frames BY HAND at the held clock `base + ms` and reads what is alive; the camera is read after each frame. */
const MUESTRA = (ms) => {
  const V = globalThis.__numinia.view, rec = globalThis.__exp;
  performance.now = () => rec.base + ms; V.draw(0.02);
  const e = V.efectosEstado().explosiones, p = V.camera.position.toArray();
  return { ms, vivas: e.vivas, construidas: e.construidas, cam: p };
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  await sleep(1500);
  const frio = await a.evaluate(() => globalThis.__numinia.view.efectosEstado().explosiones);
  nota("0 cold: nothing loaded, nothing built before the first blast", frio);
  if (frio.cargado || frio.construidas !== 0 || frio.vivas !== 0) throw new Error(`not cold: ${JSON.stringify(frio)}`);
  await a.evaluate(GRABAR);

  // 1) the near button
  await a.evaluate(() => { globalThis.__exp.sujetar = true; });
  const reposo = await a.evaluate(() => { globalThis.__numinia.view.draw(0.02); return globalThis.__numinia.view.camera.position.toArray(); });
  const res = await a.evaluate(() => globalThis.__numinia.disparadores.pulsar("cerca"));
  if (!res.ok) throw new Error(`pulsar rejected: ${JSON.stringify(res)}`);
  await a.waitForFunction(() => globalThis.__exp.llamadas.some((l) => l.f === "explosion"), null, { timeout: 15000 });
  await a.waitForFunction(() => globalThis.__numinia.view.efectosEstado().explosiones.vivas >= 1, null, { timeout: 30000 });
  const llam = await a.evaluate(() => globalThis.__exp.llamadas);
  const ex = llam.filter((l) => l.f === "explosion");
  nota("1 the page was asked for ONE explosion at the cable's point", { explosiones: ex.map((l) => l.a), sacudidas: llam.filter((l) => l.f === "sacudir").map((l) => l.a[0]) });
  if (ex.length !== 1) throw new Error(`expected one explosion, got ${ex.length}`);
  const [p, sitio, tam] = ex[0].a;
  if (Math.abs(p.x - 21) > 1e-6 || Math.abs(p.z - 8) > 1e-6 || sitio !== "suelo" || tam !== 1) throw new Error(`wrong request ${JSON.stringify(ex[0].a)}`);
  const sac = await a.evaluate(() => globalThis.__numinia.view.efectosEstado().sacudida);   // the clock is held: the shake EFX2 plays now (the explosion asks it inside the view)
  nota("1a the view shakes «mediana» for a person near", { sacudida: sac });
  if (sac !== "mediana") throw new Error(`expected the «mediana» shake for a person near, got ${JSON.stringify(sac)}`);
  const pasos = [];
  for (const ms of [40, 400, 500, 1200, 1600]) {
    if (ms === 500 && SHOT) { await a.evaluate(MUESTRA, ms); await a.screenshot({ path: SHOT }); }
    pasos.push(await a.evaluate(MUESTRA, ms));
  }
  nota("1b alive at +40, +400, +500, +1200 ms; gone after the fade", { pasos: pasos.map((x) => ({ ms: x.ms, vivas: x.vivas, construidas: x.construidas })) });
  const vivasEn = Object.fromEntries(pasos.map((x) => [x.ms, x.vivas]));
  if (!(vivasEn[40] >= 1 && vivasEn[400] >= 1 && vivasEn[1200] >= 1)) throw new Error(`not alive through the beats ${JSON.stringify(vivasEn)}`);
  if (vivasEn[1600] !== 0) throw new Error(`still alive after the fade ${JSON.stringify(vivasEn)}`);
  const fin = await a.evaluate(() => { performance.now = globalThis.__exp.real; globalThis.__exp.sujetar = false; return null; });
  await sleep(800);
  const reposoFin = await a.evaluate(() => { globalThis.__numinia.view.draw(0.02); return globalThis.__numinia.view.camera.position.toArray(); });
  const dc = Math.hypot(...reposoFin.map((v, i) => v - reposo[i]));
  nota("1c the camera is back where it was", { dc, fin });
  if (dc > 0.05) throw new Error(`camera did not come back (${dc} m)`);

  // 2) the far button: told to nobody near
  await sleep(2200);
  const antes = (await a.evaluate(() => globalThis.__exp.llamadas.filter((l) => l.f === "explosion").length));
  const res2 = await a.evaluate(() => globalThis.__numinia.disparadores.pulsar("lejos"));
  if (!res2.ok) throw new Error(`pulsar far rejected: ${JSON.stringify(res2)}`);
  await sleep(2500);
  const despues = await a.evaluate(() => ({ n: globalThis.__exp.llamadas.filter((l) => l.f === "explosion").length, e: globalThis.__numinia.view.efectosEstado().explosiones }));
  nota("2 the far blast was not told to this page", { antes, despues });
  if (despues.n !== antes) throw new Error(`a far blast reached the page: ${JSON.stringify(despues)}`);
  await ctx.close();

  // 3) «reduce motion»
  const ctxR = await browser.newContext({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
  const b = await ctxR.newPage();
  b.on("pageerror", (e) => errors.push(String(e)));
  await b.goto(BASE);
  await b.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  await sleep(1500);
  await b.evaluate(GRABAR);
  await b.evaluate(() => { globalThis.__exp.sujetar = true; });
  const r3 = await b.evaluate(() => globalThis.__numinia.disparadores.pulsar("cerca"));
  if (!r3.ok) throw new Error(`pulsar rejected (reduce): ${JSON.stringify(r3)}`);
  await b.waitForFunction(() => globalThis.__numinia.view.efectosEstado().explosiones.vivas >= 1, null, { timeout: 30000 });
  const m = [];
  for (const ms of [100, 400, 800]) m.push(await b.evaluate(MUESTRA, ms));
  const sacR = await b.evaluate(() => globalThis.__numinia.view.efectosEstado().sacudida);
  nota("3 reduce motion: the explosion shows, only fading, and no shake", { m: m.map((x) => ({ ms: x.ms, vivas: x.vivas, cam: x.cam })), sacudida: sacR });
  if (m[0].vivas < 1) throw new Error("reduce motion: nothing shown");
  if (m[2].vivas !== 0) throw new Error(`reduce motion: still alive at 800 ms ${JSON.stringify(m)}`);
  if (sacR !== null) throw new Error(`reduce motion: the view shook (${sacR})`);
  if (m.some((x) => Math.hypot(...x.cam.map((v, i) => v - m[0].cam[i])) > 1e-6)) throw new Error("reduce motion: the camera moved");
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

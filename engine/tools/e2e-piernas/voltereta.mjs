// e2e leg (DSH1): the roll and the dash, in the page. Starts its OWN server and page (E2E_VOLTERETA_SERVER_PORT / E2E_VOLTERETA_VITE_PORT, default 9930 / 9931)
// on a throwaway world: entorno/voltereta.json switches the roll on. Judges (distances, never speeds over the wall clock):
//   1. the «Roll» action is offered and the help line names the dash (T);
//   2. X moves the avatar about 3 m along the ground (the floor height does not change) and the view is told to play the roll move (`view.movimiento`);
//   3. a second X at once does nothing (recharging); after the wait it rolls again;
//   4. T still dashes about 6 m.
//   5. (DSH3) the roll is drawn ahead of the server's push and hands over without a jump: sampled every frame, the drawn body is at most one snapshot step
//      (0.75 m) behind the true one, never moves faster than 14 m/s between two draws, and ends on it; the roll move starts once (the server's echo does not restart it);
//   6. (DSH3) the dash fades the drawn body (a material twin below 1 while it dashes) and puts the file's own materials back after (compile counts are printed);
// Env: SHOTS=<folder> takes one screenshot a moment after the first roll starts; the flag --sin-fundido runs the dash without the body fade (to compare compiles); CHROME. Prints JSON; exit 0 only if right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { cerrar, crearArrancar, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_VOLTERETA_SERVER_PORT ?? 9930), VP = Number(process.env.E2E_VOLTERETA_VITE_PORT ?? 9931);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-voltereta-"));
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
const errors = [], fallos = [], out = { errors, fallos };
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => errors.push(String(e)));
  pg.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await pg.goto(BASE);
  await pg.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
  await pg.waitForFunction(() => globalThis.__numinia.session.features.stateOf("voltereta").size > 0, null, { timeout: 15000 });
  await sleep(800);
  await pg.mouse.click(450, 320);
  const yo = () => pg.evaluate(() => { const p = globalThis.__numinia.session.selfPosition(1); return { x: p.x, y: p.y, z: p.z }; });
  await pg.evaluate(() => { const v = globalThis.__numinia.view; globalThis.__movs = []; const o = v.movimiento?.bind(v); v.movimiento = (q, m) => { globalThis.__movs.push([q, m?.id ?? null]); (globalThis.__clipsMov ??= []).push(m?.clips?.join() ?? null); return o ? o(q, m) : false; }; });
  const ayuda = await pg.evaluate(() => document.getElementById("help")?.textContent ?? "");
  afirma(/T: dash/.test(ayuda), "the help line names the dash", ayuda);
  const acciones = await pg.evaluate(() => globalThis.__numinia.session.features.actions?.().map((a) => a.id) ?? []);
  out.acciones = acciones;
  await pg.evaluate(() => { // DSH3: a sampler every frame: true body, drawn body, how many twin materials are on the avatar and the lowest opacity among them
    const n = globalThis.__numinia; globalThis.__muestras = []; globalThis.__muestrear = true;
    const paso = () => {
      if (!globalThis.__muestrear) return;
      const p = n.session.selfPosition(1), l = n.view.avatares().lista.find((x) => x.id === "yo");
      let gemelos = 0, minOp = 1;
      n.view.scene.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.name?.endsWith("~fundido")) { gemelos++; minOp = Math.min(minOp, m.opacity); } });
      globalThis.__muestras.push({ t: performance.now(), rx: p.x, rz: p.z, dx: l?.x ?? NaN, dz: l?.z ?? NaN, gemelos, minOp });
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
  if (process.argv.includes("--sin-fundido")) await pg.evaluate(() => { globalThis.__numinia.view.cuerpoOpaco = () => {}; }); // A/B: the same dash without the fade, to tell its compiles from the trail's
  await sleep(2500); // the twin materials are made and compiled ahead (about 2 s after the first frame)
  const antesProg = await pg.evaluate(() => ({ programas: globalThis.__numinia.view.programas(), tardias: globalThis.__numinia.view.compiles().tardias }));
  const a = await yo();
  await pg.evaluate(() => { globalThis.__muestras.length = 0; globalThis.__tRodar = performance.now(); });
  await pg.keyboard.press("KeyX");
  if (process.env.SHOTS) { // ROD1: a burst of shots mid-roll (software GL is slow: the real time since the press is printed with each)
    mkdirSync(process.env.SHOTS, { recursive: true });
    await sleep(100);
    out.fotos = []; // a burst: each shot is slow, so it covers the first ~0.7 s; the time since the press goes with every one
    for (let i = 0; i < 6; i++) { await pg.screenshot({ path: join(process.env.SHOTS, `voltereta-${i + 1}.png`) }); out.fotos.push(Math.round(await pg.evaluate(() => performance.now() - globalThis.__tRodar))); }
  } else await sleep(350);
  await sleep(2200);
  const b = await yo();
  const m1 = Math.hypot(b.x - a.x, b.z - a.z);
  afirma(m1 > 2.4 && m1 < 3.6, "X rolls about 3 m", r2(m1));
  afirma(Math.abs(b.y - a.y) < 0.05, "stays on the ground", [a.y, b.y]);
  const movs = await pg.evaluate(() => globalThis.__movs);
  afirma(movs.some(([, id]) => id === "voltereta"), "the view was told to play the roll move", movs);
  { // ROD1: the move names the hand-made clip, not «rodar», and the avatar has it (its length is the time the body is held)
    const clips = await pg.evaluate(() => globalThis.__clipsMov);
    afirma(clips.includes("voltereta") && !clips.includes("rodar"), "the roll plays its own clip", clips);
    out.clip = { jugados: clips };
  }
  const rodar = await pg.evaluate(() => globalThis.__muestras.slice());
  { // judge 5: the drawn body against the true one along the roll (whatever way the camera faces: distances from where the roll began)
    const ms = rodar.filter((m) => Number.isFinite(m.dx)), o = ms[0];
    const rd = (m) => Math.hypot(m.rx - o.rx, m.rz - o.rz), dd = (m) => Math.hypot(m.dx - o.rx, m.dz - o.rz);
    // Two measuring rules (FLK1), each from a failure seen 1 run in 3 under load:
    //  · SPEED over a window of at least 50 ms, never between two neighbouring samples: the sampler's own callback runs a few ms early or late inside the frame
    //    (neighbouring stamps were 3-13 ms apart on a 16.7 ms cadence), so a 0.15 m step looked like 17 m/s; the errors cancel over three or more frames. A real jump of
    //    0.75 m still reads 15 m/s over the window.
    //  · BEHIND the true body: the true (predicted) body can jump a whole round trip of push in ONE frame when the server's answer is late (1.8 m seen under load); the
    //    drawn body then follows at 12 m/s by design, so it is further than 0.75 m behind for a few frames. Frames within 200 ms of such a jump (> 0.75 m in one sample) are
    //    not counted as behind, and are reported (`saltosReales`); 200 ms later the drawn body must be back within 0.75 m (the follow speed needs ~100 ms for 1.1 m).
    let atras = 0, salto = 0, adelante = 0, previo = NaN, saltosReales = 0, ultimoSalto = -1e9;
    const dist = []; // the samples where the avatar was redrawn: [t, drawn distance]
    for (const [i, m] of ms.entries()) {
      if (i > 0 && rd(m) - rd(ms[i - 1]) > 0.75) { saltosReales++; ultimoSalto = m.t; }
      if (dd(m) < rd(m) - 0.75 && m.t - ultimoSalto > 200) { atras++; (out.atrasMuestras ??= []).push(ms.slice(Math.max(0, i - 3), i + 2).map((q) => [Math.round(q.t - ms[0].t), r2(rd(q)), r2(dd(q))])); }
      adelante = Math.max(adelante, dd(m) - rd(m));
      if (dd(m) === previo) continue; /* no draw since the last sample: the avatar did not move */
      previo = dd(m); dist.push([m.t, dd(m)]);
    }
    for (let i = 1, k = 0; i < dist.length; i++) {
      while (k < i - 1 && dist[i][0] - dist[k + 1][0] >= 50) k++;
      if (dist[i][0] - dist[k][0] < 50) continue;
      const v = Math.abs(dist[i][1] - dist[k][1]) / ((dist[i][0] - dist[k][0]) / 1000);
      if (v > salto) { salto = v; out.peorSalto = [Math.round(dist[k][0] - ms[0].t), Math.round(dist[i][0] - ms[0].t), r2(dist[k][1]), r2(dist[i][1])]; }
    }
    const ult = ms[ms.length - 1];
    out.rodar = { cuadros: ms.length, recorrido: r2(rd(ult)), atras, velocidadMax: r2(salto), adelantoMax: r2(adelante), saltosReales, finDibujadoMenosReal: r2(Math.abs(dd(ult) - rd(ult))) };
    afirma(ms.length > 20 && rd(ult) > 2.4, "the sampler saw the roll", out.rodar); afirma(atras === 0, "the drawn body is never more than one snapshot step behind the true one", atras);
    afirma(salto < 14, "no jump of the drawn body (m/s over a window of at least 50 ms; the push itself is 7.5 m/s)", r2(salto)); afirma(Math.abs(dd(ult) - rd(ult)) < 0.05, "the drawn body ends on the true one", out.rodar);
  }
  // a second press right after the first: recharging (the first already finished above: wait is 1.5 s, so press twice quickly now)
  await pg.keyboard.press("KeyX"); await pg.keyboard.press("KeyX");
  await sleep(2500);
  const c = await yo();
  const m2 = Math.hypot(c.x - b.x, c.z - b.z);
  afirma(m2 > 2.4 && m2 < 3.6, "two quick presses roll once, not twice", r2(m2));
  afirma(movs.filter(([, id]) => id === "voltereta").length === 1, "the roll move starts once (the echo does not restart it)", movs);
  await pg.evaluate(() => { globalThis.__muestras.length = 0; });
  await pg.keyboard.press("KeyT");
  if (process.env.SHOTS) { await sleep(110); await pg.screenshot({ path: join(process.env.SHOTS, "impulso-parpadeo.png") }); await sleep(1400); } else await sleep(1500);
  const d = await yo();
  const m3 = Math.hypot(d.x - c.x, d.z - c.z);
  afirma(m3 > 4.5 && m3 < 6.5, "T still dashes about 6 m", r2(m3));
  const dash = await pg.evaluate(() => globalThis.__muestras.slice());
  const despuesProg = await pg.evaluate(() => ({ programas: globalThis.__numinia.view.programas(), tardias: globalThis.__numinia.view.compiles().tardias }));
  const minOp = Math.min(1, ...dash.map((m) => m.minOp)), conGemelos = dash.filter((m) => m.gemelos > 0).length, ultimo = dash[dash.length - 1];
  out.fundido = { cuadros: dash.length, cuadrosConGemelos: conGemelos, opacidadMinima: r2(minOp), gemelosAlFinal: ultimo?.gemelos, antesProg, despuesProg };
  afirma(minOp < 0.5 && conGemelos > 3, "the dash fades the drawn body", out.fundido);
  afirma(ultimo?.gemelos === 0, "the file's own materials are back after the dash", ultimo);
  // (late compiles around the first dash are mostly the trail's own two meshes: printed, not judged; the flag --sin-fundido gives the same dash without the fade to compare)
  out.metros = { rodar: r2(m1), rodarDosVeces: r2(m2), impulso: r2(m3) };
  afirma(errors.length === 0, "no page errors", errors.slice(0, 3));
  ok = fallos.length === 0;
} catch (e) { out.excepcion = String(e?.stack ?? e).slice(0, 600); }
finally {
  await browser.close().catch(() => {});
  cerrar(procs);
}
console.log(JSON.stringify({ ok, ...out }, null, 1));
process.exit(ok ? 0 : 1);

// banco-grafico: what a world costs to DRAW, on fixed scenes, in a headless Chromium with software GL (no graphics card).
//   node tools/banco-grafico.mjs [escena-nivel …]   e.g. plaza-alto; none = all eight
//   --guardar            write the measured scenes into the base (tools/banco-grafico-base.json)
//   --base FILE          compare with another base · --salida FILE  the JSON of this run (default .run/banco-grafico.json)
//   --sin-construir      reuse dist/plaza
//   --fotos DIR          a screenshot of every point and side · --reparto  who spends the calls (mesh and pass)
// Not in the no-argument run while points are still over (A11-M1): `node tools/banco-grafico.mjs zonas-alto zonas-movil`.
// The `zonas-*` scenes walk the dense places of the qa-range world and fail above TOPE_DENSO (80) calls.
//   --sabotaje mallas    adds 100 loose meshes to the scene (must go red) · --sabotaje sin-precompilar (must go red)
// Exit 0 = nothing worse than the base beyond the margin (banco-grafico-comparar.mjs); 1 = worse; 2 = could not measure.
// Env: BANCO_PORT (default 9870), CHROME, PW_CORE. Not a gate of `npm run gates`. No GPU time is measured.
// Run by hand (`npm run banco:grafico`) or as a slow leg (tools/e2e-piernas/banco-grafico.mjs).
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { resolveChrome } from "./e2e-chrome.mjs";
import { comparar, sobreTope, TOPE_DENSO, SCHEMA } from "./banco-grafico-comparar.mjs";

const { values: opt, positionals } = parseArgs({ allowPositionals: true, options: {
  guardar: { type: "boolean" }, base: { type: "string" }, salida: { type: "string" }, "sin-construir": { type: "boolean" }, sabotaje: { type: "string" }, fotos: { type: "string" }, reparto: { type: "boolean" },
} });
const REPO = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.BANCO_PORT ?? 9870);
const BASE_F = resolve(opt.base ?? join(REPO, "tools/banco-grafico-base.json"));
const SALIDA = resolve(opt.salida ?? join(REPO, ".run/banco-grafico.json"));
const morir = (m) => { console.error(`banco-grafico: ${m}`); process.exit(2); };
if (opt.sabotaje && !["mallas", "sin-precompilar"].includes(opt.sabotaje)) morir("--sabotaje wants mallas or sin-precompilar");
if (opt.sabotaje && opt.guardar) morir("a sabotaged run is never a base");

// the fixed scenes: a NEW world each run, so nothing somebody built changes the numbers
const ESCENAS = {
  plaza: {},
  cincuenta: { gente: 50 },
  galeria: { plantilla: "art-gallery" },
  modelos: { plantilla: "tabletop-rpg-room" },
  // the districts of the qa-range world (tools/plantilla-qa-range.mjs SECCIONES): where the eye is put, one by one
  zonas: { plantilla: "qa-range", sitios: { plaza: [0, 2], movimiento: [-50, 0], vista: [0, -46], pantallas: [48, 0], juegos: [0, 60], cosas: [-60, 64], vuelo: [56, -56] } },
};
const NIVELES = {
  alto: { nivel: "A", contexto: { viewport: { width: 1280, height: 720 } } },
  movil: { nivel: "C", contexto: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
};
const pedidas = positionals.length ? positionals : Object.keys(ESCENAS).filter((e) => !ESCENAS[e].sitios).flatMap((e) => Object.keys(NIVELES).map((n) => `${e}-${n}`));
for (const id of pedidas) { const [e, n] = id.split("-"); if (!ESCENAS[e] || !NIVELES[n]) morir(`unknown scene «${id}» (${Object.keys(ESCENAS).join("|")}-${Object.keys(NIVELES).join("|")})`); }

const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const { chromium } = createRequire(import.meta.url)(PW);
if (!opt["sin-construir"]) {
  const r = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "apps/plaza/vite.config.mjs"], { cwd: REPO, stdio: ["ignore", "ignore", "inherit"] });
  if (r.status !== 0) morir("the page did not build");
}
if (!existsSync(join(REPO, "dist/plaza/index.html"))) morir("no dist/plaza: run without --sin-construir");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The server compresses a file with brotli in the background after the first request (before that: gzip), so what a page
 * downloads depends on timing. Ask for every text file of the page until none of them comes as gzip. */
async function calentar() {
  let faltan = readdirSync(join(REPO, "dist/plaza"), { recursive: true }).map(String).filter((f) => /\.(js|css|html|wasm|json|svg)$/.test(f));
  for (let i = 0; i < 240 && faltan.length; i++) {
    const r = await Promise.all(faltan.map(async (f) => { const x = await fetch(`http://127.0.0.1:${PORT}/${f === "index.html" ? "" : f}`, { headers: { "accept-encoding": "br, gzip" } }); await x.arrayBuffer(); return x.headers.get("content-encoding") === "gzip" ? f : null; }));
    faltan = r.filter(Boolean);
    if (faltan.length) await sleep(500);
  }
  if (faltan.length) throw new Error(`still not compressed with brotli: ${faltan.slice(0, 3).join(", ")}`);
}

async function medir(browser, id) {
  const [escena, tier] = id.split("-"), e = ESCENAS[escena], t = NIVELES[tier];
  const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "banco-grafico-"));
  // only what the server needs of the environment: no key or world of whoever runs the bench
  const mundo = e.plantilla ? { MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_PLANTILLA: e.plantilla } : { DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones") };
  const env = { PATH: process.env.PATH, HOME: tmp, PORT: String(PORT), HOST: "127.0.0.1", WWW_DIR: join(REPO, "dist/plaza"), ...mundo };
  const server = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: REPO, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; server.stdout.on("data", (d) => { log += d; }); server.stderr.on("data", (d) => { log += d; });
  const salio = new Promise((ok) => server.once("exit", ok));
  const sockets = []; let ctx;
  try {
    let listo = false;
    for (let i = 0; i < 120 && !listo && server.exitCode === null; i++) { listo = await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false); if (!listo) await sleep(250); }
    if (!listo || server.exitCode !== null) throw new Error(`the server did not start: ${log.slice(-500)}`);
    if (e.gente) { // people who join and stand still: a walking crowd would give other numbers every run
      const { webSocketClient, encodeIdentityRequest, MSG } = await import("../packages/net/src/index.ts");
      for (let i = 0; i < e.gente; i++) {
        const s = webSocketClient(`ws://127.0.0.1:${PORT}`); await s.opened; sockets.push(s);
        s.onMessage((b) => { if (b[0] === MSG.WELCOME) s.send(encodeIdentityRequest(""), true); });
        await sleep(20);
      }
    }
    await calentar();
    ctx = await browser.newContext(t.contexto);
    await ctx.addInitScript(() => performance.setResourceTimingBufferSize(3000));
    const p = await ctx.newPage(), errores = [];
    p.on("pageerror", (x) => errores.push(String(x)));
    await p.goto(`http://127.0.0.1:${PORT}/?webgl2&nivel=${t.nivel}&server=ws://127.0.0.1:${PORT}`);
    const quieta = () => p.waitForFunction(() => { const n = globalThis.__numinia; return n?.informe.primerCuadroMs && n.view.compiles().cargaLista && n.view.shaders().enCola === 0 && !n.view.cargando(); }, null, { timeout: 150000, polling: 500 });
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 120000 });
    await quieta(); await sleep(6000); await quieta();
    if (opt.fotos) await p.evaluate(() => document.querySelector("#elegir-avatar-entrar")?.click()); // the entry chooser would cover the picture
    const nivel = await p.evaluate(() => globalThis.__numinia.view.entorno.nivel);
    if (nivel !== t.nivel) throw new Error(`the page draws tier ${nivel}, not ${t.nivel}`);
    const carga = await p.evaluate(() => {
      const hasta = globalThis.__numinia.informe.primerCuadroMs;
      const r = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")].filter((x) => x.responseEnd <= hasta);
      const c = globalThis.__numinia.view.compiles();
      return { bytesPrimerCuadro: r.reduce((s, x) => s + (x.encodedBodySize || 0), 0), tardiasCarga: c.tardias, cualesCarga: c.tardias ? c.recientes.slice(-c.tardias).map((x) => `${x.objeto} | ${x.material}`) : [] };
    });
    if (opt.sabotaje === "mallas") await p.evaluate(() => {
      const n = globalThis.__numinia, yo = n.session.selfPosition(1), sueltas = [];
      n.view.scene.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && o.material?.type === "MeshStandardMaterial" && !o.material.transparent && o.geometry?.attributes.position.count < 100) sueltas.push(o); });
      if (!sueltas.length) throw new Error("no mesh to copy");
      for (let i = 0; i < 100; i++) { const m = sueltas[0].clone(false); m.position.set(yo.x + (i % 10 - 5) * 0.4, 0.5 + Math.floor(i / 10) * 0.3, yo.z - 4); m.scale.setScalar(0.1); m.frustumCulled = false; m.matrixAutoUpdate = true; n.view.scene.add(m); }
    });
    // the route: look north, east, south and west from where one appears; each is a point of the report
    const puntos = [];
    if (opt.reparto) await p.evaluate(() => {
      const r = globalThis.__numinia.view.renderer, dibuja = r.render.bind(r), draw = r.backend.draw.bind(r.backend);
      let hondo = 0, ahora = null;
      globalThis.__reparto = { mapa: {}, n: 0 };
      r.render = (...args) => { if (!hondo++) ahora = {}; try { return dibuja(...args); } finally { if (!--hondo) { const n = Object.values(ahora).reduce((t, x) => t + x, 0); if (n > globalThis.__reparto.n) globalThis.__reparto = { mapa: ahora, n }; } } };
      r.backend.draw = (o, i) => {
        if (ahora) {
          const nombres = []; for (let x = o.object; x && !x.isScene; x = x.parent) if (x.name) nombres.unshift(x.name);
          const k = `${o.camera?.isOrthographicCamera ? "sombra" : "color"} ${nombres.slice(0, 3).join("/") || `${o.object.geometry?.type} ${o.object.matrixWorld.elements.slice(12, 15).map(Math.round)}`} [${o.material.name || o.material.type}]`;
          ahora[k] = (ahora[k] ?? 0) + 1;
        }
        return draw(o, i);
      };
    });
    for (const [sitio, xz] of Object.entries(e.sitios ?? { "": null })) {
      // the eye goes there: the page draws itself (and its camera) at that spot; the server still holds it at the arrival one
      if (xz) await p.evaluate(([x, z]) => { const s = globalThis.__numinia.session, de = (globalThis.__yo ??= s.selfPosition.bind(s)); s.selfPosition = (al) => ({ ...de(al), x, y: 0, z }); }, xz);
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      await p.evaluate((y) => globalThis.__numinia.view.cam.mirarHacia(y), yaw);
      await p.waitForFunction(() => globalThis.__numinia.view.cam.estado().quieta, null, { timeout: 150000, polling: 500 });
      await quieta(); await sleep(1500);
      // the heaviest of 40 frames: under a frame cap the counters read zero on the frames the page does not draw
      const m = await p.evaluate(() => new Promise((ok) => {
        let calls = 0, triangles = 0, quedan = 40;
        const uno = () => { const f = globalThis.__numinia.view.lastFrame(); calls = Math.max(calls, f.calls); triangles = Math.max(triangles, f.triangles); if (--quedan) requestAnimationFrame(uno); else ok({ calls, triangles }); };
        requestAnimationFrame(uno);
      }));
      if (!m.calls) throw new Error(`nothing drawn looking at yaw ${yaw}`);
      const grados = Math.round((yaw * 180) / Math.PI);
      if (opt.fotos) { mkdirSync(opt.fotos, { recursive: true }); await p.screenshot({ path: join(opt.fotos, `${id}-${sitio || "salida"}-${grados}.png`) }); }
      let reparto;
      if (opt.reparto) {
        await p.evaluate(() => { globalThis.__reparto.n = 0; globalThis.__numinia.view.cam.girar(0.002); });
        await sleep(1500);
        reparto = await p.evaluate(() => Object.entries(globalThis.__reparto.mapa).sort((x, y) => y[1] - x[1]));
      }
      puntos.push({ ...(sitio ? { sitio } : {}), ...(reparto ? { reparto } : {}), yaw: grados, llamadas: m.calls, triangulos: m.triangles });
    }
    }
    const memoria = await p.evaluate(() => { const v = globalThis.__numinia.view, i = v.renderer.info.memory; return { geometrias: i.geometries, texturas: i.textures, memoriaBytes: i.total, texturasBytes: i.texturesSize, programas: v.programas(), modelos: v.objects() }; });
    // environment and lights change live: no draw may link a material (a change of world is a new page load: see tardiasCarga)
    if (opt.sabotaje === "sin-precompilar") await p.evaluate(() => globalThis.__numinia.view.precompilarEntorno(false));
    const tardias = [], delNuevo = [];
    for (const c of e.sitios ? [] : ["tono", "niebla-no", "niebla-si", "cielo-color", "cielo-degradado", "cielo-atmosfera", "luz"]) {
      const antes = await p.evaluate((c) => {
        const v = globalThis.__numinia.view, n = v.compiles().tardias;
        if (c === "luz") { const yo = globalThis.__numinia.session.selfPosition(1); v.elementos.poner("banco", { tipo: "fuego", x: yo.x, y: 1, z: yo.z - 3, ancho: 1, largo: 1, alto: 1, tamano: 1, giro: 0, color: 0xef9f57, intensidad: 1 }); return n; }
        const d = { ...v.entorno.datos };
        if (c === "tono") d.tono = d.tono === "aces" ? "agx" : "aces";
        else if (c === "niebla-no") d.nieblaLejos = 0;
        else if (c === "niebla-si") { d.nieblaLejos = 180; d.nieblaCerca = 20; }
        else d.cielo = c.slice(6);
        v.entorno.aplicar(d);
        return n;
      }, c);
      await sleep(2500); await quieta();
      const nuevas = await p.evaluate((a) => { const x = globalThis.__numinia.view.compiles(), k = x.tardias - a; return k ? x.recientes.slice(-k).map((r) => `${r.objeto} | ${r.material}`) : []; }, antes);
      // the output pass is not the world's; the added fire's own programs are a new object's, listed apart
      for (const r of nuevas) if (!/^Output Color Transform/.test(r)) (r.startsWith("elemento:banco") ? delNuevo : tardias).push(`${c}: ${r}`);
    }
    if (errores.length) throw new Error(`page errors: ${errores.slice(0, 3).join(" · ")}`);
    return {
      llamadas: Math.max(...puntos.map((x) => x.llamadas)), triangulos: Math.max(...puntos.map((x) => x.triangulos)), ...memoria,
      ...carga, tardiasCambios: tardias.length, ...(tardias.length ? { cuales: tardias.slice(0, 12) } : {}), tardiasObjetoNuevo: delNuevo, puntos,
    };
  } finally {
    await ctx?.close().catch(() => {});
    for (const s of sockets) s.close();
    server.kill(); await salio; // by handle: only what this run started
    rmSync(tmp, { recursive: true, force: true });
  }
}

const libre = await fetch(`http://127.0.0.1:${PORT}/health`).then(() => false, () => true);
if (!libre) morir(`port ${PORT} is taken (BANCO_PORT=…)`);
const browser = await chromium.launch({ executablePath: resolveChrome(), args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const informe = { schema: SCHEMA, fecha: new Date().toISOString(), escenas: {} };
mkdirSync(dirname(SALIDA), { recursive: true });
try {
  for (const id of pedidas) {
    const t0 = Date.now();
    informe.escenas[id] = await medir(browser, id);
    writeFileSync(SALIDA, `${JSON.stringify(informe, null, 1)}\n`);
    const { puntos: todos, cuales, tardiasObjetoNuevo, ...r } = informe.escenas[id], puntos = todos.map(({ reparto, ...x }) => x);
    console.log(`${id} (${Math.round((Date.now() - t0) / 1000)} s) ${JSON.stringify(r)}\n  puntos ${JSON.stringify(puntos)}${cuales ? `\n  tardías: ${cuales.join(" ; ")}` : ""}`);
  }
} catch (x) { console.error(`banco-grafico: ${x.message}`); process.exitCode = 2; }
await browser.close();
if (!process.exitCode) {
  const guardada = existsSync(BASE_F) ? JSON.parse(readFileSync(BASE_F, "utf8")) : null;
  if (opt.guardar) {
    const nueva = { ...informe, escenas: { ...(guardada?.schema === SCHEMA ? guardada.escenas : {}), ...informe.escenas } };
    writeFileSync(BASE_F, `${JSON.stringify(nueva, null, 1)}\n`); console.log(`base guardada en ${BASE_F}`);
  } else if (!guardada) { console.error(`banco-grafico: no hay base (${BASE_F}): guárdala con --guardar`); process.exitCode = 2; }
  else {
    if (positionals.length) guardada.escenas = Object.fromEntries(Object.entries(guardada.escenas ?? {}).filter(([k]) => pedidas.includes(k)));
    const sinBase = pedidas.filter((id) => !guardada.escenas?.[id]);
    const fallos = [...comparar(guardada, informe), ...sinBase.map((id) => `${id}: sin base`)];
    console.log(fallos.length ? `ROJO, peor que la base:\n  ${fallos.join("\n  ")}` : "VERDE: nada peor que la base");
    process.exitCode = fallos.length ? 1 : 0;
  }
}
if (process.exitCode !== 2) {
  const pasados = sobreTope(informe, TOPE_DENSO);
  if (pasados.length) { console.log(`ROJO, por encima de ${TOPE_DENSO} llamadas:\n  ${pasados.join("\n  ")}`); process.exitCode = 1; }
}

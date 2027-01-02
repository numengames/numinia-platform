// e2e-lenta
// e2e leg A04-M3C (memory of avatars nobody wears, counted in a real page): every WebGL2 texture and buffer is counted by wrapping
// create/delete before the page runs. You wear your own default, then go through four other house VRM avatars three times, go back and
// wait past the release margin: the live counts must be within 5 % of the baseline. Then one released avatar is worn again (two pictures to
// compare: first time and after the release). Starts its OWN server (throwaway world) and vite.
// Env: CHROME, E2E_SERVER_PORT (9875), E2E_VITE_PORT (9876), SHOTS=<folder>, LIBERACION=off (the control: the avatar release is switched
// off in the served module, and the leg must then fail). Prints JSON; exit 0 only if all is right.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
const { chromium } = createRequire(import.meta.url)(process.env.PW_CORE ?? REPO + "/node_modules/playwright-core");
const SP = Number(process.env.E2E_SERVER_PORT ?? 9875), VP = Number(process.env.E2E_VITE_PORT ?? 9876), SHOTS = process.env.SHOTS ?? "";
const APAGADA = process.env.LIBERACION === "off";
const ESPERA_MS = 13_000, VUELTAS = 3, DISTINTOS = 4, TOLERANCIA = 1.05;
const DIR = `${process.env.TMPDIR ?? tmpdir()}/avatares-memoria-${process.pid}`;
mkdirSync(DIR + "/entorno", { recursive: true }); mkdirSync(DIR + "/datos", { recursive: true });
writeFileSync(DIR + "/entorno/entorno.json", JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }));
const run = (cmd, args, env) => spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore", detached: true });
const srv = run("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: DIR + "/entorno", DATOS_DIR: DIR + "/datos", SESIONES_DIR: DIR + "/sesiones", AVENTURA_DIR: "" });
const vite = run("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
const kill = () => { for (const p of [srv, vite]) try { process.kill(-p.pid); } catch { /* gone */ } rmSync(DIR, { recursive: true, force: true }); };

const out = { leg: "avatares-memoria", liberacion: APAGADA ? "apagada" : "encendida" }, fallos = [];
let browser;
try {
  let arriba = false;
  for (let i = 0; i < 120 && !arriba; i++) { try { arriba = (await fetch(`http://127.0.0.1:${SP}/status`)).ok && (await fetch(`http://127.0.0.1:${VP}/`)).ok; } catch { /* not yet */ } if (!arriba) await new Promise((r) => setTimeout(r, 500)); }
  if (!arriba) throw new Error("server or vite did not start");
  browser = await chromium.launch({ executablePath: resolveChrome(), args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  await ctx.addInitScript(() => {
    const vivos = globalThis.__gl = { Texture: new Set(), Buffer: new Set() };
    for (const tipo of ["Texture", "Buffer"]) {
      const proto = WebGL2RenderingContext.prototype, crear = proto["create" + tipo], borrar = proto["delete" + tipo];
      proto["create" + tipo] = function () { const x = crear.call(this); vivos[tipo].add(x); return x; };
      proto["delete" + tipo] = function (x) { vivos[tipo].delete(x); return borrar.call(this, x); };
    }
  });
  let cortes = 0;
  if (APAGADA) await ctx.route(/\/avatares\.ts(\?|$)/, async (ruta) => {
    const r = await ruta.fetch(), t = await r.text();
    const roto = t.replace(/(\bsoltar:\s*\(c\)\s*=>\s*\{)/, "$1 return;");
    if (roto !== t) cortes++;
    await ruta.fulfill({ response: r, body: roto });
  });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (document.getElementById("carga")?.hidden !== false), null, { timeout: 90000 });
  if (APAGADA && cortes !== 1) throw new Error("the control did not switch the release off (module not found or changed)");

  const yo = () => p.evaluate(() => globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo") ?? null);
  const contar = () => p.evaluate(() => ({ texturas: globalThis.__gl.Texture.size, buferes: globalThis.__gl.Buffer.size, modelos: globalThis.__numinia.view.avatares().modelos.cargados }));
  const puesto = (nombre) => p.waitForFunction((n) => { const s = globalThis.__numinia.view.avatares(), l = s.lista.find((x) => x.id === "yo"); return l?.dibujado && l.clip === "quieto" && (!n || l.modelo === n) && globalThis.__numinia.view.cargaMundo().avatares.total === globalThis.__numinia.view.cargaMundo().avatares.listos; }, nombre, { timeout: 90000 });
  const elegir = async (modelo, nombre) => {
    const r = await p.evaluate((m) => globalThis.__numinia.session.features.send("avatar", "elegir", { tipo: "casa", modelo: m, sha: "", ext: "" }), modelo);
    if (!r.ok) throw new Error(`avatar ${modelo} refused: ${r.why}`);
    await puesto(nombre);
    await p.waitForTimeout(700); // a few frames: textures and buffers go up on the first draw
  };
  const foto = async (n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${n}.png` }); (out.fotos ??= {})[n] = `${SHOTS}/${n}.png`; } };

  const catalogo = JSON.parse(readFileSync(REPO + "/activos/avatares/catalogo.json", "utf8")).modelos.map((m) => m.nombre);
  await puesto(null);
  const propio = catalogo.indexOf((await yo()).modelo);
  if (propio < 0) throw new Error("own avatar not in the catalogue");
  const otros = catalogo.map((_, i) => i).filter((i) => i !== 0 && i !== propio).slice(0, DISTINTOS);
  out.gpu = await p.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"), e = g.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; });
  out.avatares = { propio: catalogo[propio], otros: otros.map((i) => catalogo[i]) };

  await elegir(propio, catalogo[propio]);
  await p.waitForTimeout(ESPERA_MS);
  out.antes = await contar();
  out.vueltas = [];
  for (let v = 0; v < VUELTAS; v++) {
    for (const i of otros) { await elegir(i, catalogo[i]); if (v === 0 && i === otros[0]) await foto("1-primera-vez"); }
    out.vueltas.push(await contar());
  }
  await elegir(propio, catalogo[propio]);
  out.alVolver = await contar();
  await p.waitForTimeout(ESPERA_MS);
  out.despues = await contar();

  for (const k of ["texturas", "buferes"]) {
    // the probe has to see the avatars at all, or a green means nothing
    if (!(out.alVolver[k] > 0 && out.vueltas.at(-1)[k] > out.antes[k])) fallos.push(`the probe saw no ${k} added by ${otros.length} avatars`);
    if (out.despues[k] > out.antes[k] * TOLERANCIA) fallos.push(`${k}: ${out.despues[k]} alive after the laps, baseline ${out.antes[k]} (more than 5 % over)`);
  }

  // a released avatar worn again draws (the pictures are looked at by a person)
  await elegir(otros[0], catalogo[otros[0]]);
  out.repuesto = { ...(await contar()), dibujado: (await yo()).dibujado };
  await foto("2-tras-soltar");
  out.errores = await p.evaluate(() => globalThis.__numinia.view.avatares().errores);
  if (out.errores) fallos.push(`the avatars code counted ${out.errores} error(s)`);
  if (errs.length) fallos.push(`page errors: ${errs.join(" | ")}`);
} catch (e) { fallos.push(String(e?.message ?? e).split("\n")[0]); }
finally { await browser?.close(); kill(); }
out.ok = fallos.length === 0; out.fallos = fallos;
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);

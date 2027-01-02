// e2e leg «dibujo-diferido»: the drawing pieces that almost no world uses on entering are not in the first load, and each one works the moment it is used:
//  - up to the first frame the page asks for none of the chunks of the beacons' beam (`rayo`), the web screens (`web`) and the ancestors' hall (`ancestros`);
//  - a beacon is there at once as the plain column and takes the special beam when its chunk lands (one request, however many beacons): `rayos()` says «especial»;
//  - a web screen put while its chunk loads is there when it lands (`web.ids()`, `web.estado()`), and a second one does not ask again;
//  - the ancestors' hall: with the house's own hall the chunk is asked and the hall is drawn (walls, a hologram), as it always was;
//  - no page error.
// Starts its OWN server (a copy of the qa-range template) and builds the page into a scratch folder. Env: E2E_SERVER_PORT (9763), SHOTS, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { construir } from "../tamano.mjs";
import { sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9763);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-dibujo-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
construir(join(tmp, "pagina"));
const servidor = spawn("node", ["packages/server/src/main.ts"], { cwd: REPO, env: { ...process.env, PORT: String(SP), HOST: "127.0.0.1", WWW_DIR: join(tmp, "pagina"), MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, stdio: ["ignore", "pipe", "pipe"] });
let registro = ""; servidor.stdout.on("data", (d) => { registro += d; }); servidor.stderr.on("data", (d) => { registro += d; });
for (let i = 0; i < 160; i++) { try { if ((await fetch(`http://127.0.0.1:${SP}/status`)).ok) break; } catch { /* not yet */ } await sleep(250); }


const fallos = [], errores = [], visto = {};
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const trozos = (pedidos, nombre) => pedidos.filter((u) => new RegExp(`/assets/${nombre}-[\\w-]{8}\\.js`).test(u));
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  const pedidos = [];
  p.on("request", (r) => { if (/\/assets\//.test(r.url())) pedidos.push(r.url()); });
  p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(`http://127.0.0.1:${SP}/?webgl2`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  await sleep(1500);
  visto.alArrancar = Object.fromEntries(["rayo", "web", "ancestros", "medios", "fundir", "fundir-quietos", "dados-3d"].map((n) => [n, trozos(pedidos, n).length]));
  afirma(trozos(pedidos, "rayo").length === 0, "the beam's chunk is fetched before any beacon", pedidos);
  afirma(trozos(pedidos, "web").length === 0, "the web screens' chunk is fetched before any screen", pedidos);

  // beacons: the plain column at once, the special beam when the chunk lands
  const r = await p.evaluate(async () => {
    const g = globalThis.__numinia, v = g.view, h = g.elementos.aqui();
    v.beacon(h.x, h.z, "uno", 20000); v.beacon(h.x + 2, h.z, "dos", 20000);
    const justo = v.rayos().map((x) => x.especial), n = v.beaconCount();
    const t0 = performance.now(); let listo = false;
    while (performance.now() - t0 < 8000) { if (v.rayos().every((x) => x.especial)) { listo = true; break; } await new Promise((f) => setTimeout(f, 50)); }
    return { justo, n, listo, ms: Math.round(performance.now() - t0), despues: v.rayos().map((x) => x.especial) };
  });
  visto.balizas = r;
  afirma(r.n === 2 && r.justo.length === 2, "the beacons exist the moment they are made", r);
  afirma(r.listo && r.despues.every(Boolean), "the special beam takes the column's place when its chunk lands", r);
  afirma(trozos(pedidos, "rayo").length === 1, "one request for the beam's chunk, however many beacons", trozos(pedidos, "rayo"));
  await p.evaluate(() => { const g = globalThis.__numinia, v = g.view; v.beacon(0, 0, "tres", 20000); });
  await sleep(300);
  const r3 = await p.evaluate(() => globalThis.__numinia.view.rayos().map((x) => x.especial));
  afirma(r3.length === 3 && r3.every(Boolean), "a later beacon is special at once", r3);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/dibujo-diferido-balizas.png` });

  // a web screen put while the chunk loads
  const w = await p.evaluate(async () => {
    const v = globalThis.__numinia.view, h = globalThis.__numinia.elementos.aqui();
    const pantalla = (id) => ({ id, url: "https://numinia.com/", titulo: id, texto: "t", x: h.x + 3, y: 1.5, z: h.z + 3, ry: 0, ancho: 2, alto: 1, enmarcar: false });
    v.web.poner(pantalla("w1")); v.web.poner(pantalla("w2")); v.web.quitar("w2");
    const justo = v.web.ids();
    const t0 = performance.now(); let listo = false;
    while (performance.now() - t0 < 8000) { if (v.web.estado().length === 1) { listo = true; break; } await new Promise((f) => setTimeout(f, 50)); }
    return { justo, listo, ids: v.web.ids(), estado: v.web.estado().map((e) => ({ id: e.id, tarjeta: e.tarjeta })) };
  });
  visto.pantallaWeb = w;
  afirma(JSON.stringify(w.justo) === '["w1"]', "while the chunk loads the page already knows what is wanted", w);
  afirma(w.listo && JSON.stringify(w.ids) === '["w1"]' && w.estado[0]?.id === "w1", "the screen put while the chunk loaded is there when it lands", w);
  afirma(trozos(pedidos, "web").length === 1, "one request for the web screens' chunk", trozos(pedidos, "web"));

  // the hall
  const a = await p.evaluate(async () => {
    const v = globalThis.__numinia.view;
    await new Promise((f) => setTimeout(f, 500));
    return v.ancestros.contar();
  });
  visto.salon = { contar: a, pedidos: trozos(pedidos, "ancestros").length };
  afirma(a.muros === 0 ? trozos(pedidos, "ancestros").length === 0 : trozos(pedidos, "ancestros").length === 1 && a.hologramas > 0, "the hall's chunk is fetched exactly when the world has a hall", visto.salon);
  const b = await p.evaluate(async () => {
    const v = globalThis.__numinia.view;
    v.ancestros.muros([{ id: "m1", x0: 20, y0: 0, z0: 20, x1: 21, y1: 3, z1: 24 }]);
    v.ancestros.hologramas([{ id: "h-prueba", nombre: "Prueba", x: 22, y: 0, z: 22, rumbo: 0, encendido: false }]);
    const t0 = performance.now(); let c = v.ancestros.contar();
    while (performance.now() - t0 < 8000 && !(c.muros >= 1 && c.hologramas >= 1)) { await new Promise((f) => setTimeout(f, 50)); c = v.ancestros.contar(); }
    return c;
  });
  visto.salonPuesto = b;
  afirma(b.muros >= 1 && b.hologramas >= 1, "a wall and a hologram put to the hall are drawn once its chunk is here", b);
  afirma(trozos(pedidos, "ancestros").length === 1, "one request for the hall's chunk", trozos(pedidos, "ancestros"));
  afirma(errores.length === 0, "page errors", errores);
} catch (e) {
  fallos.push({ que: "the leg crashed", dato: String(e?.stack ?? e).slice(0, 600) });
} finally {
  await browser.close().catch(() => {});
  servidor.kill("SIGTERM");
  await sleep(300);
  rmSync(tmp, { recursive: true, force: true });
}
console.log(JSON.stringify({ ok: fallos.length === 0, fallos, visto }, null, 1));
if (fallos.length) console.error(registro.slice(-1500));
process.exit(fallos.length ? 1 : 0);

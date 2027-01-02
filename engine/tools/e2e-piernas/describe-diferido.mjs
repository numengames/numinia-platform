// e2e leg «describe-diferido»: the words of the features' declarations (what each piece, verb and event say they do) are not in the first load,
// and nobody who needs them goes without:
//  - the page is the PRODUCTION build served by the engine (the cut happens only there) and, up to the first frame and the Book of know-how, it never
//    asks for the chunk that holds the words (`describe-funciones`);
//  - the Book of know-how (J → Know-how) writes each piece's own sentence — none empty, none the page's «·» mark — read from the server's catalog;
//  - the catalog the page got (what an agent reads) has every piece's, verb's and event's words, none of them the mark;
//  - asking the page itself, `__numinia.describirFuncion.de("gestos")`, fetches the chunk ONCE (one request, however many asks) and answers with the words,
//    the same ones the catalog carries; an unknown piece answers null; `ids()` lists the pieces;
//  - no page error.
// Starts its OWN server (a copy of the qa-range template) and builds the page into a scratch folder. Env: E2E_SERVER_PORT (9762), SHOTS, PW_CORE, CHROME. Exit 0 = right.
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
const SP = Number(process.env.E2E_SERVER_PORT ?? 9762);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-describe-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
construir(join(tmp, "pagina"));
const servidor = spawn("node", ["packages/server/src/main.ts"], { cwd: REPO, env: { ...process.env, PORT: String(SP), HOST: "127.0.0.1", WWW_DIR: join(tmp, "pagina"), MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, stdio: ["ignore", "pipe", "pipe"] });
let registro = ""; servidor.stdout.on("data", (d) => { registro += d; }); servidor.stderr.on("data", (d) => { registro += d; });
for (let i = 0; i < 160; i++) { try { if ((await fetch(`http://127.0.0.1:${SP}/status`)).ok) break; } catch { /* not yet */ } await sleep(250); }

const MARCA = "·";
const fallos = [], errores = [], visto = {};
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  const pedidos = [];
  p.on("request", (r) => { if (/describe-funciones/.test(r.url())) pedidos.push(r.url()); });
  p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(`http://127.0.0.1:${SP}/?webgl2`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.session.features.catalog, null, { timeout: 60000 });
  await sleep(1500);
  visto.pedidosAlArrancar = pedidos.length;
  afirma(pedidos.length === 0, "the words' chunk is fetched before anybody asks", pedidos);

  // the Book of know-how, from the server's catalog
  await p.evaluate(() => globalThis.__numinia.libro.abrir("saber"));
  await p.waitForFunction(() => !document.getElementById("libro").hidden && document.querySelector('#libro [data-sel^="pieza:"]'), null, { timeout: 15000 });
  const ids = await p.evaluate(() => [...document.querySelectorAll('#libro [data-sel^="pieza:"]')].map((f) => f.dataset.sel));
  visto.piezasEnElLibro = ids.length;
  afirma(ids.length >= 10, "pieces listed in the Book of know-how", ids.length);
  const frases = [];
  for (const id of ids) {
    await p.click(`#libro [data-sel="${id}"]`);
    frases.push([id, await p.evaluate(() => document.querySelector("#libro .lb-saber-lead")?.textContent ?? "")]);
  }
  for (const [id, t] of frases) afirma(t.length > 10 && t !== MARCA, `${id}: the Book's sentence`, t);
  visto.ejemplo = frases.slice(0, 2);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/describe-diferido-libro.png` });
  afirma(pedidos.length === 0, "opening the Book fetched the words' chunk (it reads the catalog)", pedidos);

  // the catalog the page got: what an agent reads
  const cat = await p.evaluate(() => {
    const f = globalThis.__numinia.session.features.catalog.features; let palabras = 0; const malas = [];
    for (const x of f) { if (!x.describe || x.describe === "·") malas.push(x.id); for (const e of [...x.intents, ...x.events]) { palabras++; if (!e.describe || e.describe === "·") malas.push(`${x.id}.${e.name}`); } if (x.state && (!x.state.describe || x.state.describe === "·")) malas.push(`${x.id}.state`); }
    return { piezas: f.length, palabras, malas };
  });
  visto.catalogo = { piezas: cat.piezas, verbosYEventos: cat.palabras };
  afirma(cat.piezas >= 40 && cat.palabras >= 100 && cat.malas.length === 0, "the catalog the page got has every word", cat);

  // asking the page itself
  const antes = pedidos.length;
  const [a, b, lista, nada] = await p.evaluate(async () => {
    const d = globalThis.__numinia.describirFuncion;
    const [x, y] = await Promise.all([d.de("gestos"), d.de("gestos")]);
    return [x, y, await d.ids(), await d.de("no-existe")];
  });
  visto.gestos = a && { describe: a.describe, verbos: Object.keys(a.intents) };
  afirma(pedidos.length === antes + 1, "asking twice (and a third time later) fetches the chunk exactly once", pedidos);
  afirma(a && a.describe.length > 10 && a.describe !== MARCA && Object.values(a.intents).every((t) => t.length > 3 && t !== MARCA), "the page's own words for «gestos»", a);
  afirma(JSON.stringify(a) === JSON.stringify(b), "two asks, the same words");
  afirma(Array.isArray(lista) && lista.length >= 55 && lista.includes("gestos"), "the list of pieces", lista?.length);
  afirma(nada === null, "an unknown piece answers null", nada);
  const catGestos = await p.evaluate(() => globalThis.__numinia.session.features.catalog.features.find((x) => x.id === "gestos"));
  afirma(catGestos && catGestos.describe === a.describe && catGestos.intents.every((i) => i.describe === a.intents[i.name]), "the catalog and the page's own list say the same of «gestos»", { catalogo: catGestos?.describe, pagina: a?.describe });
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

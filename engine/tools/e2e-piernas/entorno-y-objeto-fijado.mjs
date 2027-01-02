// e2e leg: the environment window opens outside edit mode, a pinned object still turns and scales, the build panel has no side scroll.
// One tab, chromium. (1) the environment has its own bar button and window, shut while playing and open without build mode;
// (2) a pinned object: R and 4 give the turn and scale handles, the server turns and scales it, a move is refused and says why;
// (3) at 320 px nothing in the build panel scrolls sideways. Env: BASE, BROWSERS (ignored), SHOTS=1.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { puertaLibro } from "./_puerta-libro.mjs";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const BASE = BASE0 + (BASE0.includes("?") ? "&" : "?") + "pulso=2000";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const pasos = [];
const paso = (nombre, ok, datos = {}) => { pasos.push({ paso: nombre, ok, ...datos }); console.log(ok ? "  ok " : "  NO ", nombre, ok ? "" : JSON.stringify(datos)); if (!ok) throw new Error(nombre); };

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
try {
  const version = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
  const abrir = async (w, h, tactil) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "es-ES", hasTouch: tactil, isMobile: tactil });
    await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch {} }, version);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.constructor.estado.puede, null, { timeout: 30000 });
    await p.waitForFunction(() => { const b = document.getElementById("entorno-abrir"); return !!b && !b.hidden && !!document.getElementById("ficha-objeto"); }, null, { timeout: 30000 });
    return { ctx, p };
  };
  const { ctx, p } = await abrir(1100, 700, false);
  // 1. The index is now the visible launcher. Its internal command stays hidden.
  const e0 = await p.evaluate(() => ({ ventana: !document.getElementById("entorno-mundo")?.open, construir: document.getElementById("panel-construir")?.hidden, dock: !!document.getElementById("dock-entorno"), boton: document.getElementById("entorno-abrir")?.getAttribute("aria-label") ?? document.getElementById("entorno-abrir")?.textContent }));
  paso("the environment window is shut while playing; the dock has no Entorno drawer", e0.ventana === true && e0.construir === true && e0.dock === false, e0);
  await puertaLibro(p, "ir-entorno", "teclado");
  await p.waitForFunction(() => document.getElementById("panel-entorno")?.hidden === false, null, { timeout: 5000 }).catch(() => {}); // entorno.ts follows the window every 300 ms
  const e1 = await p.evaluate(() => ({ ventana: !document.getElementById("entorno-mundo").open, construir: document.getElementById("panel-construir").hidden, panel: !document.querySelector("#entorno-mundo #panel-entorno").hidden, expandido: document.getElementById("entorno-abrir").getAttribute("aria-expanded") }));
  paso("its button opens the environment without edit mode", e1.ventana === false && e1.construir === true && e1.panel === true && e1.expandido === "true", e1);
  const lateral = await p.locator("#entorno-mundo[open]").evaluate(d => {
    const paginas = [...d.querySelectorAll("aside, section")];
    return paginas.length >= 2 && [d, ...paginas].every(c => c.scrollWidth <= c.clientWidth + 1);
  });
  paso("the environment window has no side scroll", lateral);
  await p.keyboard.press("Escape");
  const e2 = await p.evaluate(() => ({ ventana: !document.getElementById("entorno-mundo").open, foco: document.activeElement?.id }));
  paso("Escape closes it and gives focus back to the visible book launcher", e2.ventana === true && e2.foco === "misiones" && await p.locator("#misiones").isVisible(), e2);

  // 2. a pinned object: turn and scale work, a move says why not
  await p.mouse.move(550, 350);
  await p.evaluate(() => document.getElementById("construir").click());
  await p.waitForFunction(() => document.getElementById("panel-construir")?.hidden === false, null, { timeout: 8000 });
  await p.evaluate(() => document.activeElement?.blur?.());
  await p.evaluate(() => globalThis.__numinia.constructor.colocar("bloque"));
  await p.waitForFunction(() => !!globalThis.__numinia.constructor.estado.seleccionado, null, { timeout: 8000 });
  const id = await p.evaluate(() => globalThis.__numinia.constructor.estado.seleccionado);
  await p.waitForFunction((k) => globalThis.__numinia.session.features.stateOf("objetos").has(k), id, { timeout: 8000 });
  await p.evaluate(() => globalThis.__numinia.constructor.fijar());
  await p.waitForFunction((k) => globalThis.__numinia.session.features.stateOf("objetos").get(k)?.fijado === true, id, { timeout: 8000 });
  const obj = () => p.evaluate((k) => globalThis.__numinia.session.features.stateOf("objetos").get(k), id);
  const o0 = await obj();
  await p.keyboard.press("r");
  await p.waitForFunction(() => globalThis.__numinia.view.editor.estado().herramienta === "girar", null, { timeout: 8000 }).then(() => paso("R on a pinned object gives the turn handles", true), () => paso("R on a pinned object gives the turn handles", false, { herramienta: null }));
  await p.keyboard.press("4");
  await p.waitForFunction(() => globalThis.__numinia.view.editor.estado().herramienta === "escalar", null, { timeout: 8000 }).then(() => paso("scale on a pinned object gives the scale handles", true), () => paso("scale on a pinned object gives the scale handles", false));
  await p.evaluate(() => globalThis.__numinia.constructor.girar(90));
  await p.waitForFunction(([k, ry]) => globalThis.__numinia.session.features.stateOf("objetos").get(k)?.ry !== ry, [id, o0.ry], { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => globalThis.__numinia.constructor.escalar(2)); // one after the other: a transform carries the whole spot, as a real drag does
  await p.waitForFunction(([k, ry]) => { const o = globalThis.__numinia.session.features.stateOf("objetos").get(k); return o && o.ry !== ry && o.sx > 1.5; }, [id, o0.ry], { timeout: 8000 }).then(() => paso("the server turns and scales the pinned object", true), async () => paso("the server turns and scales the pinned object", false, { o: await obj() }));
  await p.keyboard.press("2");
  await p.waitForFunction(() => globalThis.__numinia.view.editor.estado().herramienta === null, null, { timeout: 8000 }).then(() => paso("a pinned object gets no move handles", true), () => paso("a pinned object gets no move handles", false));
  await p.evaluate(() => globalThis.__numinia.constructor.desplazar(1, 0));
  await sleep(600);
  const o1 = await obj();
  paso("the move is refused: it stays at its spot", o1.x === o0.x && o1.z === o0.z && o1.fijado === true, { o0: [o0.x, o0.z], o1: [o1.x, o1.z] });
  const dicho = await p.evaluate(() => document.body.innerText);
  paso("it says why and what still works", /no se puede mover|cannot be moved/.test(dicho) && /girar|turn/i.test(dicho));
  await p.evaluate(() => { const c = globalThis.__numinia.constructor; c.fijar(); });
  await p.evaluate(() => globalThis.__numinia.constructor.borrar());
  await ctx.close();

  // 3. 320 px: nothing in the build panel scrolls sideways
  const m = await abrir(320, 568, true);
  await m.p.evaluate(() => document.getElementById("construir")?.click());
  await m.p.waitForFunction(() => document.getElementById("panel-construir")?.hidden === false, null, { timeout: 8000 });
  for (const cajon of ["anadir", "objetos", "cable", "precision", "inspector", "ayuda"]) {
    await m.p.evaluate((i) => document.getElementById(`dock-${i}`)?.click(), cajon);
    await sleep(250);
    const r = await m.p.evaluate((i) => { const c = document.getElementById(`cajon-${i}`), d = document.getElementById("dock-construir"); return { cajon: c && !c.hidden ? c.scrollWidth - c.clientWidth : 0, dock: d.scrollWidth - d.clientWidth, doc: document.documentElement.scrollWidth - innerWidth }; }, cajon);
    paso(`320 px, drawer ${cajon}: no side scroll`, r.cajon <= 1 && r.dock <= 1 && r.doc <= 0, r);
  }
  await m.ctx.close();
  paso("no page errors", errors.length === 0, { errors: errors.slice(0, 3) });
  console.log("entorno-y-objeto-fijado OK");
} catch (e) {
  console.error("entorno-y-objeto-fijado FAILED:", String(e).split("\n")[0]);
  process.exitCode = 1;
} finally {
  await browser.close();
}

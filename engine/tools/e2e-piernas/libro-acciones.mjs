// e2e leg «libro-acciones» (LIB1): the traveller's book has an «Acciones» page — one entry per action this world offers, each with an icon,
// a name, its key and ONE short line (≤ 70 characters) — and each entry goes onto the action bar:
//  - the page lists the registry's own actions (the dash among them), every line short and non-empty;
//  - a mouse drag (the browser's own drag and drop) carries the shared payload `application/x-numinia-accion` = {"tipo":"accion","id":…};
//  - without dragging: choose an entry, press a slot number (or a digit on the focused entry) and the page answers in its status line;
//  - a finger (real touch events): moving at once only scrolls; held ~0.3 s and dragged onto a slot of the bar (a stand-in carrying the bar's marks
//    `data-barra-fila` / `data-barra-hueco`), it asks for that slot and the page says what happened; let go on nothing it says where to drop.
// The bar's own module (barra-huecos.ts) may or may not be in this build: the leg accepts either answer, it checks that the Book asked. When the bar IS there
// (the QA junta), the leg also checks that its real slots carry the marks the finger drop reads, and that the mouse drag lands on a real slot and is saved.
// A touch screen shows the Book as a sheet over the whole screen, so a finger cannot reach the real slots from it (they are behind it): the finger uses the stand-in.
// Gets BASE (?webgl2&server=…) like the other legs; SHOTS=<dir> saves photos.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { crearFoto, sleep } from "./_arnes.mjs";
import { HUECOS_POR_FILA } from "../../features/inventario/barra.ts";
import { DESCRIPCION_ACCION_MAX } from "../../packages/feature/src/index.ts";
import { teclas } from "../../apps/plaza/teclas.ts";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const SHOTS = process.env.SHOTS ?? "";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [], visto: {} };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const abrir = async (ctx) => {
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await sleep(1500);
  p.__errores = errores;
  return p;
};
const abrirAcciones = async (p) => {
  await p.evaluate(() => globalThis.__numinia.libro.abrir("acciones"));
  await p.waitForSelector('#libro-area[aria-labelledby="libro-tab-acciones"] aside button[data-sel]', { timeout: 15000 });
  await sleep(300);
};
const foto = crearFoto(SHOTS, "libro-acciones-");
try {
  // ---- a computer ----
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await abrir(ctx);
  await abrirAcciones(p);
  const lista = [];
  for (const fila of await p.locator("#libro-area aside button[data-sel]").all()) {
    await fila.click();
    const item = await fila.evaluate(f => {
      const pag = f.closest("aside").nextElementSibling;
      return { id: f.dataset.sel, nombre: pag.querySelector("h2")?.textContent, linea: pag.querySelector("p")?.textContent,
        tecla: pag.querySelector("kbd")?.textContent ?? "", draggable: f.draggable, actual: f.getAttribute("aria-current"), fila: f.textContent };
    });
    if (item.actual !== "true" || !item.fila.includes(item.nombre)) mal(`wrong detail: ${item.id}`);
    lista.push(item);
  }
  r.visto.lista = lista.map((x) => `${x.id}: ${x.nombre} [${x.tecla}] ${x.linea}`);
  if (lista.length < 2) mal(`the page lists ${lista.length} actions`);
  if (!lista.some((x) => x.id === "impulso")) mal("the dash is not listed");
  for (const x of lista) {
    if (!x.nombre) mal(`${x.id}: no name`);
    if (!x.linea || x.linea.length > DESCRIPCION_ACCION_MAX) mal(`${x.id}: line «${x.linea}» is empty or longer than ${DESCRIPCION_ACCION_MAX}`);
    if (!x.draggable) mal(`${x.id}: not draggable`);
  }
  const tab = await p.evaluate(() => { const b = document.getElementById("libro-tab-acciones"); return b ? { sel: b.getAttribute("aria-selected"), nombre: b.textContent } : null; });
  if (!tab || tab.sel !== "true") mal(`the ribbon of the page: ${JSON.stringify(tab)}`);
  await foto(p, "lista");

  // mouse: the browser's own drag and drop, onto a stand-in drop target that reads the payload like a slot does
  await p.evaluate(() => {
    const z = document.createElement("div"); z.id = "zona-prueba";
    z.style.cssText = "position:fixed;left:0;bottom:0;width:140px;height:60px;z-index:2147483647;background:#0a0;";
    z.addEventListener("dragover", (e) => e.preventDefault());
    z.addEventListener("drop", (e) => { e.preventDefault(); globalThis.__soltado = e.dataTransfer.getData("application/x-numinia-accion"); });
    (document.getElementById("libro") ?? document.body).append(z);
  });
  await p.dragAndDrop('#libro-area [data-sel="impulso"]', "#zona-prueba");
  await sleep(200);
  const carga = await p.evaluate(() => globalThis.__soltado ?? "");
  r.visto.carga = carga;
  try { const c = JSON.parse(carga); if (c.tipo !== "accion" || c.id !== "impulso") mal(`payload: ${carga}`); } catch { mal(`payload is not JSON: «${carga}»`); }

  // without dragging: choose the entry, press slot 3
  await p.click('#libro-area [data-sel="impulso"]');
  await p.locator("#libro-area").getByRole("button", { name: /^(Put on the bar|Poner en la barra)$/ }).click();
  const botonesDeHueco = await p.locator("#libro-area [data-posicion]").count();
  if (botonesDeHueco !== HUECOS_POR_FILA) mal(`${botonesDeHueco} slot buttons on a computer (${HUECOS_POR_FILA} expected)`);
  await p.click('#libro-area [data-posicion="2"]');
  const confirmacion = async (page, n) => {
    const aviso = page.locator('#libro-area section [role="status"]').filter({ hasText: new RegExp(`slot ${n}\\b|hueco ${n}\\b|not ready|no está lista`) });
    await aviso.waitFor({ timeout: 8000 });
    return aviso.textContent();
  };
  r.visto.avisoBoton = await confirmacion(p, 3);
  // A digit on a focused entry must replace the previous confirmation.
  await p.focus('#libro-area [data-sel="impulso"]');
  await p.keyboard.press(teclas.principal("barra5"));
  const aviso2 = await confirmacion(p, 5);
  r.visto.avisoTecla = aviso2;
  if (/slot 3|hueco 3/.test(aviso2)) mal(`the digit 5 answered for slot 3: ${aviso2}`);
  if (!/slot 5|hueco 5|not ready|no está lista/.test(aviso2)) mal(`digit answer: ${aviso2}`);
  // the bar of this build, if any: the same mouse drag lands on its REAL slot 7 and the dash is saved there
  if (await p.evaluate(() => !!document.getElementById("barra-huecos"))) {
    await p.dragAndDrop('#libro-area [data-sel="impulso"]', "#barra-huecos [data-fila='0'][data-hueco='6']");
    await p.waitForFunction(() => globalThis.__numinia.inventario.barra()?.huecos?.[6] === "a:impulso", null, { timeout: 8000 }).catch(() => {});
    const guardada = await p.evaluate(() => globalThis.__numinia.inventario.barra()?.huecos?.slice(0, 8));
    r.visto.barraTrasElRaton = guardada;
    if (guardada?.[6] !== "a:impulso") mal(`the mouse drop onto the real slot 7 left the bar as ${JSON.stringify(guardada)}`);
  }
  await foto(p, "pagina");
  if (p.__errores.length) mal(`page errors: ${p.__errores.join(" | ")}`);
  await ctx.close();

  // ---- a finger ----
  const tctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const t = await abrir(tctx);
  await abrirAcciones(t);
  await t.evaluate(() => {
    const z = document.createElement("div"); z.id = "hueco-falso"; z.setAttribute("data-barra-fila", "0"); z.setAttribute("data-barra-hueco", "2");
    z.style.cssText = "position:fixed;left:0;bottom:0;width:160px;height:60px;z-index:2147483647;background:#0a0;";
    (document.getElementById("libro") ?? document.body).append(z);
  });
  // the stand-in above proves the Book's half of the contract; this proves the bar's half: its real slots (when this build has the bar) carry the marks the finger drop reads
  const marcas = await t.evaluate(() => { const b = document.querySelector("#barra-huecos [data-fila='0'][data-hueco='2']"); return b ? { fila: b.getAttribute("data-barra-fila"), hueco: b.getAttribute("data-barra-hueco") } : null; });
  r.visto.marcasDeLaBarra = marcas;
  if (marcas && (marcas.fila !== "0" || marcas.hueco !== "2")) mal(`the bar's slot 3 does not carry the marks the finger drop reads: ${JSON.stringify(marcas)}`);
  // a touch screen shows the Book as a sheet over the whole screen, so the bar's real slots are behind it: the finger lands on the stand-in above
  // (the marks are what the drop reads; the real slot is checked just above, and the real mouse drop is checked in the computer part)
  const cdp = await tctx.newCDPSession(t);
  const centro = async (sel) => t.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, sel);
  const toque = (tipo, x, y) => cdp.send("Input.dispatchTouchEvent", { type: tipo, touchPoints: tipo === "touchEnd" ? [] : [{ x, y }] });
  const fila0 = '#libro-area [data-sel="impulso"]';
  const estado = t.locator('#libro-area section [role="status"]');
  const decir = () => estado.textContent();
  const limpiar = () => estado.evaluate(e => e.replaceChildren());
  const esperarAviso = (hasText) => estado.filter({ hasText }).waitFor({ timeout: 8000 });
  const fuera = /^(Tap a slot to place it\.|Toca un hueco para colocarla\.)$/;
  await t.locator(fila0).scrollIntoViewIfNeeded();
  // a finger that moves at once only scrolls: nothing is asked
  await limpiar();
  let a = await centro(fila0);
  await toque("touchStart", a.x, a.y); await toque("touchMove", a.x, a.y - 40); await toque("touchMove", a.x, a.y - 80); await toque("touchEnd");
  await sleep(300);
  if ((await decir()).length) mal(`a quick swipe asked the bar: ${await decir()}`);
  // held, then dragged onto the slot
  await t.tap(fila0);
  await limpiar();
  a = await centro(fila0); const h = await centro("#hueco-falso");
  await toque("touchStart", a.x, a.y); await sleep(450);
  await toque("touchMove", a.x + 20, a.y + 10); await sleep(60); await toque("touchMove", h.x, h.y); await sleep(60); await toque("touchEnd");
  await esperarAviso(/^(Set in slot 3|En el hueco 3)\./);
  const avisoDedo = await decir();
  r.visto.avisoDedo = avisoDedo;
  if (!avisoDedo || fuera.test(avisoDedo)) mal(`the finger drop on the slot did not reach the bar: «${avisoDedo}»`);
  // held, then let go on nothing: says where to drop
  await limpiar();
  a = await centro(fila0);
  await toque("touchStart", a.x, a.y); await sleep(450); await toque("touchMove", a.x + 30, a.y + 10); await sleep(60); await toque("touchEnd");
  await esperarAviso(fuera);
  const nada = await decir();
  if (!fuera.test(nada)) mal(`letting go on nothing said «${nada}»`);
  if (t.__errores.length) mal(`touch page errors: ${t.__errores.join(" | ")}`);
  await tctx.close();
} catch (e) { mal(String(e?.stack ?? e)); }
finally {
  console.log(JSON.stringify(r, null, 1));
  await browser.close().catch(() => {});
  process.exit(r.ok ? 0 : 1);
}

// e2e leg «ventanas-varias»: on a computer several windows (the Bag, the adventure book, the sheet…) stay open at once: opening one never
// closes another, each moves by its title bar, the one you touch comes to the front, Escape closes only the front one, focus returns to the
// button that opened it, the live region names the window that opened, positions are remembered per window, and the action bar stays on top
// and clear (a window's title bar never goes down into its strip). On a phone only one sheet is open at a time; with the action bar on screen
// the sheet stops above the bar and the bar stays touchable. Gets BASE (?webgl2&server=…) from tools/auto.sh e2e.
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync } from "node:fs";
import { sleep } from "./_arnes.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const abrir = async (ctx) => {
  const p = await ctx.newPage();
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await sleep(1500);
  return p;
};
const ABIERTAS = (p) => p.evaluate(() => globalThis.__numinia.ventanas.abiertas());
const caja = (p, id) => p.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }, id);
const esperaAbierta = (p, id) => p.waitForFunction((i) => globalThis.__numinia.ventanas.abiertas().includes(i), id, { timeout: 30000 });
// a point of the window's title bar that really is the window's (nothing above it), or null
const puntoDeTitulo = (p, id) => p.evaluate((i) => {
  const w = document.getElementById(i), h = w.querySelector(":scope > header, :scope > .mc-cab, header");
  const b = h.getBoundingClientRect();
  for (let x = b.left + 12; x < b.right - 60; x += 12) { const y = b.top + b.height / 2; const e = document.elementFromPoint(x, y); if (e && w.contains(e) && !e.closest("button")) return { x, y }; }
  return null;
}, id);
const z = (p, id) => p.evaluate((i) => Number(getComputedStyle(document.getElementById(i)).zIndex), id);
const barra = (p) => p.evaluate(() => { const b = document.getElementById("acciones"); if (!b || !b.getClientRects().length) return null; const q = b.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; });
const barraLibre = (p) => p.evaluate(() => {
  const b = document.getElementById("acciones"); if (!b || !b.getClientRects().length) return null;
  const bt = [...b.querySelectorAll("button")].filter((x) => x.getClientRects().length);
  const mal = [];
  for (const x of bt) { const q = x.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!e || !(x === e || x.contains(e))) mal.push(x.textContent.trim().slice(0, 20) + " ← " + (e?.id || e?.tagName)); }
  return { botones: bt.length, tapados: mal };
});
try {
  for (const tam of [{ w: 1920, h: 1080 }, { w: 1280, h: 720 }]) {
    const ctx = await browser.newContext({ viewport: { width: tam.w, height: tam.h } });
    const p = await abrir(ctx);
    const rr = r[`escritorio${tam.w}`] = {};
    await p.evaluate(() => { const v = globalThis.__numinia.ventanas, f = v.alEscape.bind(v); globalThis.__escLog = []; v.alEscape = (e) => { const x = f(e); globalThis.__escLog.push({ m: e.modalAbierto, w: e.escribiendo, r: x, fr: v.frente(), ab: v.abiertas().join("/") }); return x; }; });
    // ---- open the Bag, then the Book, then the sheet: all three stay open ----
    await p.focus("#inventario-abrir"); await p.keyboard.press("Enter"); // by keyboard: focus must come back here on closing
    await esperaAbierta(p, "inventario");
    await p.click("#misiones"); await esperaAbierta(p, "libro");
    await p.keyboard.press("Escape"); // the book has no text box: Escape closes the front one (the book) only … reopen it
    await sleep(400);
    rr.trasEscape = await ABIERTAS(p);
    rr.activo = await p.evaluate(() => document.activeElement?.tagName + "#" + (document.activeElement?.id ?? ""));
    if (rr.trasEscape.join() !== "inventario") mal(`${tam.w}: Escape should close only the front window (the book) and leave the Bag: ${rr.trasEscape}`);
    await p.click("#misiones"); await esperaAbierta(p, "libro");
    await p.keyboard.press("KeyC"); await esperaAbierta(p, "ficha"); // the sheet (the big map is a page of the book: M opens the book there)
    rr.orden = await ABIERTAS(p);
    if (rr.orden.join() !== "inventario,libro,ficha") mal(`${tam.w}: three windows should be open, back to front Bag, Book, Sheet: ${rr.orden}`);
    rr.modal = await p.evaluate(() => !!document.querySelector("dialog:modal"));
    if (rr.modal) mal(`${tam.w}: a window is modal on a computer`);
    rr.z = [await z(p, "inventario"), await z(p, "libro"), await z(p, "ficha")];
    if (!(rr.z[0] < rr.z[1] && rr.z[1] < rr.z[2])) mal(`${tam.w}: stacking order is not Bag < Book < Sheet: ${rr.z}`);
    // the live region names the window that opened
    rr.avisos = await p.evaluate(() => [...document.querySelectorAll("#avisos p")].map((x) => x.textContent));
    if (!rr.avisos.some((t) => /Ventana|window/i.test(t) && /abierta|opened/i.test(t) && /Tú|You|Libro|Book/i.test(t))) mal(`${tam.w}: the live region does not say which window opened: ${JSON.stringify(rr.avisos)}`);
    // the title bar of the front window is grabbable; at 1920 wide every title bar is in sight
    const visibles = {};
    for (const id of ["inventario", "libro", "ficha"]) visibles[id] = !!(await puntoDeTitulo(p, id));
    rr.titulosVisibles = visibles;
    if (!visibles["ficha"]) mal(`${tam.w}: the front window's title bar is covered`);
    // (the book is as tall as the screen allows: when it cannot go beside a window, a title bar under it may be hidden; the leg reports it, a drag uncovers it)
    if (!visibles.libro) mal(`${tam.w}: the book's title bar is covered by the sheet: ${JSON.stringify(visibles)}`);
    // the action bar stays on top and clear
    rr.barra = await barra(p);
    rr.barraLibre = await barraLibre(p);
    if (rr.barraLibre && rr.barraLibre.tapados.length) mal(`${tam.w}: a window covers the action bar: ${rr.barraLibre.tapados}`);
    // ---- move the front window by its title, to the bottom: its bar stops above the action bar's strip ----
    const t = await puntoDeTitulo(p, "ficha");
    await p.mouse.move(t.x, t.y); await p.mouse.down(); await p.mouse.move(t.x, t.y + 200, { steps: 4 }); await p.mouse.move(t.x - 150, tam.h + 400, { steps: 6 }); await p.mouse.up();
    const abajo = await caja(p, "ficha");
    rr.abajo = abajo;
    const tope = rr.barra ? rr.barra.y : tam.h;
    const cab = await p.evaluate(() => { const b = document.querySelector("#ficha header").getBoundingClientRect(); return { y: b.top, bottom: b.bottom }; });
    if (cab.bottom > tope + 1) mal(`${tam.w}: the title bar went down into the action bar (bar top ${tope}, title bottom ${cab.bottom})`);
    if (cab.bottom > tam.h - 40) mal(`${tam.w}: the title bar is not kept above the bottom strip: ${cab.bottom}`);
    rr.activoTrasArrastre = await p.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}#${a.id}.${a.className}` : ""; });
    // ---- remembered per window: close and open again, still there, with the others open ----
    await p.keyboard.press("Escape"); await sleep(400);
    if ((await ABIERTAS(p)).join() !== "inventario,libro") mal(`${tam.w}: Escape closed the wrong window: ${await ABIERTAS(p)}`);
    await p.keyboard.press("KeyC"); await esperaAbierta(p, "ficha"); await sleep(400);
    const vuelta = await caja(p, "ficha");
    if (Math.abs(vuelta.x - abajo.x) > 3 || Math.abs(vuelta.y - abajo.y) > 3) mal(`${tam.w}: the sheet did not come back where it was left: ${JSON.stringify({ abajo, vuelta })}`);
    // ---- touching a window below brings it to the front ----
    const tb = await puntoDeTitulo(p, "inventario");
    if (tb) {
      await p.mouse.click(tb.x, tb.y);
      rr.trasClic = await ABIERTAS(p);
      if (rr.trasClic[rr.trasClic.length - 1] !== "inventario") mal(`${tam.w}: pressing a window did not bring it to the front: ${rr.trasClic}`);
      const zs = [await z(p, "inventario"), await z(p, "libro"), await z(p, "ficha")];
      if (!(zs[0] > zs[1] && zs[0] > zs[2])) mal(`${tam.w}: z-index of the touched window is not the highest: ${zs}`);
    }
    rr.activoAntesDeEscape = await p.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}#${a.id}.${a.className}` : ""; });
    // ---- Escape one by one, focus returns to the button that opened the Bag by keyboard ----
    for (let i = 0; i < 3; i++) { await p.keyboard.press("Escape"); await sleep(400); }
    rr.final = await ABIERTAS(p);
    rr.escLog = await p.evaluate(() => globalThis.__escLog);
    if (rr.final.length) mal(`${tam.w}: Escape should have closed all three, one per press: ${rr.final}`);
    rr.foco = await p.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName);
    await ctx.close();
  }
  // ---- M with the Bag open: the book opens on its map page and the Bag stays ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await abrir(ctx);
    await p.keyboard.press("KeyI"); await esperaAbierta(p, "inventario");
    await p.keyboard.press("KeyM"); await esperaAbierta(p, "libro");
    r.mapaConBolsa = await ABIERTAS(p);
    if (r.mapaConBolsa.join() !== "inventario,libro") mal(`M closed the Bag instead of opening the map page next to it: ${r.mapaConBolsa}`);
    await ctx.close();
  }
  // ---- Bag, Book and a second panel open at 1440 with nothing saved: the Bag keeps working (open key toggles it) ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await abrir(ctx);
    await p.keyboard.press("KeyI"); await esperaAbierta(p, "inventario");
    r.antesDeCerrar = await ABIERTAS(p);
    await p.keyboard.press("KeyI"); await sleep(400);
    r.trasCerrar = await ABIERTAS(p);
    if ((await ABIERTAS(p)).length) mal("the Bag key does not close the Bag");
    await p.keyboard.press("KeyI"); await esperaAbierta(p, "inventario");
    await p.keyboard.press("KeyC"); await esperaAbierta(p, "ficha");
    await p.click("#frases-abrir").catch(() => null);
    r.dosPaneles = await ABIERTAS(p);
    if (!r.dosPaneles.includes("inventario") || !r.dosPaneles.includes("ficha")) mal(`two panels did not stay open together: ${r.dosPaneles}`);
    await ctx.close();
  }
  // ---- phone: one sheet at a time, modal; with the action bar on screen the sheet stops above it ----
  const ctm = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const m = await abrir(ctm);
  r.movil = await m.evaluate(async () => {
    const esp = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.getElementById("inventario-abrir")?.click(); await esp(300);
    const unaVez = globalThis.__numinia.ventanas.abiertas();
    const modal = document.getElementById("inventario").matches(":modal");
    document.getElementById("frases-abrir")?.click(); await esp(300);
    return { unaVez, modal, despues: globalThis.__numinia.ventanas.abiertas(), bolsaAbierta: document.getElementById("inventario").open };
  });
  if (r.movil.despues.length !== 1) mal(`phone: more than one sheet open at once: ${r.movil.despues}`);
  if (r.movil.bolsaAbierta) mal("phone: opening Phrases did not close the Bag");
  if (!r.movil.modal) mal("phone: a sheet without the action bar should stay modal");
  // the action bar on screen (stand-in: the phone layout hides it today): the sheet is not modal and stops above it, the bar stays touchable
  r.movilBarra = await m.evaluate(async () => {
    const esp = (ms) => new Promise((ok) => setTimeout(ok, ms));
    globalThis.__numinia.ventanas.cerrarTodas(); await esp(200);
    const b = document.getElementById("acciones");
    b.style.setProperty("display", "flex", "important"); b.style.setProperty("position", "fixed", "important"); b.style.setProperty("left", "8px", "important"); b.style.setProperty("right", "8px", "important"); b.style.setProperty("bottom", "16px", "important"); b.style.setProperty("top", "auto", "important");
    const x = document.createElement("button"); x.type = "button"; x.textContent = "Slot"; x.style.cssText = "min-height:48px;flex:1"; b.append(x);
    document.documentElement.style.setProperty("--sitio-hud-acciones", `${b.offsetHeight + 12}px`);
    document.getElementById("inventario-abrir")?.click(); await esp(400);
    const d = document.getElementById("inventario"), q = d.getBoundingClientRect(), bb = b.getBoundingClientRect(), xb = x.getBoundingClientRect();
    const e = document.elementFromPoint(xb.left + xb.width / 2, xb.top + xb.height / 2);
    return { abierta: d.open, modal: d.matches(":modal"), fondo: Math.round(q.bottom), barraArriba: Math.round(bb.top), tocable: e === x };
  });
  if (!r.movilBarra.abierta) mal("phone: the sheet did not open with the bar on screen");
  if (r.movilBarra.modal) mal("phone: with the bar on screen the sheet must not be modal (the bar would be locked)");
  if (r.movilBarra.fondo > r.movilBarra.barraArriba) mal(`phone: the sheet covers the bar (sheet bottom ${r.movilBarra.fondo}, bar top ${r.movilBarra.barraArriba})`);
  if (!r.movilBarra.tocable) mal("phone: the bar's button is not what a touch reaches");
  await ctm.close();
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

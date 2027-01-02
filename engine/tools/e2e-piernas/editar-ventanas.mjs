// e2e leg «editar-ventanas» (A4): «Edit interface» has a second block, «Windows», with Phrases, People, You, Bag, Notices, Big map, Keys and help,
// Book, Settings and Conversation. Each row says where its spot comes from (the engine's / the world's / yours) and has «Move» (a silhouette
// of the window's real size, dragged with the mouse or with the arrow keys; Enter or letting go keeps the player's spot as fractions in
// numinia.panel.<id>; Esc cancels) and «Back» (removes the player's spot). «Reset» removes every spot of the player, frames and windows.
// Everything is also done with the keyboard alone. Buttons are ≥ 44 px. Gets BASE (?webgl2&server=…) like the other legs; SHOTS=<dir> saves photos.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { crearFoto, sleep } from "./_arnes.mjs";
import { teclas } from "../../apps/plaza/teclas.ts";
import { PASO_DISPOSICION, VENTANAS } from "../../packages/client/src/disposicion.ts";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const SHOTS = process.env.SHOTS;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const IDS = VENTANAS.map(v => v.id);
const foto = crearFoto(SHOTS, "editar-ventanas-");

const abrir = async (ctx) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => mal(`page error: ${String(e).split("\n")[0]}`));
  await p.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.edicion, null, { timeout: 40000 });
  await p.waitForSelector("#ajustes-abrir", { state: "attached", timeout: 20000 });
  await sleep(1200);
  return p;
};
const guardado = (p, id) => p.evaluate((i) => JSON.parse(localStorage.getItem(`numinia.panel.${i}`) ?? "null"), id);
const origen = (p, id) => p.evaluate((i) => document.querySelector(`#editar-ventanas li[data-ventana="${i}"] .v-origen`)?.dataset.origen ?? null, id);
const silueta = (p) => p.evaluate(() => { const e = document.getElementById("editar-silueta"); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), foco: document.activeElement === e }; });
const caja = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }, id);
const foco = (p) => p.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName);
const cerca = (a, b, t, m) => { if (!a || !b || Math.abs(a.x - b.x) > t || Math.abs(a.y - b.y) > t) mal(`${m}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
/** Focus a button with the keyboard path (focus + Enter), as a person with no mouse would. */
const pulsar = async (p, sel) => { await p.focus(sel); await p.keyboard.press("Enter"); await sleep(120); };

/** The shortcut opens the People book itself. Advanced search is a different window. */
const abrirGente = async (p) => {
  await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press(teclas.principal("gente"));
  await p.waitForSelector("#gente[open] [data-id='cerca'][aria-pressed=true]", { timeout: 8000 });
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // a frame the player moved before: «Reset» must drop it too
  await ctx.addInitScript(() => { if (!sessionStorage.getItem("__ed")) { sessionStorage.setItem("__ed", "1"); localStorage.setItem("numinia.ui.disposicion", JSON.stringify({ mov: { "hud.chat": [30, -20] }, oculto: [] })); } });
  const p = await abrir(ctx);
  await p.evaluate(() => globalThis.__numinia.edicion.abrir());
  await sleep(300);

  // 1. the block lists the ten windows, with their origin, and the buttons are big enough to touch
  const fil = await p.evaluate(() => [...document.querySelectorAll("#editar-ventanas li")].map((li) => ({ id: li.dataset.ventana, nombre: li.querySelector("strong")?.textContent, origen: li.querySelector(".v-origen")?.dataset.origen, texto: li.querySelector(".v-origen")?.textContent, volver: li.querySelector("button[id^=editar-volver]")?.disabled, botones: [...li.querySelectorAll("button")].map((b) => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }) })));
  r.filas = fil.map((f) => `${f.id}:${f.origen}`);
  if (JSON.stringify(fil.map((f) => f.id)) !== JSON.stringify(IDS)) mal(`the rows are not the ten windows in order: ${fil.map((f) => f.id)}`);
  if (!await p.evaluate(() => /Windows|Ventanas/.test(document.querySelector("#editar-ui h3")?.textContent ?? ""))) mal("no «Windows» heading");
  for (const f of fil) {
    if (f.origen !== "motor") mal(`${f.id}: nothing was moved, its spot should be the engine's (${f.origen})`);
    if (!/engine|motor/.test(f.texto ?? "")) mal(`${f.id}: the row does not say where its spot comes from («${f.texto}»)`);
    if (!f.volver) mal(`${f.id}: «Back» should be off while the player has no spot`);
    if (f.botones.length !== 2 || f.botones.some(([w, h]) => w < 44 || h < 44)) mal(`${f.id}: buttons under 44 px ${JSON.stringify(f.botones)}`);
  }
  const bajos = await p.evaluate(() => [...document.querySelectorAll("#editar-ui button, #editar-ui label")].map((e) => [e.id || e.textContent.slice(0, 12), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44));
  if (bajos.length) mal(`touch targets under 44 px: ${JSON.stringify(bajos)}`);
  await foto(p, "1-lista");

  // 2. the size of Gente's silhouette is the real window's: close the editor, open People, measure, then edit again
  await p.keyboard.press("Escape"); await sleep(150);
  await abrirGente(p);
  const real = await caja(p, "gente"); r.gente = real;
  if (!real) mal("People did not open from its key and button");
  await p.keyboard.press("Escape"); await sleep(150);
  await p.evaluate(() => globalThis.__numinia.edicion.abrir()); await sleep(250);

  // 3. keyboard only: Move People, arrows (Shift = 50 px), Enter keeps the spot as fractions
  await pulsar(p, "#editar-mover-gente");
  let s0 = await silueta(p);
  if (!s0) mal("«Move» did not put a silhouette on the screen");
  else {
    if (!s0.foco) mal("the silhouette does not take the focus");
    if (real && (Math.abs(s0.w - real.w) > 2 || Math.abs(s0.h - real.h) > 2)) mal(`silhouette ${s0.w}×${s0.h} is not the window's real size ${real.w}×${real.h}`);
    await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft"); await p.keyboard.press("Shift+ArrowDown");
    const s1 = await silueta(p); await foto(p, "2a-silueta");
    // A book nearly fills a short viewport: the accelerated step must stop exactly at the edge.
    const x = s0.x - 2 * PASO_DISPOSICION, y = Math.min(s0.y + 5 * PASO_DISPOSICION, p.viewportSize().height - s0.h);
    if (s1.x !== x || s1.y !== y) mal(`arrow keys: expected ${x},${y}, got ${s1.x},${s1.y}`);
    for (let i = 0; i < 80; i++) await p.keyboard.press("Shift+ArrowLeft"); // to the left edge: stays whole on screen
    const s2 = await silueta(p); if (s2.x !== 0) mal(`the silhouette left the screen: x=${s2.x}`);
    await p.keyboard.press("Enter"); await sleep(150);
    const g = await guardado(p, "gente");
    if (!g || g.fx !== 0 || typeof g.fy !== "number" || g.fy < 0 || g.fy > 1) mal(`Enter should keep {fx:0, fy} for People, got ${JSON.stringify(g)}`);
    if (await silueta(p)) mal("the silhouette is still there after Enter");
    if (await foco(p) !== "editar-mover-gente") mal(`focus should go back to «Move» of People, it is on ${await foco(p)}`);
    if (await origen(p, "gente") !== "jugador") mal("People should now say its spot is yours");
    if (await p.evaluate(() => document.getElementById("editar-volver-gente").disabled)) mal("«Back» of People should be on");
  }
  await foto(p, "2-gente-movida");

  // 4. Esc while moving only cancels the move (the editor stays open, nothing is kept)
  await pulsar(p, "#editar-mover-libro");
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("Escape"); await sleep(120);
  if (await silueta(p)) mal("Esc did not drop the silhouette");
  if (await guardado(p, "libro")) mal("Esc kept a spot");
  if (!await p.evaluate(() => !document.getElementById("editar-ui").hidden)) mal("Esc while moving closed the editor");
  if (await foco(p) !== "editar-mover-libro") mal(`after Esc the focus should be on «Move» of the Book, it is on ${await foco(p)}`);

  // 5. with the mouse: drag the silhouette of Phrases, let go → kept; a plain click keeps nothing
  await p.click("#editar-mover-frases"); await sleep(120);
  const f0 = await silueta(p);
  if (!f0) mal("«Move» of Phrases put no silhouette");
  else {
    await p.mouse.click(f0.x + f0.w / 2, f0.y + f0.h / 2); await sleep(100);
    if (await guardado(p, "frases")) mal("a click on the silhouette kept a spot");
    await p.mouse.move(f0.x + f0.w / 2, f0.y + f0.h / 2); await p.mouse.down();
    await p.mouse.move(f0.x + f0.w / 2 + 150, f0.y + f0.h / 2 + 100, { steps: 8 }); await p.mouse.up(); await sleep(150);
    const g = await guardado(p, "frases");
    if (!g || g.fx <= 0 || g.fy <= 0) mal(`dragging Phrases kept ${JSON.stringify(g)}`);
    if (await silueta(p)) mal("letting go should end the move");
    if (await origen(p, "frases") !== "jugador") mal("Phrases should say its spot is yours");
  }

  // 6. «Back» removes that player's spot only
  await pulsar(p, "#editar-volver-gente");
  if (await guardado(p, "gente")) mal("«Back» left People's spot");
  if (!await guardado(p, "frases")) mal("«Back» of People removed Phrases' spot");
  if (await origen(p, "gente") !== "motor") mal("People should be back to the engine's spot");
  if (await foco(p) !== "editar-mover-gente") mal(`after «Back» the focus should go to «Move» of People, it is on ${await foco(p)}`);

  // 7. the world's layer: the row says so; the player's move wins; «Back» gives the world's back
  await p.evaluate(async () => {
    const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => /\/capa-mundo\.ts(\?|$)/.test(n)) ?? "/capa-mundo.ts";
    const m = await import(url); const oyentes = [];
    globalThis.__capaFalsa = { capa: {}, oyentes };
    m.conectarCapaMundo({ actual: () => globalThis.__capaFalsa.capa, puede: () => true, guardar: () => ({ ok: true }), alCambiar: (fn) => { oyentes.push(fn); return () => {}; } });
    globalThis.__capaFalsa.capa = { paneles: { ajustes: { fx: 0, fy: 0 } } }; for (const fn of oyentes) fn();
  });
  await sleep(150);
  if (await origen(p, "ajustes") !== "mundo") mal(`Settings should say the world's spot, says ${await origen(p, "ajustes")}`);
  await pulsar(p, "#editar-mover-ajustes"); await p.keyboard.press("Shift+ArrowRight"); await p.keyboard.press("Enter"); await sleep(150);
  if (await origen(p, "ajustes") !== "jugador") mal("a Settings spot of the player should win over the world's");
  await pulsar(p, "#editar-volver-ajustes");
  if (await origen(p, "ajustes") !== "mundo") mal("«Back» on Settings should bring the world's spot back, not the engine's");
  await foto(p, "3-mundo-y-tuyo");

  // 8. «Reset»: every spot of the player (windows and frames); the world's layer shows again
  await pulsar(p, "#editar-mover-inventario"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await sleep(120);
  const antes = await p.evaluate(() => ({ ventanas: Object.keys(localStorage).filter((k) => k.startsWith("numinia.panel.")), marcos: localStorage.getItem("numinia.ui.disposicion") }));
  r.antes = antes;
  if (antes.ventanas.length < 2 || !antes.marcos) mal(`the test needs windows and a frame moved before Reset: ${JSON.stringify(antes)}`);
  await pulsar(p, "#editar-restablecer");
  const despues = await p.evaluate(() => ({ ventanas: Object.keys(localStorage).filter((k) => k.startsWith("numinia.panel.")), marcos: localStorage.getItem("numinia.ui.disposicion"), origenes: [...document.querySelectorAll("#editar-ventanas .v-origen")].map((e) => e.dataset.origen) }));
  if (despues.ventanas.length || despues.marcos) mal(`Reset left spots: ${JSON.stringify(despues)}`);
  if (despues.origenes.filter((o) => o === "mundo").length !== 1 || despues.origenes.includes("jugador")) mal(`after Reset only Settings says «the world's»: ${despues.origenes}`);

  // 9. a window that is open moves at once to the silhouette's spot; closed and opened again it comes back to it
  await p.keyboard.press("Escape"); await sleep(120);
  await abrirGente(p);
  await p.evaluate(() => globalThis.__numinia.edicion.abrir()); await sleep(250);
  const antesG = await caja(p, "gente");
  await pulsar(p, "#editar-mover-gente");
  const sg = await silueta(p); cerca(sg, antesG, 3, "the silhouette of an open window starts where the window is");
  for (let i = 0; i < 6; i++) await p.keyboard.press("Shift+ArrowRight");
  await p.keyboard.press("Enter"); await sleep(200);
  const sgFin = await caja(p, "gente");
  if (!sgFin || !antesG || Math.abs(sgFin.x - Math.min(antesG.x + 6 * 5 * PASO_DISPOSICION, p.viewportSize().width - sgFin.w)) > 3) mal(`the open window did not follow the kept spot: ${JSON.stringify(antesG)} → ${JSON.stringify(sgFin)}`);
  await foto(p, "4-gente-abierta-movida");
  await p.evaluate(() => globalThis.__numinia.edicion.cerrar());
  await p.keyboard.press("Escape"); await sleep(200);
  if (await caja(p, "gente")) mal("People did not close");
  await abrirGente(p);
  cerca(await caja(p, "gente"), sgFin, 3, "People closed and opened again");

  // 10. a window that is not shown yet is measured for the silhouette (the Book is built but closed)
  await p.keyboard.press("Escape"); await sleep(150);
  await p.evaluate(() => globalThis.__numinia.edicion.abrir()); await sleep(250);
  await pulsar(p, "#editar-mover-libro");
  const sl = await silueta(p);
  if (!sl || sl.w < 200 || sl.h < 150) mal(`the Book's silhouette is too small to be real: ${JSON.stringify(sl)}`);
  await p.keyboard.press("Escape"); await sleep(100);
  r.libroSilueta = sl;
  if (await p.evaluate(() => { const l = document.getElementById("libro"); return !l.hidden || l.getClientRects().length > 0 || l.style.visibility === "hidden"; })) mal("measuring the closed Book left it shown or hidden-styled");
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

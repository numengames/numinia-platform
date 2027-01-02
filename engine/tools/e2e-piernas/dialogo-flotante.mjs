// e2e leg «dialogo-flotante» (A3): on a computer the conversation box (#dialogo) starts beside the person who talks to you, is grabbed by its
// head (the name), stays where it is dropped (also when the person walks off, and when the conversation is closed and opened again; kept as
// fractions in localStorage numinia.panel.dialogo), and a double click on the head brings it back beside them without covering them.
// A press on a button never drags it. Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Walks to Alma in the example adventure.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { yo } from "./_arnes.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const SHOTS = process.env.SHOTS;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const cerca = (a, b, t = 3) => Math.abs(a.x - b.x) <= t && Math.abs(a.y - b.y) <= t;

/** Walk with the keyboard until within `cerca` metres of (x, z) (held keys, re-aimed every step). */
async function caminar(p, x, z, cerca = 1.2, maxMs = 30000) {
  const t = Date.now();
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const corre = Math.max(Math.abs(dx), Math.abs(dz)) > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(100, Math.min(1500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
}
const caja = (p) => p.evaluate(() => { const b = document.getElementById("dialogo").getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; });
const estado = (p) => p.evaluate(() => { const d = document.getElementById("dialogo"); return { abierto: !d.hidden, anclado: d.classList.contains("anclado"), movido: d.classList.contains("movido"), guardado: localStorage.getItem("numinia.panel.dialogo") }; });
const abrirConversacion = async (p) => {
  await p.waitForFunction(() => /hablar con Alma/.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, { timeout: 8000 });
  await p.keyboard.press("KeyE");
  await p.waitForFunction(() => !document.getElementById("dialogo").hidden, null, { timeout: 5000 });
  await p.waitForTimeout(400); // anclar.ts places it on the next frames
};
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => { r.error = String(e); mal(`page error: ${String(e).split("\n")[0]}`); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 40000 });
  await p.waitForFunction(() => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"), null, { timeout: 10000 });
  const alma = await p.evaluate(() => globalThis.__numinia.session.features.cards().find((c) => c.feature === "pnj" && c.key === "alma").at);
  await caminar(p, alma.x, alma.z + 1.5);
  await abrirConversacion(p);

  // 1. by default it stands beside Alma
  const e0 = await estado(p), c0 = await caja(p);
  r.junto = { e0, c0 };
  if (!e0.anclado) mal("the box did not start beside the person (class «anclado»)");
  if (e0.guardado) mal("nothing should be kept before the player moves it");
  const cursor = await p.evaluate(() => getComputedStyle(document.getElementById("dialogo-nombre")).cursor);
  if (cursor !== "grab") mal(`the head shows no grab cursor (${cursor})`);

  // 2. drag by the name to the left, under the character card
  const h = await p.evaluate(() => { const b = document.getElementById("dialogo-nombre").getBoundingClientRect(); return { x: b.left + 8, y: b.top + b.height / 2 }; });
  const meta = { x: 60, y: 300 }; // free of the HUD pieces (the character card sits top left)
  await p.mouse.move(h.x, h.y); await p.mouse.down();
  await p.mouse.move(h.x + (meta.x - c0.x) / 2, h.y + (meta.y - c0.y) / 2, { steps: 5 });
  await p.mouse.move(h.x + (meta.x - c0.x), h.y + (meta.y - c0.y), { steps: 5 });
  await p.mouse.up();
  await p.waitForTimeout(300);
  const e1 = await estado(p), c1 = await caja(p);
  r.arrastre = { e1, c1 };
  if (!cerca(c1, meta, 4)) mal(`the drag did not put the box at ${JSON.stringify(meta)}: ${JSON.stringify(c1)}`);
  if (!e1.movido || e1.anclado) mal(`after the drop the box must be the player's, not anchored: ${JSON.stringify(e1)}`);
  const g = JSON.parse(e1.guardado ?? "null");
  if (!g || typeof g.fx !== "number" || typeof g.fy !== "number") mal(`the spot was not kept as fractions: ${e1.guardado}`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/dialogo-movido.png` });

  // 3. the person's place on the screen changes (we walk): the box stays
  await p.keyboard.down("KeyD"); await p.waitForTimeout(900); await p.keyboard.up("KeyD"); await p.waitForTimeout(300);
  const c2 = await caja(p);
  r.camino = c2;
  if (!cerca(c1, c2, 2)) mal(`the box moved with the person: ${JSON.stringify(c1)} → ${JSON.stringify(c2)}`);

  // 4. closed and opened again: the same spot
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.getElementById("dialogo").hidden, null, { timeout: 5000 });
  await caminar(p, alma.x, alma.z + 1.5);
  await abrirConversacion(p);
  const c3 = await caja(p);
  r.reabrir = c3;
  if (!cerca(c1, c3, 3)) mal(`the box did not come back to the player's spot: ${JSON.stringify(c1)} → ${JSON.stringify(c3)}`);

  // 5. a press on a button never drags (the answers and the close control)
  const antes = await caja(p);
  const b = await p.evaluate(() => { const x = document.querySelector("#dialogo .adios").getBoundingClientRect(); return { x: x.left + x.width / 2, y: x.top + x.height / 2 }; });
  await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 120, { steps: 6 }); await p.mouse.up();
  r.boton = await caja(p);
  if (!cerca(antes, r.boton, 1)) mal("a press on the close button dragged the box");
  if (!(await estado(p)).abierto) { /* mouse-up on the button after moving away is no click: it stays open */ mal("the conversation closed from a drag that started on a button"); }

  // 6. double click on the head: beside Alma again, without covering her
  const h2 = await p.evaluate(() => { const x = document.getElementById("dialogo-nombre").getBoundingClientRect(); return { x: x.left + 8, y: x.top + x.height / 2 }; });
  await p.mouse.dblclick(h2.x, h2.y);
  await p.waitForTimeout(500);
  const e4 = await estado(p), c4 = await caja(p);
  const cab = await p.evaluate((a) => globalThis.__numinia.view.puntoEnPantalla(a.x, 1.7, a.z), alma);
  r.vuelta = { e4, c4, cabeza: cab };
  if (!e4.anclado || e4.movido || e4.guardado) mal(`the double click did not hand the box back to the speaker: ${JSON.stringify(e4)}`);
  if (cerca(c4, c1, 6)) mal("the box did not leave the player's spot");
  if (cab && c4.x < cab.x + 30 && c4.x + c4.w > cab.x - 30 && c4.y < cab.y + 140 && c4.y + c4.h > cab.y - 40) mal(`the box covers Alma (head ${JSON.stringify(cab)}, box ${JSON.stringify(c4)})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/dialogo-junto.png` });
  await ctx.close();
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

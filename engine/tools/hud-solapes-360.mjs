// MIS-203 probe: on a 360 px wide phone, does any HUD button cover another, or the selected object's card (#ficha-objeto)?
// A browser, no GPU: it is NOT in `npm run gates`. Read-only: it measures, never edits the page. Run it with the corridor's plaza up:
//   node tools/hud-solapes-360.mjs [--url <plaza url>] [--espera <ms>] [--fotos <dir>]
// Sizes: 360x640 and 360x740, portrait, touch. States: (1) inside the world (the avatar chooser is answered with «Entrar»),
// (2) build mode really open (#panel-construir shown), (3) build mode with one block placed AND selected (constructor.estado.seleccionado
// is a real object id of the world and its card #ficha-objeto is on screen). A state that did not really happen is a FAIL of the harness
// («STATE NOT REACHED»), never a green. Exit code 1 when a frame or button overlaps another, leaves the screen, the card is covered,
// a touch target is under 44 px, or a state was not reached.
// A control that is not on the screen is not measured: clipped away by a scrolling or overflow:hidden ancestor, inside a [hidden],
// inert or aria-hidden branch, closed dialog, opacity 0 or pointer-events:none. A control clipped only in part is measured by the part that shows.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const URL_ = arg("url", "http://127.0.0.1:5173/?webgl2"), ESPERA = +arg("espera", "12000"), FOTOS = arg("fotos", "");
const PW = process.env.PW_CORE ?? new URL("../node_modules/playwright-core", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)(PW);
const TAMANOS = [{ n: "movil-360x640", w: 360, h: 640 }, { n: "movil-360x740", w: 360, h: 740 }];

// runs in the page
const sonda = () => {
  // the rectangle of `e` that really reaches the screen (`completo` = its whole box), or null when something hides all of it
  const visible = (e) => {
    const r0 = e.getBoundingClientRect();
    if (r0.width < 2 || r0.height < 2) return null;
    let l = r0.left, t = r0.top, r = r0.right, b = r0.bottom;
    for (let a = e; a && a.nodeType === 1; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0 || (a === e && cs.pointerEvents === "none")) return null;
      if (a.hidden || a.inert || a.getAttribute("aria-hidden") === "true" || (a.tagName === "DIALOG" && !a.open)) return null;
      if (a !== e && (cs.overflowX !== "visible" || cs.overflowY !== "visible")) {
        const c = a.getBoundingClientRect();
        if (cs.overflowX !== "visible") { l = Math.max(l, c.left); r = Math.min(r, c.right); }
        if (cs.overflowY !== "visible") { t = Math.max(t, c.top); b = Math.min(b, c.bottom); }
      }
    }
    if (r - l < 2 || b - t < 2) return null;
    return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t, completo: r0 };
  };
  const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
  const cruce = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const nombre = (e) => (e.id ? `#${e.id}` : e.tagName.toLowerCase()) + ":" + (e.getAttribute("aria-label") || e.textContent || e.title || "").trim().replace(/\s+/g, " ").slice(0, 18);
  const marcos = [];
  for (const e of document.body.children) {
    if (["CANVAS", "SCRIPT", "STYLE"].includes(e.tagName) || e.classList.contains("solo-lector") || ["fundido", "carga", "joy"].includes(e.id)) continue;
    const cs = getComputedStyle(e); if (cs.position !== "fixed" && cs.position !== "absolute") continue;
    const r = visible(e); if (!r || (!e.textContent.trim() && !e.querySelector("canvas,svg,button,input"))) continue;
    marcos.push({ id: e.id || e.className || e.tagName, r });
  }
  const botones = [...document.querySelectorAll("button,a[href],input,select,[role=button]")].map((e) => ({ e, r: visible(e) })).filter((x) => x.r);
  const out = { marcos: [], botones: [], ficha: [], fuera: [], pequenos: [], tieneFicha: false, nBotones: botones.length };
  for (let i = 0; i < marcos.length; i++) for (let j = i + 1; j < marcos.length; j++) if (cruce(marcos[i].r, marcos[j].r)) out.marcos.push(`${marcos[i].id} ${JSON.stringify(R(marcos[i].r))} × ${marcos[j].id} ${JSON.stringify(R(marcos[j].r))}`);
  for (let i = 0; i < botones.length; i++) for (let j = i + 1; j < botones.length; j++) {
    const a = botones[i].e, b = botones[j].e;
    if (a.contains(b) || b.contains(a) || (a.closest("#minimapa") && b.closest("#minimapa"))) continue;
    if (cruce(botones[i].r, botones[j].r)) out.botones.push(`${nombre(a)} × ${nombre(b)}`);
  }
  // the selected object's card against every button that is not inside it
  const ficha = document.getElementById("ficha-objeto"), rf = ficha && visible(ficha);
  out.tieneFicha = !!rf;
  if (rf) for (const x of botones) if (!ficha.contains(x.e) && cruce(rf, x.r)) out.ficha.push(`#ficha-objeto ${JSON.stringify(R(rf))} × ${nombre(x.e)} ${JSON.stringify(R(x.r))}`);
  out.fuera = botones.filter((x) => x.r.left < -1 || x.r.top < -1 || x.r.right > innerWidth + 1 || x.r.bottom > innerHeight + 1).map((x) => `${nombre(x.e)} ${JSON.stringify(R(x.r))}`);
  out.pequenos = botones.filter((x) => x.r.completo.width < 44 || x.r.completo.height < 44).map((x) => `${nombre(x.e)} ${Math.round(x.r.completo.width)}×${Math.round(x.r.completo.height)}`);
  return out;
};

// the state the world is really in (also runs in the page)
const leer = () => {
  const n = globalThis.__numinia, vis = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && getComputedStyle(e).display !== "none"; };
  const sel = n?.constructor?.estado?.seleccionado ?? "";
  return {
    dentro: !!n?.probe?.done && n.session.entity >= 0, eligiendo: !!document.getElementById("elegir-avatar-panel")?.open,
    carga: vis("carga"), puede: !!n?.constructor?.estado?.puede, panelConstruir: vis("panel-construir"), sel,
    enMundo: !!sel && n.session.features.stateOf("objetos").has(sel), ficha: vis("ficha-objeto"), objetos: n?.session?.features?.stateOf("objetos")?.size ?? -1,
  };
};

const navegador = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: (process.env.CHROME_ARGS ?? "--enable-unsafe-swiftshader --use-angle=swiftshader").split(" ").filter(Boolean) });
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
let mal = 0;
for (const t of TAMANOS) {
  const ctx = await navegador.newContext({ viewport: { width: t.w, height: t.h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errores = []; p.on("pageerror", (e) => errores.push(String(e).slice(0, 160)));
  // a lost WebGPU device leaves the canvas black while the HUD (plain DOM) still measures clean: that is a FAIL, never a green
  let sinEscena = 0; p.on("console", (m) => { if (/Device Lost/i.test(m.text())) sinEscena++; });
  await p.goto(URL_, { waitUntil: "load" });
  // really go in: answer the avatar chooser, then wait for the session, the build permission and the loading cover to be gone
  let entrado = false, motivo = "";
  try {
    // the chooser opens AFTER probe.done: wait for it (a world without the chooser simply never shows it)
    await p.waitForFunction(() => globalThis.__numinia?.probe?.done, null, { timeout: ESPERA * 3 });
    await p.waitForSelector("#elegir-avatar-panel[open]", { timeout: ESPERA }).catch(() => {});
    if (await p.evaluate(() => !!document.getElementById("elegir-avatar-panel")?.open)) { await p.click("#elegir-avatar-entrar"); await p.waitForFunction(() => !document.getElementById("elegir-avatar-panel")?.open, null, { timeout: 10000 }); }
    await p.waitForFunction(() => { const n = globalThis.__numinia, c = document.getElementById("carga"); return !!n?.probe?.done && n.session.entity >= 0 && n.constructor.estado.puede && (!c || c.hidden || getComputedStyle(c).display === "none"); }, null, { timeout: ESPERA * 3 });
    entrado = true;
  } catch (e) { motivo = String(e.message).split("\n")[0]; }
  await p.waitForTimeout(1500);
  const pasos = [
    ["-carga", "inside the world", async () => {}, (s) => s.dentro && !s.eligiendo && !s.carga],
    ["-construir", "build mode open", async () => { await p.evaluate(() => { const b = document.getElementById("construir"); if (document.getElementById("panel-construir")?.hidden && b) b.click(); }); }, (s) => s.panelConstruir && s.puede],
    ["-ficha", "block placed and selected", async () => {
      await p.evaluate(() => { const n = globalThis.__numinia, me = n.session.selfPosition(1); n.constructor.colocarEn("bloque", { x: me.x + 1, y: 0, z: me.z - 3 }); });
      await p.waitForFunction(() => { const n = globalThis.__numinia, s = n.constructor.estado.seleccionado; return !!s && n.session.features.stateOf("objetos").has(s) && !document.getElementById("ficha-objeto").hidden; }, null, { timeout: 8000 }).catch(() => {});
    }, (s) => s.enMundo && s.ficha],
  ];
  for (const [sufijo, que, ir, ok] of pasos) {
    if (entrado) await ir();
    await p.waitForTimeout(1500);
    const s = entrado ? await p.evaluate(leer) : null;
    const r = await p.evaluate(sonda);
    const sinEstado = !entrado || !ok(s);
    const bad = r.marcos.length + r.botones.length + r.ficha.length + r.fuera.length + r.pequenos.length + (sinEstado ? 1 : 0) + (sinEscena ? 1 : 0);
    mal += bad;
    console.log(`${bad ? "FAIL" : "ok  "} ${t.n}${sufijo}: ${r.marcos.length} frame overlaps, ${r.botones.length} button overlaps, ${r.ficha.length} over the object card, ${r.fuera.length} off screen, ${r.pequenos.length} under 44 px, ${r.nBotones} controls measured${sinEstado ? `, STATE NOT REACHED (${que})` : ""}${sinEscena ? ", SCENE NOT DRAWN (WebGPU device lost)" : ""}`);
    console.log(`     state ${JSON.stringify(s)}${motivo ? ` entry: ${motivo}` : ""}${errores.length ? ` pageerrors: ${errores.join(" | ")}` : ""}`);
    for (const l of [...r.marcos, ...r.botones, ...r.ficha, ...r.fuera]) console.log(`     ${l}`);
    for (const l of r.pequenos) console.log(`     small: ${l}`);
    if (FOTOS) await p.screenshot({ path: `${FOTOS}/hud360-${t.n}${sufijo}.jpg`, type: "jpeg", quality: 80 });
  }
  await ctx.close();
}
await navegador.close();
console.log(mal ? `\n${mal} problem(s)` : "\nHUD clean at 360 px");
process.exit(mal ? 1 : 0);

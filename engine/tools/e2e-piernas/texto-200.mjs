// e2e leg V11A «texto-200»: with «Text size» at 200 % the interface stays usable on a phone (390x844) and on a desktop
// (1280x720). At each size the settings, the chat and the game menu are opened (the ones that are on screen) and the leg
// checks: the page has no horizontal overflow, every visible control has an accessible name, every control is inside
// the viewport (or inside a panel that scrolls on its own), and the action buttons are still >= 44 px touch targets.
// Also records the layout cost and the mean frame time at 100 % and at 200 % (measured, no budget). Leaves the setting at
// its default. Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Prints JSON; exit 0 only when everything is right.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const out = { errors, tamanos: {}, coste: {} };
let ok = true;

/** Runs in the page: audits every visible control. */
function auditar(raiz) {
  const nombre = (e) => (e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") && [...e.getAttribute("aria-labelledby").split(" ")].map((i) => document.getElementById(i)?.textContent ?? "").join(" ") || (e.labels && [...e.labels].map((l) => l.textContent).join(" ")) || e.textContent || e.getAttribute("title") || e.getAttribute("placeholder") || "").trim();
  const visible = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0 && r.width > 0 && r.height > 0 && !e.closest("[hidden]") && !e.closest("canvas"); };
  const scrollable = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) return true; } return false; };
  const id = (e) => { const r = e.getBoundingClientRect(); return (e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : "")) + " «" + (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 24) + "» [" + Math.round(r.left) + "," + Math.round(r.top) + " " + Math.round(r.width) + "x" + Math.round(r.height) + "] in " + (e.closest("[id]")?.id ?? "?"); };
  const cs = [...document.querySelectorAll("button, input, select, textarea, a[href], [role=button], [role=tab], summary")].filter(visible);
  const sinNombre = cs.filter((e) => !nombre(e)).map(id);
  const fuera = cs.filter((e) => { const r = e.getBoundingClientRect(); const dentro = r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; return !dentro && !scrollable(e); }).map(id);
  const chicos = [...document.querySelectorAll("#acciones button, #menu-abrir, #ajustes-abrir, #chat-boton, #chat-pill, #mas, #accion")].filter(visible).filter((e) => { const r = e.getBoundingClientRect(); const z = parseFloat(getComputedStyle(document.body).zoom) || 1; return Math.min(r.width, r.height) / 1 < 43.5 / 1 && Math.min(r.width, r.height) * z < 43.5; }).map((e) => id(e) + " " + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height));
  // absolute rule (V11C): inside the panel named by `raiz`, every button/menu entry is >= 44 px on both sides and reachable
  const dentro = raiz ? cs.filter((e) => e.closest(raiz) && e.tagName !== "A" && e.type !== "file") : [];
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const chicosAbs = dentro.filter((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) * z < 43.5; }).map((e) => id(e) + " " + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height));
  const fueraAbs = dentro.filter((e) => fuera.includes(id(e))).map(id);
  const de = document.documentElement;
  return { raiz: raiz ?? null, dentro: dentro.length, chicosAbs, fueraAbs, controles: cs.length, desbordaX: de.scrollWidth > innerWidth + 1, scrollW: de.scrollWidth, ancho: innerWidth, sinNombre, fuera, chicos };
}

async function pagina(w, h, movil) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.ajustes && !!document.getElementById("ajustes-abrir"), null, { timeout: 40000 });
  await sleep(1500);
  return { p, ctx };
}

try {
  for (const [nombre, w, h, movil] of [["390x844", 390, 844, true], ["1280x720", 1280, 720, false]]) {
    const { p, ctx } = await pagina(w, h, movil);
    const r = { escala: null, paneles: {} };
    const poner = (v) => p.evaluate((x) => globalThis.__numinia.ajustes.set("accesibilidad.escalaTexto", x), v);
    // layout cost and mean frame time at 100 % and 200 %
    const medir = (v) => p.evaluate(async (x) => {
      globalThis.__numinia.ajustes.set("accesibilidad.escalaTexto", x);
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const t0 = performance.now();
      for (let i = 0; i < 60; i++) { document.documentElement.style.setProperty("--escala-texto", String((x + (i % 2) * 25) / 100)); void document.body.offsetHeight; }
      const layout = (performance.now() - t0) / 60;
      document.documentElement.style.setProperty("--escala-texto", String(x / 100));
      const marcas = []; await new Promise((res) => { let n = 0, ult = performance.now(); const f = (t) => { marcas.push(t - ult); ult = t; if (++n < 90) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      marcas.shift(); marcas.sort((a, b) => a - b);
      return { layoutMs: +layout.toFixed(3), frameMediaMs: +(marcas.reduce((a, b) => a + b, 0) / marcas.length).toFixed(2), frameP95Ms: +marcas[Math.floor(marcas.length * 0.95)].toFixed(2) };
    }, v);
    out.coste[nombre] = { "100": await medir(100), "200": await medir(200) };
    r.escala = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--escala-texto"));
    r.cuerpoPx = await p.evaluate(() => getComputedStyle(document.body).fontSize);
    // one walk through the screens at a given scale: the page, the game menu, the settings (an entry of the menu), the chat
    const recorrido = async () => {
      const o = { base: await p.evaluate(auditar) };
      const soltar = () => p.evaluate(() => document.activeElement?.blur?.());
      await soltar(); await p.click("#menu-abrir"); await sleep(600); // O opens Settings itself
      o.menu = { ...(await p.evaluate(auditar, "#menu-lista")), abierto: (await p.getAttribute("#menu-abrir", "aria-expanded")) === "true" };
      const ent = p.locator("#ajustes-abrir").first();
      if (await ent.count() && await ent.isVisible()) { await ent.click().catch(() => {}); await sleep(600); }
      o.ajustes = { ...(await p.evaluate(auditar)), abierto: await p.evaluate(() => !!document.querySelector("#ajustes[open]")) };
      // every settings category (the world panels — environment, avatar, world card — live in these cards): open each and audit it
      const cats = await p.evaluate(() => [...document.querySelectorAll('#ajustes nav [role="tab"]')].filter((b) => b.getClientRects().length > 0).map((b) => b.dataset.cat).filter(Boolean).slice(0, 8));
      for (const c of cats) {
        await p.locator(`#ajustes nav [role="tab"][data-cat="${c}"]`).first().click().catch(() => {}); await sleep(300);
        o["cat:" + c] = { ...(await p.evaluate(auditar)), abierto: await p.evaluate(() => !!document.querySelector("#ajustes[open]")) };
      }
      await p.keyboard.press("Escape"); await sleep(400);
      await soltar();
      // the avatar chooser (opened from «Tú» in the plaza): audited on its own, with the absolute 44 px rule
      const hayAvatar = await p.evaluate(() => { const a = globalThis.__numinia.avatar; if (!a) return false; a.abrirSelector(); return true; });
      await sleep(400);
      // the chooser is a <dialog> now (open attribute); older builds used a class
      o.avatar = { ...(await p.evaluate(auditar, "#avatar-panel")), abierto: hayAvatar && await p.evaluate(() => { const e = document.querySelector("#avatar-panel"); return !!e && (e.open === true || e.classList.contains("abierto")); }) };
      await p.evaluate(() => globalThis.__numinia.avatar?.cerrarSelector()); await sleep(200);
      // the hidden desktop «Chat» button comes first in the DOM on a phone, so only a VISIBLE opener counts
      const pill = p.locator("#chat-pill:visible, #chat-boton:visible").first();
      if (await pill.count()) await pill.click().catch(() => {}); else await p.keyboard.press("Enter");
      await sleep(600);
      o.chat = { ...(await p.evaluate(auditar)), abierto: await p.evaluate(() => { const f = document.getElementById("chat-texto"); return !!f && f.getBoundingClientRect().height > 0 && !f.closest("[hidden]") && getComputedStyle(f).visibility !== "hidden"; }) };
      await p.keyboard.press("Escape"); await sleep(300);
      return o;
    };
    await poner(100); await sleep(300);
    const cien = await recorrido();
    await poner(200); await sleep(400);
    r.cuerpoPx200 = await p.evaluate(() => getComputedStyle(document.body).fontSize);
    r.escalaFinal = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--escala-texto"));
    const dos = await recorrido();
    // what is NEW at 200 % compared with 100 % (the same screen): controls outside the viewport, touch targets that shrank, nameless controls
    const norma = (x) => x.replace(/\[[^\]]*\]/, "").replace(/ \d+x\d+$/, "");
    const nuevo = (a, b) => (a ?? []).filter((x) => !(b ?? []).some((y) => norma(y) === norma(x)));
    r.paneles = {};
    // absolute rule, at 100 % and at 200 %: the game menu and the avatar chooser have no control under 44 px and none out of reach
    for (const [esc, rec] of [["100", cien], ["200", dos]]) {
      for (const k of ["menu", "avatar"]) {
        const a = rec[k];
        if (!a || !a.abierto || a.dentro === 0) { ok = false; (r.fallo ??= []).push(`${k}@${esc}:no-abrio`); continue; }
        if (a.chicosAbs.length || a.fueraAbs.length) { ok = false; (r.fallo ??= []).push(`${k}@${esc}:44px`); (r.abs ??= {})[`${k}@${esc}`] = { chicos: a.chicosAbs, fuera: a.fueraAbs }; }
      }
    }
    for (const k of Object.keys(dos)) {
      const a = dos[k], b = cien[k]; if (!b) continue;
      r.paneles[k] = { abierto: a.abierto, desbordaX: a.desbordaX, sinNombre: a.sinNombre, fueraNuevos: nuevo(a.fuera, b.fuera), chicosNuevos: nuevo(a.chicos, b.chicos), fuera100: b.fuera.length, chicos100: b.chicos.length };
      if (a.desbordaX || a.sinNombre.length || r.paneles[k].fueraNuevos.length || r.paneles[k].chicosNuevos.length) { ok = false; (r.fallo ??= []).push(k); }
      if (k !== "base" && !k.startsWith("cat:") && a.abierto === false) { ok = false; (r.fallo ??= []).push(k + ":no-abrio"); }
    }
    if (r.cuerpoPx200 !== "26px") { ok = false; (r.fallo ??= []).push("body-font " + r.cuerpoPx200); }
    await poner(100); // leave the default
    out.tamanos[nombre] = r;
    await ctx.close();
  }
} catch (e) { out.error = String(e).split("\n")[0]; ok = false; }
if (errors.length) ok = false;
await browser.close();
out.ok = ok;
console.log(JSON.stringify(out));
process.exit(ok ? 0 : 1);

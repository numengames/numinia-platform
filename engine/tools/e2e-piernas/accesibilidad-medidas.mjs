// e2e-tiempo: 600
// e2e leg «accesibilidad-medidas»: contrast, focus mark, touch size and focus return, measured in every panel.
// The panels of «accesibilidad-nombres» and the rest (1280x720 with a mouse, 390x844 touch phone), plus their tabs.
// Both views walk the same panels, each from a fresh page; a panel that does not open is a failure, never a silence.
// MEDIDAS_VISTA=escritorio|movil and MEDIDAS_PANEL=<name> narrow a run while working; MEDIDAS_DETALLE=1 lists the unmeasured.
// In each state it FAILS on:
//   - text below 4.5:1 (3:1 when large: ≥ 24 px, or ≥ 18.66 px bold),
//   - a control reached with Tab that looks the same focused and not focused,
//   - on the phone, a control whose touch box is under 44 px on a side,
//   - a panel opened from the keyboard that does not give the focus back when it closes.
// Contrast: opacity, CSS gradients and the noise grain of the paper are composed and measured. Over the 3D scene the
// backdrop is bounded between black and white; when the bounds disagree, or a picture is behind, the text is counted
// as «unmeasured», never as passing. MEDIDAS_ROMPER=1 plants a light grey text and a 20 px button (must be red).
// Reads BASE like the other legs; prints JSON; exit 0 only when nothing is found. SHOTS=<dir> saves a picture per state.
import { createRequire } from "node:module";
import { existsSync, mkdirSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";
import { teclas } from "../../apps/plaza/teclas.ts";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

/** Allowed offenders, each with its reason. `kind` is contrast | focus | size | return. */
const EXCEPTIONS = [];

/** Installed in the page: the measurements. */
function install() {
  const CONTROLS = "button, input:not([type=hidden]), select, textarea, a[href], summary, [role=button], [role=tab], [role=menuitem], [role=checkbox], [role=switch]";
  const name = (e) => {
    const parts = [];
    for (let n = e, i = 0; n && n.nodeType === 1 && i < 3; n = n.parentElement, i++) {
      if (n.id) { parts.unshift(`#${n.id}`); break; }
      parts.unshift(n.tagName.toLowerCase() + [...n.classList].slice(0, 2).map((c) => `.${c}`).join(""));
    }
    return parts.join(" > ");
  };
  const visible = (e) => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest("[inert]")) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (css) => { // any CSS colour → [r, g, b, a]
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#000"; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const lum = (c) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  function contrast() {
    const bad = [], unmeasured = [];
    let measured = 0;
    const seen = new Set();
    const hit = document.createElement("style"); hit.textContent = "*{pointer-events:auto!important}"; document.head.append(hit);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const texts = [];
    for (let t = walker.nextNode(); t; t = walker.nextNode()) if (/[\p{L}\p{N}]/u.test(t.data)) texts.push([t.parentElement, t.data]);
    for (const f of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]), textarea, select")) texts.push([f, f.value || f.placeholder || ""]);
    for (const [e, text] of texts) {
      if (!e || seen.has(e) || !text.trim() || e.closest("script, style, option, canvas, svg, :disabled, [aria-disabled=true]")) continue;
      if (e.checkVisibility()) e.scrollIntoView({ block: "nearest", inline: "nearest" }); // a long panel is read by scrolling
      if (!visible(e)) continue;
      seen.add(e);
      const s = getComputedStyle(e);
      const faded = (x) => { let o = 1; for (let n = x; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
      let image = false, scene = false;
      // what is painted under the middle of the text, siblings included (a paper sheet behind a page), nearest first
      const r = e.getBoundingClientRect();
      const stack = document.elementsFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1));
      const from = stack.indexOf(e);
      if (from < 0) continue; // covered or scrolled out of sight: nobody reads it in this state
      const layers = []; // each one: the colours it may paint (several for a gradient)
      for (const under of stack.slice(from)) {
        if (/^(CANVAS|IMG|VIDEO)$/.test(under.tagName)) { if (under.tagName === "CANVAS") scene = true; else image = true; break; }
        const c = getComputedStyle(under), o = faded(under), dim = (v) => [v[0], v[1], v[2], v[3] * o];
        const bg = dim(rgba(c.backgroundColor));
        const found = [];
        if (c.backgroundImage !== "none") {
          const stops = c.backgroundImage.includes("-gradient(") ? c.backgroundImage.replace(/url\("(?:[^"\\]|\\.)*"\)/g, "").match(/(rgba?|color|oklab|oklch)\([^()]*\)/g) : null;
          if (stops) found.push(stops.map((x) => dim(rgba(x))));
          if (c.backgroundImage.includes("feTurbulence")) found.unshift([[0, 0, 0, 0], dim([20, 18, 15, 0.05])]); // paper grain
          else if (c.backgroundImage.includes("url(") && o > 0) image = true;
        }
        layers.push(...found);
        if (bg[3] > 0) layers.push([bg]);
        if (bg[3] >= 0.999 || found.some((l) => l.every((x) => x[3] >= 0.999))) break;
      }
      const row = { el: name(e), text: text.trim().slice(0, 30), color: s.color };
      const size = parseFloat(s.fontSize), need = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5;
      if (image) { unmeasured.push({ ...row, why: "image" }); continue; }
      const fg = rgba(s.color); fg[3] *= faded(e);
      if (fg[3] < 0.05) continue; // not painted
      let under = [[0, 0, 0], [255, 255, 255]];
      for (let i = layers.length - 1; i >= 0; i--) under = [...new Map(under.flatMap((u) => layers[i].map((l) => over(l, u))).map((u) => [u.map(Math.round).join(), u])).values()].sort((x, y) => lum(x) - lum(y)).filter((_, j, all) => j < 8 || j >= all.length - 8);
      const pairs = under.map((bg) => ({ bg: lum(bg), fg: lum(over(fg, bg)) }));
      const all = pairs.map((p) => ratio(p.fg, p.bg)), worst = Math.min(...all), best = Math.max(...all);
      const oneSide = pairs.every((p) => p.fg >= p.bg) || pairs.every((p) => p.fg <= p.bg);
      if (oneSide && worst >= need) measured++;
      else if (best < need) { measured++; bad.push({ ...row, detail: `${best.toFixed(2)} < ${need}` }); }
      else unmeasured.push({ ...row, why: scene ? "scene" : "varies" });
    }
    hit.remove();
    return { bad, measured, unmeasured };
  }

  function sizes() {
    const bad = [];
    let measured = 0;
    for (const e of document.querySelectorAll(CONTROLS)) {
      if (e.disabled || !visible(e)) continue;
      if (e.tagName === "A" && getComputedStyle(e).display === "inline" && e.parentElement.textContent.trim() !== e.textContent.trim()) continue; // a link inside a sentence
      measured++;
      // a checkbox is touched through its label too
      const boxes = [e, ...(e.labels ?? [])].map((x) => x.getBoundingClientRect());
      const w = Math.max(...boxes.map((r) => r.width)), h = Math.max(...boxes.map((r) => r.height));
      if (w < 43.5 || h < 43.5) bad.push({ el: name(e), text: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 30), detail: `${Math.round(w)}x${Math.round(h)}` });
    }
    return { bad, measured };
  }

  const look = (e) => [e, e.parentElement, e.nextElementSibling, ...(e.labels ?? [])].filter(Boolean).map((x) => {
    const s = getComputedStyle(x);
    return [s.outlineStyle === "none" || s.outlineWidth === "0px" ? "" : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, s.boxShadow, s.borderColor, s.borderWidth, s.backgroundColor, s.color, s.textDecorationLine, s.transform, s.filter].join("|");
  }).join("~") + ["::before", "::after"].map((p) => { const s = getComputedStyle(e, p); return `${s.content}|${s.borderStyle} ${s.borderColor}|${s.boxShadow}|${s.backgroundColor}`; }).join("~");

  /** After a Tab: does the focused control look different from itself without the focus? */
  async function focusMark() {
    const e = document.activeElement;
    if (!e || e === document.body || !e.matches(`${CONTROLS}, [tabindex]`) || e.tagName === "CANVAS" || !visible(e)) return null;
    const still = document.createElement("style"); still.textContent = "*{transition:none!important}"; document.head.append(still);
    const on = look(e); e.blur(); const off = look(e); e.focus({ preventScroll: true, focusVisible: true }); still.remove();
    return { el: name(e), text: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 30), marked: on !== off, detail: "no focus mark" };
  }

  globalThis.__medidas = { contrast, sizes, focusMark, name, visible };
}

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const result = { ok: true, errors: [], passes: {}, totals: { contrast: 0, focus: 0, size: 0, return: 0 }, unmeasured: 0, offenders: [], excepted: [] };
const seen = new Set(), unmeasured = new Map();

function report(kind, row, state) {
  const k = `${kind}|${row.el}|${row.text}`;
  if (seen.has(k)) return;
  seen.add(k);
  const line = `${kind} · ${row.el} · «${row.text}» · ${row.detail}${row.color ? ` · ${row.color}` : ""}  [${state}]`;
  const exc = EXCEPTIONS.find((x) => x.kind === kind && x.el.test(row.el));
  if (exc) result.excepted.push(`${line} — ${exc.why}`);
  else { result.offenders.push(line); result.totals[kind]++; }
}

async function audit(page, view, panel, touch) {
  const state = `${view} · ${panel}`;
  if (process.env.MEDIDAS_ROMPER) await page.evaluate(() => {
    if (document.getElementById("medidas-roto")) return;
    const d = document.createElement("div"); d.id = "medidas-roto";
    d.style.cssText = "position:fixed;left:8px;top:40%;z-index:2147483647;background:#fff;pointer-events:auto";
    d.innerHTML = '<span style="color:#bbb">sabotage grey text</span><button style="width:20px;height:20px;min-width:0;min-height:0;padding:0">x</button>';
    (document.querySelector("dialog[open]") ?? document.body).append(d);
  });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${state.replace(/[^\p{L}\p{N}]+/gu, "-")}.png` });
  const c = await page.evaluate(() => globalThis.__medidas.contrast());
  for (const row of c.bad) report("contrast", row, state);
  for (const row of c.unmeasured) unmeasured.set(`${row.el}|${row.text}`, `${row.why} · ${row.el} · «${row.text}» · ${row.color}  [${state}]`);
  let sizes = { measured: 0, bad: [] };
  if (touch) { sizes = await page.evaluate(() => globalThis.__medidas.sizes()); for (const row of sizes.bad) report("size", row, state); }
  // Tab until the focus comes round (or 60 steps)
  const walked = new Set();
  let repeats = 0;
  for (let i = 0; i < 60 && repeats < 3; i++) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate(() => globalThis.__medidas.focusMark());
    if (!f) continue;
    const k = `${f.el}|${f.text}`;
    if (walked.has(k)) { repeats++; continue; }
    walked.add(k);
    if (!f.marked) report("focus", f, state);
  }
  await page.evaluate(() => document.activeElement?.blur?.());
  result.passes[state] = { contrast: c.measured, unmeasured: c.unmeasured.length, sizes: sizes.measured, tabbed: walked.size };
}

/** A panel: the element that proves it is open, and its doors (a button on screen, a key, or the hidden button). */
const PANELS = [
  { name: "ajustes", root: "#ajustes[open]", buttons: ["#menu-abrir"], then: "#ajustes-abrir", keys: [teclas.principal("menu")] },
  { name: "menu", root: "#menu-lista[open]", buttons: ["#menu-abrir"] },
  { name: "menu-juego", root: "#menu-juego[open]", buttons: ["#menu-abrir"], then: "#menu-juego-abrir" },
  { name: "teclas", root: "#teclas", keys: [teclas.principal("ayuda")] },
  { name: "construir", root: "#panel-construir", buttons: ["#construir"], keys: [teclas.principal("construir")] },
  { name: "bolsa", root: "#inventario", buttons: ["#inventario-abrir"], keys: [teclas.principal("bolsa")] },
  { name: "aventuras", root: '#libro-area[aria-labelledby="libro-tab-aventuras"]', buttons: ["#misiones"], then: '#libro-area [data-sel="ir-aventuras"]', keys: [teclas.principal("misiones")] },
  { name: "mapa", root: '#libro-area[aria-labelledby="libro-tab-mapa"]', keys: [teclas.principal("mapa")] },
  { name: "personaje", root: "#ficha", buttons: ["#hud-personaje-abrir"], keys: [teclas.principal("ficha")] },
  { name: "chat", root: "#chat-form", buttons: ["#chat-pill", "#chat-boton"], keys: [teclas.principal("chat")] },
  { name: "gente", root: "#gente[open]", buttons: ["#gente-abrir"], keys: [teclas.principal("gente")] },
  { name: "cerca", root: "#lista-gente[open]", keys: [teclas.principal("gente")], afterKey: "#gente-buscar" },
  { name: "avisos", root: "#avisos-centro", buttons: ["#avisos-abrir"], keys: [teclas.principal("avisos")] },
  { name: "frases", root: "#frases", buttons: ["#frases-abrir"], keys: [teclas.principal("frases")], hidden: "#frases-abrir" },
  { name: "camara", root: "#camara-panel[open]", buttons: ["#camara-abrir"], keys: [teclas.principal("camara")] },
  { name: "entorno", root: "#panel-entorno", buttons: ["#entorno-abrir"], hidden: "#entorno-abrir" },
  { name: "funcionalidades", root: "#panel-funcionalidades", buttons: ["#funcionalidades-abrir"], hidden: "#funcionalidades-abrir" },
];
/** Panels one view does not have, with the reason. */
const ONLY = [{ name: "mas", root: "#mas-menu", buttons: ["#mas"], view: "movil", why: "the «…» button belongs to the touch controls" }];

const onScreen = (page, selector) => page.evaluate((q) => { const e = document.querySelector(q); return !!e && globalThis.__medidas.visible(e); }, selector);

async function fresh(page) {
  await page.goto(BASE);
  await page.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  await sleep(1500);
  await page.evaluate(install);
}

/** Opens a panel; returns the door used, or null when its root never showed up. */
async function open(page, p, touch) {
  const shown = async () => { for (let i = 0; i < 20; i++) { if (await onScreen(page, p.root)) return true; await sleep(150); } return false; };
  for (const b of p.buttons ?? []) {
    if (!(await onScreen(page, b))) continue;
    await (touch ? page.tap(b, { timeout: 3000 }) : page.click(b, { timeout: 3000 })).catch(() => {});
    if (p.then) await (touch ? page.tap(p.then, { timeout: 3000 }) : page.click(p.then, { timeout: 3000 })).catch(() => {});
    if (await shown()) return b;
  }
  for (const k of p.keys ?? []) {
    await page.keyboard.press(k);
    if (p.afterKey) {
      await (touch ? page.tap(p.afterKey, { timeout: 4000 }) : page.click(p.afterKey, { timeout: 4000 }));
    }
    if (await shown()) return `key ${k}`;
  }
  if (p.hidden) { // no door on this screen: the panel is still measured in this layout
    await page.evaluate((q) => document.querySelector(q)?.click(), p.hidden);
    if (await shown()) return "script (no button on this screen)";
  }
  return null;
}

/** The panel, then each other tab it shows. */
async function auditPanel(page, view, panel, touch) {
  await audit(page, view, panel, touch);
  for (const tab of await page.$$("[role=tab]")) {
    if (!(await tab.isVisible()) || (await tab.getAttribute("aria-selected")) === "true") continue;
    const label = (await tab.innerText()).trim().slice(0, 20);
    const failed = await (touch ? tab.tap({ timeout: 1500 }) : tab.click({ timeout: 1500 })).then(() => null, (e) => String(e).replace(/\n/g, " ").match(/<[^<>]*> (from <[^<>]*>[^-]*)?intercepts pointer events/)?.[0] ?? String(e).split("\n")[0]);
    if (failed) { result.errors.push(`${view} · ${panel}: tab «${label}» could not be pressed: ${failed}`); continue; }
    await sleep(300);
    await audit(page, view, `${panel} · tab ${label}`, touch);
  }
}

/** Open from the keyboard, close with Escape: the focus must be back on the opener. */
async function focusReturns(page, view, p) {
  let opener = null;
  for (const b of p.buttons ?? []) if (await onScreen(page, b)) { opener = await page.$(b); break; }
  if (!opener) return "not measured: no button on this screen";
  await opener.focus();
  await page.keyboard.press("Enter");
  if (p.then) {
    const entry = page.locator(p.then);
    await entry.waitFor({ timeout: 4000 });
    await entry.press("Enter");
  }
  await sleep(500);
  if (!(await onScreen(page, p.root))) return "not measured: Enter did not open it";
  await page.keyboard.press("Escape");
  await sleep(400);
  const r = await opener.evaluate((o) => {
    const a = document.activeElement, m = globalThis.__medidas;
    return { el: m.name(o), text: (o.textContent || o.getAttribute("aria-label") || "").trim().slice(0, 30), back: a === o || (!m.visible(o) && a !== document.body && m.visible(a)), detail: `focus left on ${a ? m.name(a) : "nothing"}` };
  });
  if (!r.back) report("return", r, `${view} · ${p.name}`);
  return r.back ? "back" : "lost";
}

const VIEWS = [
  ["escritorio", { viewport: { width: 1280, height: 720 } }],
  ["movil", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }],
].filter(([v]) => !process.env.MEDIDAS_VISTA || v === process.env.MEDIDAS_VISTA);
const wanted = (name) => !process.env.MEDIDAS_PANEL || process.env.MEDIDAS_PANEL.split(",").includes(name);
result.coverage = {};
result.returns = {};
const t0 = Date.now();

try {
  for (const [view, cfg] of VIEWS) {
    const touch = !!cfg.hasTouch;
    const ctx = await browser.newContext(cfg);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => result.errors.push(String(e)));
    const covered = (result.coverage[view] = { opened: {}, failed: [] });
    await fresh(page);
    if (wanted("recien cargada")) await audit(page, view, "recien cargada", touch);
    if (process.env.MEDIDAS_ROMPER) { await ctx.close(); continue; } // the sabotage needs one state per view
    for (const p of [...PANELS, ...ONLY.filter((x) => x.view === view)]) {
      if (!wanted(p.name)) continue;
      try {
        await fresh(page); // the Tab walk leaves things open behind it
        const door = await open(page, p, touch);
        if (!door) { covered.failed.push(p.name); result.errors.push(`${view}: panel «${p.name}» did not open`); continue; }
        covered.opened[p.name] = door;
        await auditPanel(page, view, p.name, touch);
        await fresh(page);
        if (p.buttons) result.returns[`${view} · ${p.name}`] = await focusReturns(page, view, p);
      } catch (e) { covered.failed.push(p.name); result.errors.push(`${view} · ${p.name}: ${String(e).split("\n")[0]}`); }
    }
    await ctx.close();
  }
} catch (e) { result.errors.push(String(e).split("\n")[0]); }
await browser.close();
result.onlyOneView = ONLY.map((p) => `${p.name}: ${p.view} — ${p.why}`);
result.seconds = Math.round((Date.now() - t0) / 1000);
result.unmeasured = unmeasured.size;
result.unmeasuredWhy = {};
for (const line of unmeasured.values()) { const why = line.split(" · ")[0].split(" ")[0]; result.unmeasuredWhy[why] = (result.unmeasuredWhy[why] ?? 0) + 1; }
if (process.env.MEDIDAS_DETALLE) result.unmeasuredRows = [...unmeasured.values()];
result.ok = !result.errors.length && !result.offenders.length;
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);

// e2e leg N4 (rebind keys): Settings → Controls is no longer view-only. In one browser (one guest):
//  1. Rebind Adventures to an unused key. Its row changes and only the new shortcut opens the book.
//  2. The director's key offers Swap / Cancel; Cancel changes nothing; the reserved help key is refused and explained;
//  3. the choice survives a reload (saved per device, localStorage `numinia.teclas`);
//  4. Reset restores the default shortcut and releases the replacement.
// Usage: BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/teclas-reasignar.mjs
import { createRequire } from "node:module";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { existsSync, readFileSync } from "node:fs";
import { nombreTecla, RESERVADAS, teclas } from "../../apps/plaza/teclas.ts";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], checks = {};
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; };
const espera = (p, f, arg, ms = 15000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true).catch(() => false);
const libroAbierto = (p) => p.evaluate(() => !document.getElementById("libro").hidden);
const original = teclas.principal("misiones"), etiqueta = nombreTecla(original);
const libre = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map(c => `Key${c}`).concat("F2", "F3").find(k => !teclas.dueno(k) && !RESERVADAS.includes(k));
if (!libre) throw Error("No unused shortcut for rebinding Adventures");
const nueva = nombreTecla(libre);
const asignar = '#ajustes [data-accion="misiones"] button[aria-label$="Press to choose a key"]';
const entrar = async (ctx) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
  return p;
};
const abrirControles = async (p) => {
  await p.keyboard.press(teclas.principal("menu"));
  await p.waitForFunction(() => document.getElementById("ajustes").open, null, { timeout: 15000 });
  const tab = p.locator('#ajustes [role="tab"][data-cat="controles"]');
  if (await tab.isVisible()) await tab.click();
  else { const cab = p.locator('#ajustes-cab-controles'); if ((await cab.getAttribute("aria-expanded")) !== "true") await cab.click(); }
  await p.waitForSelector(asignar, { state: "visible", timeout: 15000 });
};
const cerrarAjustes = async (p) => { await p.keyboard.press("Escape"); await p.locator("#ajustes[open]").waitFor({ state: "hidden" }); };
const fila = (p, id) => p.locator(`#ajustes [data-accion="${id}"]`).evaluate(r => ({
  tecla: r.querySelector('button[aria-label$="Press to choose a key"]').textContent.trim(),
  propia: !!r.querySelector('button[aria-label$="use the default again"]'), ayuda: r.querySelector("small")?.textContent ?? "",
}));

try {
  // the texts checked below are the English ones: ask for them, or a Spanish machine answers in Spanish
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
  await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch { /* */ } }, VERSION);
  let p = await entrar(ctx);

  // The default opens and closes Adventures.
  await p.keyboard.press(original);
  const j0 = await espera(p, () => !document.getElementById("libro").hidden);
  await p.keyboard.press(original);
  const j1 = await espera(p, () => document.getElementById("libro").hidden);
  ok("porDefecto", j0 && j1, { original });

  // Rebind to an unused key in Settings → Controls.
  await abrirControles(p);
  const antes = await fila(p, "misiones");
  await p.click(asignar);
  await p.keyboard.press(libre);
  await p.waitForFunction(([q, t]) => document.querySelector(q)?.textContent?.trim() === t, [asignar, nueva], { timeout: 15000 });
  const despues = await fila(p, "misiones");
  ok("columnaSuya", antes.tecla === etiqueta && !antes.propia && despues.tecla === nueva && despues.propia && despues.ayuda.includes(`Default: ${etiqueta}`), { antes, despues });
  await cerrarAjustes(p);
  await p.keyboard.press(libre);
  const lAbre = await espera(p, () => !document.getElementById("libro").hidden);
  await p.keyboard.press(libre);
  const cierra = await espera(p, () => document.getElementById("libro").hidden);
  await p.keyboard.press(original);
  await p.waitForTimeout(500);
  ok("soloLaNueva", lAbre && cierra && !(await libroAbierto(p)), { libre, lAbre, cierra });

  // 2. a taken key says who; Cancel changes nothing; a reserved key is refused
  await abrirControles(p);
  await p.click(asignar);
  await p.keyboard.press(teclas.principal("director"));
  const aviso = p.locator('#ajustes [role="status"]').filter({ hasText: /already does/ });
  const cancelar = aviso.getByRole("button", { name: "Cancel", exact: true });
  await cancelar.waitFor();
  const textoAviso = await aviso.textContent();
  ok("choqueDiceQuien", /Director/.test(textoAviso) && await aviso.getByRole("button", { name: "Swap", exact: true }).isVisible(), { textoAviso });
  await cancelar.click();
  const trasCancelar = await fila(p, "misiones");
  ok("cancelarNoCambia", trasCancelar.tecla === nueva, { trasCancelar });
  await p.click(asignar);
  await p.keyboard.press(teclas.principal("ayuda"));
  const reservada = p.locator('#ajustes [role="status"]').filter({ hasText: /reserved|cannot be used/ });
  await reservada.waitFor();
  const trasReservada = await fila(p, "misiones");
  ok("reservadaSeRechaza", trasReservada.tecla === nueva, { aviso: await reservada.textContent(), trasReservada });
  await cerrarAjustes(p);

  // 3. saved per device: survives a reload
  await p.reload();
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  const guardado = await p.evaluate(() => localStorage.getItem("numinia.teclas"));
  await p.keyboard.press(libre);
  const lTrasRecargar = await espera(p, () => !document.getElementById("libro").hidden);
  await p.keyboard.press(libre);
  const cierraTrasRecargar = await espera(p, () => document.getElementById("libro").hidden);
  ok("sobreviveALaRecarga", lTrasRecargar && cierraTrasRecargar && guardado?.includes(`"misiones":"${libre}"`), { guardado });

  // Reset restores the default and releases the replacement.
  await abrirControles(p);
  await p.locator("#ajustes").getByRole("button", { name: "Reset keys", exact: true }).click();
  await p.waitForTimeout(300);
  await cerrarAjustes(p);
  await p.keyboard.press(libre);
  await p.waitForTimeout(500);
  const lYaNo = !(await libroAbierto(p));
  await p.keyboard.press(original);
  const jVuelve = await espera(p, () => !document.getElementById("libro").hidden);
  ok("restablecerDevuelveOriginal", lYaNo && jVuelve && !(await p.evaluate(() => localStorage.getItem("numinia.teclas") ?? "")).includes(libre), {});
  await ctx.close();
} catch (e) { checks.excepcion = { ok: false, error: String(e).split("\n").slice(0, 20).join(" | ") }; }
await browser.close();

const allOk = Object.values(checks).every((c) => c.ok) && errors.length === 0 && Object.keys(checks).length >= 8;
console.log(JSON.stringify({ checks, errors }, null, 1));
console.log(allOk ? "E2E TECLAS-REASIGNAR OK" : "E2E TECLAS-REASIGNAR FALLA");
process.exit(allOk ? 0 : 1);

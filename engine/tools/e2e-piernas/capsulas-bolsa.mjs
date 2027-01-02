// e2e leg (CAP2): capsules thrown by the character, the Bag's «Capsules» tab, a capsule on a key of the bar, and «Pick up all». Starts its OWN server (a copy of the
// qa-range template, the piece on, up to 3 capsules per person) and page on E2E_SERVER_PORT / E2E_VITE_PORT. One person opens the Bag (I) and its tab «Capsules», puts the
// pond on slot 5 of the bar the keyboard way («Put on the bar» + the slot's number), closes the Bag and presses 5: the character winds up and the pond unfolds 5 m ahead
// (the server decides). With SHOTS=<folder> the screenshot is taken in the middle of the throw (capsulas-lanzar.png) and with two out (capsulas-bolsa.png). Then they
// walk away, throw the dartboard from the Bag, the tab says «Pick up all (2)», they press it and both fold. No page error.
// Everything printed is a number of a headless page on localhost, not of a phone. Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearNota, yo } from "./_arnes.mjs";
import { DISTANCIA_LANZAR_M } from "../../features/capsulas/feature.ts";
import { teclas } from "../../apps/plaza/teclas.ts";
import { TIPOS } from "../../features/capsulas/tipos.ts";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9920), VP = Number(process.env.E2E_VITE_PORT ?? 9921);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-capsulas-bolsa-"));
// The disposable two-port fixture needs no local mirror or single-origin embed host.
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true, filter: path => !path.endsWith(join("entorno", "espejo.json")) });
writeFileSync(join(tmp, "mundo/entorno/capsulas.json"), JSON.stringify({ schema: "numinia-engine/capsulas@1", activa: true, porPersona: 3 }));
{ // everybody appears on open ground east of the GAMES district: the range's arrival plaza is painted 3 cm above the ground and would hide a pond's water (2 cm)
  const f = join(tmp, "mundo/entorno/entorno.json"), e = JSON.parse(readFileSync(f, "utf8"));
  e.aparicion = { x: 45, z: 60, radio: 1, giro: 0 };
  writeFileSync(f, JSON.stringify(e, null, 2));
}
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const esperar = async (p, fn, arg, ms = 20000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

const estado = (p, f) => p.evaluate((f) => [...globalThis.__numinia.session.features.stateOf(f).entries()].map(([k, v]) => ({ id: k, ...v })), f);
const afuera = async (p) => (await estado(p, "capsulas")).length;

let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
  await saltarElegirAvatar(ctx);
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(`A: ${String(e)}`));
  a.on("crash", () => errors.push("A: page crash"));
  a.on("console", (m) => { if (m.type() === "error") errors.push(`A console: ${m.text().slice(0, 200)}`); });
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 90000 });
  await a.waitForFunction(() => { const c = document.getElementById("carga"); return !c || c.hidden; }, null, { timeout: 90000 });
  afirma(await esperar(a, () => !!document.getElementById("capsulas-panel") && document.getElementById("capsulas-panel").hidden === true && !document.getElementById("capsulas-abrir"), null, 90000), "the box is on and has NO standalone entry (hidden aria-hidden host only, no «Capsules» button on the screen)", null);
  await a.waitForTimeout(1500);

  // ---- the Bag: the tab «Capsules» ----
  await a.keyboard.press(teclas.principal("bolsa"));
  await a.waitForSelector('#inventario [data-filtro="capsulas"]', { timeout: 15000 });
  const pestana = await a.evaluate(() => [...document.querySelectorAll("#inventario [data-filtro]")].map((b) => b.dataset.filtro));
  afirma(pestana.includes("capsulas"), "the Bag has a «Capsules» tab while the box is on", pestana);
  await a.click('#inventario [data-filtro="capsulas"]');
  const filas = await esperar(a, n => document.querySelectorAll('#inventario [role="tabpanel"] [data-tipo]').length === n, TIPOS.length, 15000);
  const lista = await a.evaluate(() => [...document.querySelectorAll('#inventario [role="tabpanel"] [data-tipo]')].map((f) => ({ tipo: f.dataset.tipo, texto: f.textContent })));
  afirma(filas && lista.map(f => f.tipo).join() === TIPOS.join(), "the tab lists one row per kind in order (pond, dartboard and hoop)", lista);
  nota("the tab", { lista });

  // ---- on a key: «Put on the bar» + slot 5, the keyboard way ----
  const bolsa = a.locator("#inventario[open]");
  await bolsa.locator('[data-tipo="estanque"] button').press("Enter");
  await bolsa.getByRole("button", { name: /^(Put the .*pond.* capsule on|Poner la cápsula .*estanque.* en)/i }).press("Enter");
  const cinco = bolsa.getByRole("button", { name: /^(Slot|Hueco) 5$/ });
  await cinco.waitFor({ timeout: 5000 });
  await cinco.focus(); await a.keyboard.press("Enter");
  const destino = a.locator('#barra-huecos [data-barra-fila="0"][data-barra-hueco="4"]');
  await destino.and(a.getByRole("button", { name: /capsule|cápsula/i })).waitFor({ timeout: 10000 });
  const hueco = await destino.evaluate(b => ({ aria: b.getAttribute("aria-label"), title: b.title, texto: b.textContent }));
  const enBarra = /pond|estanque/i.test(hueco.aria);
  afirma(enBarra, "slot 5 of the bar now holds the pond capsule", hueco);
  nota("slot 5", hueco);

  // ---- close the Bag and press 5: the character throws ----
  await a.keyboard.press("Escape");
  await a.waitForFunction(() => document.getElementById("inventario")?.hidden !== false, null, { timeout: 5000 }).catch(() => {});
  const antes = await yo(a);
  await a.keyboard.press(teclas.principal("barra5"));
  await a.waitForTimeout(380); // in the middle: the wind-up is over and the capsule is flying
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/capsulas-lanzar.png` });
  const llego = await esperar(a, () => [...globalThis.__numinia.session.features.stateOf("pesca").keys()].some((k) => k.startsWith("cap-")), null, 20000);
  afirma(llego, "key 5 threw the pond: the server unfolded a temporary site of the fishing piece", await estado(a, "pesca"));
  const t = (await estado(a, "capsulas"))[0], d = await yo(a);
  afirma(!!t && Math.abs(Math.hypot(t.x - d.x, t.z - d.z) - DISTANCIA_LANZAR_M) <= 0.8, `the pond is ${DISTANCIA_LANZAR_M} m from the person`, t);
  afirma(Math.hypot(d.x - antes.x, d.z - antes.z) < 0.5, "throwing does not move the person", [antes, d]);
  const dib = await esperar(a, () => Number(document.getElementById("capsulas-panel")?.dataset.vuelos) >= 1, null, 8000);
  afirma(dib, "the arc was drawn (a flight counted)", await a.evaluate(() => ({ ...document.getElementById("capsulas-panel")?.dataset })));

  // ---- walk away and throw the dartboard from the Bag ----
  await a.keyboard.down("KeyS"); await a.waitForTimeout(6000); await a.keyboard.up("KeyS");
  const lejos = await yo(a);
  nota("walked", { de: antes, a: lejos, metros: r2(Math.hypot(lejos.x - antes.x, lejos.z - antes.z)) });
  await a.waitForTimeout(2200); // the cool-down between throws
  await a.keyboard.press(teclas.principal("bolsa"));
  await a.click('#inventario [data-filtro="capsulas"]');
  await bolsa.locator('[data-tipo="diana"] button').click({ timeout: 10000 });
  await bolsa.getByRole("button", { name: /^(Throw a capsule: .*dart|Lanzar una cápsula: .*diana)/i }).click();
  const dos = await esperar(a, () => globalThis.__numinia.session.features.stateOf("capsulas").size === 2, null, 15000);
  afirma(dos, "a second capsule (the dartboard) is out: two capsules of the same person", await estado(a, "capsulas"));
  const recoger = bolsa.getByRole("button", { name: /^(Pick up all|Recoger todas) \(2\)$/ });
  await recoger.waitFor({ timeout: 8000 });
  afirma(await recoger.isEnabled(), "the tab says «Pick up all (2)»", await recoger.textContent());
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/capsulas-bolsa.png` });
  await recoger.click();
  const plegadas = await esperar(a, () => globalThis.__numinia.session.features.stateOf("capsulas").size === 0 && ![...globalThis.__numinia.session.features.stateOf("pesca").keys()].some((k) => k.startsWith("cap-")) && ![...globalThis.__numinia.session.features.stateOf("dardos").keys()].some((k) => k.startsWith("cap-")), null, 15000);
  afirma(plegadas, "«Pick up all» folded both: cards and sites gone", [await estado(a, "capsulas"), await estado(a, "pesca"), await estado(a, "dardos")]);
  const off = await bolsa.locator('[role="tabpanel"] button').filter({ hasText: /^(Pick up all|Recoger todas) \(0\)$/ }).isDisabled();
  afirma(off === true, "«Pick up all» is disabled with nothing out", off);
  await ctx.close();
  out.errors = errors;
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) { fallos.push({ que: "the leg threw", dato: String(e?.stack ?? e).slice(0, 700) }); }
await browser.close().catch(() => {});
cerrar(procs);
console.log(JSON.stringify(out, null, 1));
if (!ok) for (const x of procs) console.log(`--- ${x.nombre} log (tail) ---\n${x.log().split("\n").slice(-14).join("\n")}`);
process.exit(ok ? 0 : 1);

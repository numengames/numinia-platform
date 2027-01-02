// e2e leg (PZ3, change look): two real tabs. Tab A opens a wardrobe (the HTML menu, by clicking a button), picks a look and the
// SERVER dresses A; tab B (a different person, 4 m away) sees A's new look. Then A asks for its own avatar back. Also: a look the
// world does not list changes nothing, and the page can read the wardrobe as a card.
// Starts its OWN server (a copy of the qa-range template with aspectos.json replaced: one wardrobe under the arrival spot) and page on
// E2E_SERVER_PORT / E2E_VITE_PORT. Checks go through `__numinia` (the page's own state), never through the pixels alone.
// Screenshots (viewed by a person) if SHOTS=<folder>. Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { crearArrancar, crearNota, cerrar } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9770), VP = Number(process.env.E2E_VITE_PORT ?? 9771);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-aspecto-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
writeFileSync(join(tmp, "mundo/entorno/aspectos.json"), JSON.stringify({
  schema: "numinia-engine/aspectos@1", activa: true,
  aspectos: [{ id: "skelly", nombre: "Skelly" }, { id: "polybot", nombre: "Polybot" }],
  armarios: [{ id: "armario-1", x: 0, y: 0, z: 0, radio: 1.2, etiqueta: "Wardrobe: change your look" }],
  zonas: [],
}));
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const SKELLY = 2, POLYBOT = 3; // the house catalogue's numbers

let ok = false;
try {
  const abrir = async (ctx) => {
    await saltarElegirAvatar(ctx);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("crash", () => errors.push("page crash"));
    p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
    await p.waitForFunction(() => { const c = document.getElementById("carga"); return !c || c.hidden; }, null, { timeout: 90000 });
    return p;
  };
  const A = await abrir(await browser.newContext({ viewport: { width: 900, height: 640 } }));
  const B = await abrir(await browser.newContext({ viewport: { width: 900, height: 640 } }));
  const quienA = await A.evaluate(() => globalThis.__numinia.session.entity), quienB = await B.evaluate(() => globalThis.__numinia.session.entity);
  afirma(quienA !== quienB, "two different people", [quienA, quienB]);
  const lleva = (p, e) => p.evaluate((x) => { const v = globalThis.__numinia.session.features.stateOf("avatar").get(String(x)); return v ? `${v.tipo}:${v.modelo}` : "-"; }, e);

  // the wardrobe is a card the page reads
  const cartas = await A.evaluate(() => [...globalThis.__numinia.session.features.stateOf("aspecto").entries()].map(([k, v]) => [k, String(v.resumen ?? "")]));
  nota("the page knows the wardrobe", { cartas });
  afirma(cartas.length === 1 && /Armario/.test(cartas[0][1]), "the wardrobe is a card with its summary", cartas);
  afirma((await lleva(B, quienA)) === "-", "before: nobody has a chosen look", await lleva(B, quienA));

  // A opens the wardrobe (what «E» does) and the HTML menu appears; pick «Skelly» by clicking the button
  const uso = await A.evaluate(() => globalThis.__numinia.session.features.use("aspecto", "armario-1"));
  afirma(uso?.ok === true, "A can use the wardrobe from where it stands", uso);
  await A.waitForSelector("#aspecto-menu button[data-aspecto=skelly]", { state: "visible", timeout: 20000 });
  const botones = await A.$$eval("#aspecto-menu button[data-aspecto]", (bs) => bs.map((b) => b.dataset.aspecto));
  nota("menu", { botones });
  afirma(JSON.stringify(botones) === JSON.stringify(["skelly", "polybot", "propio"]), "the menu lists the world's looks and «my own»", botones);
  afirma(await A.evaluate(() => document.activeElement?.dataset?.aspecto === "skelly"), "the keyboard focus starts on the first look", null);
  await A.keyboard.press("ArrowDown"); await A.keyboard.press("ArrowUp");
  await A.click("#aspecto-menu button[data-aspecto=skelly]");

  // the server dresses A; B (4 m away) sees A's new look through its own page's state
  let veB = "-";
  try { await B.waitForFunction(([e, m]) => globalThis.__numinia.session.features.stateOf("avatar").get(String(e))?.modelo === m, [quienA, SKELLY], { timeout: 20000 }); veB = await lleva(B, quienA); } catch { veB = await lleva(B, quienA); }
  nota("B sees A", { veB });
  afirma(veB === `casa:${SKELLY}`, "tab B sees A's new look (the shared avatar state)", veB);
  afirma((await lleva(A, quienA)) === `casa:${SKELLY}`, "tab A has it too", await lleva(A, quienA));
  afirma((await lleva(A, quienB)) === "-", "B did not change", await lleva(A, quienB));
  await A.waitForTimeout(2500); // the new model loads late; the old body stays until it is ready
  if (SHOTS) { await B.screenshot({ path: `${SHOTS}/aspecto-b-ve-a.png` }); await A.screenshot({ path: `${SHOTS}/aspecto-a.png` }); }

  // a look the world does not list changes nothing (asked straight at the server, as any client could)
  await A.evaluate(() => globalThis.__numinia.session.features.send("aspecto", "cambiar", { cosa: "armario-1", aspecto: "robot-pirata" }));
  await A.waitForTimeout(1500);
  afirma((await lleva(B, quienA)) === `casa:${SKELLY}`, "a made-up look changes nothing", await lleva(B, quienA));

  // another one from the menu, then back to its own
  await A.evaluate(() => globalThis.__numinia.session.features.use("aspecto", "armario-1"));
  await A.waitForSelector("#aspecto-menu button[data-aspecto=polybot]", { state: "visible", timeout: 20000 });
  await A.click("#aspecto-menu button[data-aspecto=polybot]");
  await B.waitForFunction(([e, m]) => globalThis.__numinia.session.features.stateOf("avatar").get(String(e))?.modelo === m, [quienA, POLYBOT], { timeout: 20000 }).catch(() => {});
  afirma((await lleva(B, quienA)) === `casa:${POLYBOT}`, "A changed again", await lleva(B, quienA));
  await A.evaluate(() => globalThis.__numinia.session.features.use("aspecto", "armario-1"));
  await A.waitForSelector("#aspecto-menu button[data-aspecto=propio]", { state: "visible", timeout: 20000 });
  await A.click("#aspecto-menu button[data-aspecto=propio]");
  await B.waitForFunction((e) => !globalThis.__numinia.session.features.stateOf("avatar").get(String(e)) || globalThis.__numinia.session.features.stateOf("avatar").get(String(e)).modelo !== 3, quienA, { timeout: 20000 }).catch(() => {});
  const final = await lleva(B, quienA);
  nota("back to own", { final });
  afirma(final !== `casa:${POLYBOT}` && final !== `casa:${SKELLY}`, "A asked for their own avatar back", final);
  await A.keyboard.press("Escape");
  out.errors = errors;
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) { fallos.push({ que: "the leg threw", dato: String(e?.stack ?? e).slice(0, 600) }); }
await browser.close().catch(() => {});
cerrar(procs);
console.log(JSON.stringify(out, null, 1));
if (!ok) for (const x of procs) console.log(`--- ${x.nombre} log (tail) ---\n${x.log().split("\n").slice(-12).join("\n")}`);
process.exit(ok ? 0 : 1);

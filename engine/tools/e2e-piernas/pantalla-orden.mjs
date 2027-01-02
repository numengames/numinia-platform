// e2e leg «screen in order»: ONE throwaway world with its own server and page (E2E_SERVER_PORT / E2E_VITE_PORT), chromium.
// Who may direct, on a computer 1280×720: (1) the bar has no «nearby» and no standalone capsules button; «Environment» and «Features» are two
// buttons with two windows; Environment has nature and the space's settings and no function. (2) «Restore the world»: the question takes the
// focus on «No»; Escape and «No» send nothing (the placed object stays); (3) Features: the switch follows the server, by keyboard too, and the
// focus stays; nothing is thrown. (4) the one tooltip shows by mouse and by keyboard focus in the builder, Escape hides it. (5) a phone 360×740
// without permission: neither button, nothing off the screen. Prints JSON; exit 0 only when all is right. Env SHOTS=<folder> saves pictures.
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";
import { crearFoto, sleep } from "./_arnes.mjs";
import { puertaLibro } from "./_puerta-libro.mjs";
import { ACCIONES } from "../../apps/plaza/teclas.ts";

const tecla = id => ACCIONES.find(x => x.id === id).defecto[0];

const REPO = new URL("../../", import.meta.url).pathname;
const SHOTS = process.env.SHOTS ?? "", SP = Number(process.env.E2E_SERVER_PORT ?? 8961), VP = Number(process.env.E2E_VITE_PORT ?? 5361);
const { chromium } = createRequire(import.meta.url)(process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core"));
const ADMIN = "codigo-de-administracion-largo";
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-orden-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos"), aventura = join(tmp, "aventura");
for (const d of [entorno, datos, aventura]) mkdirSync(d);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }));
writeFileSync(join(aventura, "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Plaza de prueba", notas: "no se toca" }));
const procs = [];
const arrancar = (args, env) => { const p = spawn("node", args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t }); };
arrancar(["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: aventura, MOTOR_ADMIN: ADMIN });
arrancar(["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`), s = await fetch(`http://127.0.0.1:${SP}/health`); if (r.ok && s.ok) break; } catch { /* not yet */ } await sleep(500); }

const browser = await chromium.launch({ executablePath: resolveChrome(), args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], fallos: [], errors };
const mira = (paso, ok, dato) => { out.pasos.push({ paso, ok: !!ok, dato }); if (!ok) out.fallos.push(paso); };
const abrir = async (opciones) => {
  const p = await (await browser.newContext(opciones)).newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  return p;
};
const foto = crearFoto(SHOTS);
const seVe = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); if (!e) return false; const r = e.getBoundingClientRect(); return !e.hidden && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }, id);
const dentro = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.className, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }).filter((r) => r.l < 0 || r.t < 0 || r.r > innerWidth || r.b > innerHeight), sel);
const foco = (p) => p.evaluate(() => document.activeElement?.id ?? "");
const tip = (p) => p.evaluate(() => { const t = document.querySelector(".tip-motor"); if (!t || t.dataset.visible === "false" || !t.getClientRects().length) return null; const r = t.getBoundingClientRect(), c = getComputedStyle(t); return { texto: t.textContent, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), radio: c.borderRadius, relleno: c.padding, letra: `${c.fontWeight} ${c.fontSize}/${c.lineHeight}`, fondo: c.backgroundColor, color: c.color, sombra: c.boxShadow }; });
try {
  const a = await abrir({ viewport: { width: 1280, height: 720 }, locale: "es-ES" });
  mira("visitor on a computer: neither world window has a button", !(await seVe(a, "entorno-abrir")) && !(await seVe(a, "funcionalidades-abrir")));
  await a.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  await a.waitForFunction(() => ["entorno-abrir", "funcionalidades-abrir"].every((i) => document.getElementById(i) && !document.getElementById(i).hidden), null, { timeout: 20000 });
  await sleep(600); await foto(a, "pc-1-barra");
  mira("no nearby and no standalone capsules button", await a.evaluate(() => !document.querySelector("#cercanos-abrir, #capsulas-abrir")));
  mira("1280x720: the bar's buttons fit", !(await dentro(a, "#barra-arriba button")).length, await dentro(a, "#barra-arriba button"));

  await puertaLibro(a, "ir-entorno");
  const vista = (id) => a.locator(`#entorno-mundo[open] [data-vista="${id}"]`).click();
  await vista("escena");
  const ent = await a.evaluate(() => { const d = document.getElementById("entorno-mundo"); return { titulos: [...d.querySelectorAll("h2,h3,legend,summary")].map((x) => x.textContent.trim()), interruptores: [...d.querySelectorAll("[role=switch]")].map((x) => x.id) }; });
  mira("Environment: nature and base space only, no function or piece", ent.interruptores.length > 0 && ent.interruptores.every((i) => /naturaleza|espacio-base/.test(i)), ent);
  mira("Environment fits 1280x720", !(await dentro(a, "#entorno-mundo")).length);
  await foto(a, "pc-2-entorno");

  await vista("elementos");
  await a.locator("#entorno-mundo").getByRole("button", { name: "Poner fuego", exact: true }).click(); await sleep(1500);
  await vista("escena");
  const cuantos = () => a.evaluate(() => JSON.stringify((globalThis.__numinia.elementos ?? { lista: () => null }).lista()));
  const antes = await cuantos();
  mira("there is something to lose: one fire placed", JSON.parse(antes).length === 1);
  const pide = async () => { await a.locator("#mundo-restaurar").scrollIntoViewIfNeeded(); await a.locator("#mundo-restaurar").click(); await sleep(250); };
  await pide();
  mira("reset asks first, with the focus on «No»", (await foco(a)) === "mundo-restaurar-no" && await seVe(a, "mundo-restaurar-aviso"), await a.evaluate(() => document.getElementById("mundo-restaurar-aviso")?.textContent));
  await foto(a, "pc-3-restaurar");
  await a.keyboard.press("Escape"); await sleep(400);
  mira("Escape closes the question, not the window, and nothing changes", !(await seVe(a, "mundo-restaurar-aviso")) && await seVe(a, "entorno-mundo") && (await cuantos()) === antes);
  await pide(); await a.locator("#mundo-restaurar-no").click(); await sleep(500);
  mira("«No» changes nothing", (await cuantos()) === antes, antes?.slice(0, 160));

  await pide(); await a.keyboard.press("Tab"); await a.keyboard.press("Shift+Tab"); await a.keyboard.press("Space"); await sleep(400);
  mira("«No» answers to Space", !(await seVe(a, "mundo-restaurar-aviso")) && (await cuantos()) === antes);

  await a.keyboard.press("Escape"); await sleep(300);
  await puertaLibro(a, "ir-funciones", "teclado");
  await a.locator('#funcionalidades-mundo[open] [data-vista="funciones"]').press("Enter");
  await a.locator('#funciones-mundo [role="switch"]').first().waitFor();
  mira("Features opens by keyboard and fits", await seVe(a, "funcionalidades-mundo") && !(await dentro(a, "#funcionalidades-mundo")).length);
  const filas = await a.evaluate(() => [...document.querySelectorAll("#panel-funcionalidades [role=switch]")].map((x) => `${x.id}=${x.getAttribute("aria-checked")}`));
  mira("Features lists functions and pieces", filas.some((f) => f.startsWith("funcion-dardos")) && filas.some((f) => f.startsWith("capsulas")), filas);
  await foto(a, "pc-4-funcionalidades");
  const pon = async (v) => { await a.locator("#funcion-dardos-interruptor").focus(); await a.keyboard.press("Space"); await a.waitForFunction((x) => globalThis.__numinia.funciones.actual().dardos === x && document.getElementById("funcion-dardos-interruptor").getAttribute("aria-checked") === String(x), v, { timeout: 8000 }); return foco(a); };
  const v0 = await a.evaluate(() => globalThis.__numinia.funciones.actual().dardos);
  mira("a switch pressed with the keyboard follows the server and keeps the focus", (await pon(!v0)) === "funcion-dardos-interruptor" && (await pon(v0)) === "funcion-dardos-interruptor");
  await sleep(400); mira("the change is said in a status line", /Dardos/.test(await a.evaluate(() => document.querySelector("#panel-funcionalidades [role=status]").textContent)), await a.evaluate(() => document.querySelector("#panel-funcionalidades [role=status]").textContent));
  mira("no fixed «Place the dartboard / pond» on the screen", !(await seVe(a, "colocar-barra")));
  const diana = () => a.evaluate(() => JSON.stringify(globalThis.__numinia.dardos?.sitios?.() ?? null)), sitio0 = await diana();
  await a.locator("#funcion-dardos-colocar").focus(); await a.keyboard.press("Enter"); await sleep(500);
  mira("«Place» in the row of Darts starts placing: the window shuts and the focus is on «Here»", !(await seVe(a, "funcionalidades-mundo")) && (await foco(a)) === "colocar-aqui" && await seVe(a, "colocar-barra"), await foco(a));
  await foto(a, "pc-4b-colocar"); await a.keyboard.press("Escape"); await sleep(300);
  mira("Escape stops placing, nothing moved, nothing left on the screen", !(await seVe(a, "colocar-barra")) && (await diana()) === sitio0);
  const otra = async () => { await puertaLibro(a, "ir-funciones"); await a.locator("#funcion-dardos-colocar").click(); await sleep(400); };
  await otra(); await a.keyboard.press("Space"); await sleep(1500);
  mira("Space on «Here» places the board, saved by the server", !(await seVe(a, "colocar-barra")) && (await diana()) !== sitio0 && (await diana()) !== "null", await diana());
  await puertaLibro(a, "ir-funciones"); await a.locator("#funcionalidades-mundo[open] [data-vista=piezas]").click();
  await a.locator("#capsulas-interruptor").click(); await a.waitForFunction(() => document.getElementById("capsulas-interruptor").getAttribute("aria-checked") === "true", null, { timeout: 10000 }); await sleep(800);
  mira("capsules on: still no button of their own, they are a tab of the Bag", await a.evaluate(() => !document.getElementById("capsulas-abrir")));
  await a.keyboard.press("Escape"); await sleep(300); await a.evaluate(() => document.activeElement?.blur()); await a.keyboard.press(tecla("bolsa")); await sleep(900);
  mira("the Bag has the Capsules tab", await a.evaluate(() => [...document.querySelectorAll("[role=tab], dialog[open] button")].some((x) => /^Cápsulas/.test(x.textContent.trim()))));
  await foto(a, "pc-5-bolsa"); await a.keyboard.press("Escape"); await sleep(300);

  await a.evaluate(() => document.activeElement?.blur()); await a.keyboard.press(tecla("construir")); await a.waitForFunction(() => !document.getElementById("panel-construir").hidden, null, { timeout: 10000 }); await sleep(700);
  const icono = a.locator("#dock-construir [data-tip]:visible").first();
  await icono.hover(); await sleep(150);
  const t1 = await tip(a); await foto(a, "pc-6-tooltip-raton");
  mira("the one tooltip shows under the mouse", t1 && t1.texto && !(await icono.getAttribute("title")), t1);
  const nativos = (sel) => a.evaluate((s) => [...document.querySelectorAll(s)].filter((b) => b.getClientRects().length && !b.textContent.trim()).filter((b) => b.title || !b.dataset.tip || !b.getAttribute("aria-label")).map((b) => b.id || b.outerHTML.slice(0, 120)), sel);
  mira("builder: every icon button has the one tooltip, a name and no native title", !(await nativos("#dock-construir button, #panel-construir button")).length, await nativos("#dock-construir button, #panel-construir button"));
  await a.mouse.move(640, 400); await sleep(150); mira("it goes when the mouse leaves", !(await tip(a)));
  await icono.focus(); await a.keyboard.press("Tab"); await sleep(150); let t2 = await tip(a);
  for (let i = 0; i < 6 && !t2; i++) { await a.keyboard.press("Tab"); await sleep(120); t2 = await tip(a); }
  await foto(a, "pc-7-tooltip-teclado"); mira("it shows with the keyboard focus, same look", t2 && t1 && t2.fondo === t1.fondo && t2.letra === t1.letra, t2);
  await a.keyboard.press("Escape"); await sleep(150); mira("Escape hides it and the builder stays", !(await tip(a)) && await seVe(a, "panel-construir"));
  await a.locator("#dock-objetos").click(); await a.waitForSelector("#lista-colocados[open]", { timeout: 10000 }); await sleep(600);
  mira("lists window: every icon button has the one tooltip, a name and no native title", !(await nativos("#lista-colocados button")).length, await nativos("#lista-colocados button"));
  await a.locator("#lista-colocados button[data-tip]:visible").first().hover(); await sleep(150); const t3 = await tip(a); await foto(a, "pc-8-tooltip-lista");
  mira("lists window: the same bubble, over the window", t3 && t1 && ["fondo", "color", "letra", "radio", "relleno", "sombra"].every((k) => t3[k] === t1[k]), t3);
  await a.keyboard.press("Escape"); await sleep(300);

  const m = await abrir({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "es-ES" });
  await sleep(1200); await foto(m, "movil-1");
  mira("phone 360x740: no world window, no nearby, no capsules button", !(await seVe(m, "entorno-abrir")) && !(await seVe(m, "funcionalidades-abrir")) && await m.evaluate(() => !document.querySelector("#cercanos-abrir, #capsulas-abrir")));
  mira("phone 360x740: no sideways scroll and no button off the screen", await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !(await dentro(m, "body button")).length, await dentro(m, "body button"));
  await m.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN); await sleep(1500); await foto(m, "movil-2-dueno");
  mira("phone 360x740, who may direct: setting up is not for the phone", !(await seVe(m, "entorno-abrir")) && !(await seVe(m, "funcionalidades-abrir")));
} catch (e) { out.fallos.push(String(e?.stack ?? e)); out.servidor = procs[0].log().slice(-1500); }
finally { await browser.close().catch(() => {}); for (const { p } of procs) p.kill("SIGTERM"); }
out.ok = !out.fallos.length && !errors.length;
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);

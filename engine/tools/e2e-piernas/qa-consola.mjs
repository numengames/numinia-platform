// e2e leg (QAV1, live QA 2026-12-11: «el componente de voz QA debería ser el mismo en cada uno de los dispositivos… desde aquí también debería
// de poder terminar la QA»): the QA console is the same on a PC and on a phone, and «Terminar QA» ends the QA from it.
// Starts its OWN server (MOTOR_QA=1, a fresh folder of the qa-range template) and page on E2E_SERVER_PORT / E2E_VITE_PORT; a fake microphone.
//  BOTH   the console shows the same parts in the same order with the same words (compared as data), inside the viewport, hit boxes ≥ 28 px;
//         «Terminar QA» asks; Esc answers No; asking again and «Sí, terminar» closes the voice, marks the end (qa-fin.json in the sessions
//         folder of the world) and says «QA terminada»; the agent verb `__numinia.qa.terminar(true)` does the same without a gesture.
// Env: SHOTS=<folder> for screenshots, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9880), VP = Number(process.env.E2E_VITE_PORT ?? 9881);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-qa-consola-"));
const procs = [];
const arrancar = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); p.stdout.on("data", () => {}); p.stderr.on("data", () => {}); procs.push(p); };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no", MOTOR_QA: "1" });
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&qa=1&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const errors = [], fallos = [], out = { pasos: [], errors, fallos };
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const dispositivos = { pc: { viewport: { width: 1280, height: 720 } }, movil: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } };

async function abrir(opciones) {
  const ctx = await browser.newContext({ ...opciones, permissions: ["microphone"] });
  // the dev page server has no proxy for /qa/*: in a real install the page and the server share an origin; here the two doors are sent to the server
  await ctx.route(`http://127.0.0.1:${VP}/qa/**`, (r) => r.continue({ url: r.request().url().replace(`:${VP}/`, `:${SP}/`) }));
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("crash", () => errors.push("page crash"));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.qa?.activa === true, null, { timeout: 60000 });
  await p.waitForSelector("#voz-qa", { state: "attached", timeout: 30000 });
  await p.mouse.click(5, 300).catch(() => {}); // the first gesture starts the voice
  await p.waitForSelector("#voz-qa.visible", { timeout: 20000 }).catch(async (e) => { out.depuracion = await p.evaluate(() => ({ html: document.getElementById("voz-qa")?.outerHTML?.slice(0, 400) ?? null, qa: { permitida: globalThis.__numinia.qa.permitida, activa: globalThis.__numinia.qa.activa } })); throw e; });
  return p;
}
const estructura = (p) => p.evaluate(() => {
  const c = document.getElementById("voz-qa"), r = c.getBoundingClientRect();
  return { partes: [...c.children].filter((e) => !e.hidden).map((e) => ({ id: e.id, texto: e.textContent, alto: Math.round(e.getBoundingClientRect().height) })), dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, ancho: Math.round(r.width) };
});

// QAV2: on a phone nothing else visible (round menu button, «Cápsulas», chat, map, joystick…) may sit under the console, in its
// resting form and in its «ask» form (the widest), and it stays inside the screen. Same leaf rule as the leg «hud-solapes».
const solapesConsola = (p) => p.evaluate(() => {
  const c = document.getElementById("voz-qa"), r = c.getBoundingClientRect();
  const nm = (e) => (e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""));
  const vivos = [...document.body.querySelectorAll("*")].filter((e) => {
    if (c.contains(e) || e.contains(c) || e.tagName === "CANVAS" || e.id === "carga" || e.closest("#carga") || e.id === "barra-arriba") return false;
    const s = getComputedStyle(e); if (!(s.position === "fixed" || s.position === "absolute" || e.parentElement?.id === "barra-arriba") || s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false;
    const a = e.getBoundingClientRect(); return a.width >= 16 && a.height >= 16 && a.width < innerWidth * 0.9 && a.right > 0 && a.bottom > 0 && a.left < innerWidth && a.top < innerHeight;
  });
  const hojas = vivos.filter((e) => !vivos.some((o) => o !== e && e.contains(o)));
  const tapa = hojas.filter((e) => { const a = e.getBoundingClientRect(); return Math.min(a.right, r.right) - Math.max(a.left, r.left) > 2 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 2; }).map(nm);
  return { tapa, dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, caja: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] };
});
const plegada = (p) => p.evaluate(() => document.getElementById("voz-qa-plegar").getAttribute("aria-expanded") !== "true");
const desplegar = async (p) => { if (await plegada(p)) await p.click("#voz-qa-plegar"); await p.waitForSelector("#voz-qa-cuerpo", { timeout: 5000 }); };
const TAMANOS = [["390x844", 390, 844], ["360x640", 360, 640], ["844x390", 844, 390]];

let ok = false;
try {
  const vistas = {};
  for (const [nombre, opciones] of Object.entries(dispositivos)) {
    const p = await abrir(opciones);
    await p.waitForFunction(() => { const c = document.getElementById("carga"); return !c || c.hidden || getComputedStyle(c).display === "none" || +getComputedStyle(c).opacity === 0; }, null, { timeout: 60000 }).catch(() => {});
    await p.waitForFunction(() => document.getElementById("voz-qa").dataset.fase === "grabando", null, { timeout: 20000 }).catch(() => {});
    await desplegar(p); // a phone starts with the card folded
    const e0 = await estructura(p); vistas[nombre] = e0;
    afirma(e0.dentro, `${nombre}: the console is inside the screen`, e0);
    afirma(e0.partes.every((x) => x.alto >= 28), `${nombre}: every part is at least 28 px tall`, e0);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/qa-consola-${nombre}-1.png` });
    if (nombre === "movil") {
      for (const [tn, w, h] of TAMANOS) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(800);
        if (!(await plegada(p))) await p.click("#voz-qa-plegar");
        await p.waitForTimeout(200);
        const reposo = await solapesConsola(p);
        afirma(reposo.tapa.length === 0 && reposo.dentro, `${tn}: nothing sits under the console at rest`, reposo);
        if (SHOTS) await p.screenshot({ path: `${SHOTS}/qa-consola-${tn}-reposo.png` });
        await desplegar(p);
        await p.click("#voz-qa-terminar"); await p.waitForSelector("#voz-qa-si:not([hidden])", { timeout: 5000 });
        const pregunta = await solapesConsola(p); // unfolded on a phone it lies over the HUD, because the tester opened it
        afirma(pregunta.dentro, `${tn}: the whole card is inside the screen while it asks`, pregunta);
        if (SHOTS) await p.screenshot({ path: `${SHOTS}/qa-consola-${tn}-pregunta.png` });
        await p.keyboard.press("Escape"); await p.waitForSelector("#voz-qa-terminar:not([hidden])", { timeout: 5000 });
        out.pasos.push({ [tn]: { reposo, pregunta } });
      }
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
    }
    await desplegar(p);
    await p.focus("#voz-qa-terminar"); await p.keyboard.press("Enter"); // the focus moves only for who came by keyboard
    await p.waitForSelector("#voz-qa-si:not([hidden])", { timeout: 5000 });
    const pregunta = await p.evaluate(() => ({ q: document.getElementById("voz-qa-pregunta").textContent, foco: document.activeElement?.id }));
    afirma(/QA\?/.test(pregunta.q) && pregunta.foco === "voz-qa-si", `${nombre}: asks once, focus on «Yes»`, pregunta);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/qa-consola-${nombre}-2.png` });
    await p.keyboard.press("Escape");
    await p.waitForSelector("#voz-qa-terminar:not([hidden])", { timeout: 5000 });
    const marcaDe = () => { const m = join(tmp, "mundo", "sesiones", "qa-fin.json"); return existsSync(m) ? JSON.parse(readFileSync(m, "utf8")).n : 0; };
    afirma(marcaDe() === (nombre === "pc" ? 0 : 1), `${nombre}: Esc says No, nothing new is marked`, marcaDe());
    if (nombre === "pc") {
      await p.click("#voz-qa-terminar"); await p.waitForSelector("#voz-qa-si:not([hidden])");
      await p.click("#voz-qa-si");
    } else {
      const r = await p.evaluate(() => globalThis.__numinia.qa.terminar(true)); // the agent verb, no gesture
      afirma(r.ok && r.fase === "hecho", `${nombre}: the agent verb ends it`, r);
    }
    await p.waitForFunction(() => document.getElementById("voz-qa").dataset.fin === "hecho", null, { timeout: 15000 });
    const fin = await p.evaluate(() => ({ estado: document.querySelector("#voz-qa .qa-cuenta").textContent, fase: document.getElementById("voz-qa").dataset.fase }));
    afirma(/QA ended|QA terminada/.test(fin.estado) && fin.fase === "fin", `${nombre}: says the QA ended and the voice is closed`, fin);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/qa-consola-${nombre}-3.png` });
    const marca = join(tmp, "mundo", "sesiones", "qa-fin.json");
    afirma(existsSync(marca) && JSON.parse(readFileSync(marca, "utf8")).n >= 1, `${nombre}: the world holds the end marker`, null);
    await p.context().close();
  }
  const a = JSON.stringify(vistas.pc.partes.map((x) => [x.id, x.texto])), b = JSON.stringify(vistas.movil.partes.map((x) => [x.id, x.texto]));
  afirma(a === b, "PC and phone show the same parts, in the same order, with the same words", { pc: a, movil: b });
  out.pasos.push({ pc: vistas.pc, movil: vistas.movil });
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) {
  out.excepcion = String(e?.stack ?? e).slice(0, 1500);
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {});
for (const x of procs) { try { x.kill("SIGTERM"); } catch { /* gone */ } }
await new Promise((r) => setTimeout(r, 400));
process.exit(ok ? 0 : 1);

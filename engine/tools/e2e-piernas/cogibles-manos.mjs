// e2e leg (COG1): two hands in a real browser. Starts its OWN server and page (E2E_COGIBLES_SERVER_PORT / E2E_COGIBLES_VITE_PORT, default 9912 / 9913)
// on a throwaway copy of plantillas/qa-range whose entorno.json puts the arrival spot (aparicion {x: -4.6, z: 0.3, radio: 1}) next to the things to
// pick up (radio < 1 makes the server place the person far away). One press of E takes the nearest thing (no hold); the second thing goes to the
// other hand and both are drawn on the avatar (`__numinia.view.puestos()`: the right-hand slot and the `#izq` one). The big crate needs two hands.
// Env: SHOTS=<folder> saves one screenshot (cogibles-manos.png) at the end; PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_COGIBLES_SERVER_PORT ?? 9912), VP = Number(process.env.E2E_COGIBLES_VITE_PORT ?? 9913);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-cogibles-manos-"));
const mundo = join(tmp, "mundo");
cpSync(join(REPO, "plantillas/qa-range"), mundo, { recursive: true });
const fe = join(mundo, "entorno/entorno.json"), ent = JSON.parse(readFileSync(fe, "utf8"));
ent.aparicion = { ...ent.aparicion, x: -4.6, z: 0.3, radio: 1 };
writeFileSync(fe, JSON.stringify(ent, null, 2));
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: mundo, MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no" });
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;
const parar = () => cerrar(procs);

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 500 }, locale: "es-ES" });
await saltarElegirAvatar(ctx);
const errors = [];
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log(`FALLA: ${m}`); } else console.log(`ok: ${m}`); };
try {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !document.getElementById("carga")?.offsetParent, null, { timeout: 60000 });
  await p.waitForFunction(() => globalThis.__numinia.cogibles.lista().length >= 6, null, { timeout: 20000 });
  const lista = await p.evaluate(() => globalThis.__numinia.cogibles.lista().map((c) => `${c.id}:${c.manos}`).join(","));
  ok(/caja-grande:2/.test(lista), `the big crate needs two hands (${lista})`);
  const cerca = await p.evaluate(() => globalThis.__numinia.interaccion ? true : false);
  console.log("diag0", await p.evaluate(() => JSON.stringify({ act: globalThis.__numinia.interaccion.actual?.() ?? null, pos: globalThis.__numinia.session.selfPosition?.(1) ?? null, vis: document.visibilityState, foco: document.activeElement?.tagName, vent: globalThis.__numinia.ventanas?.abiertas?.() ?? null })));
  await p.waitForFunction(() => globalThis.__numinia.interaccion.actual?.(), null, { timeout: 20000 }).catch(() => {}); // the prompt appears once the interaction piece has loaded
  await p.keyboard.press("KeyE");
  await p.waitForFunction(() => globalThis.__numinia.cogibles.mias().length === 1, null, { timeout: 20000 }).catch(() => {});
  const uno = await p.evaluate(() => globalThis.__numinia.cogibles.mias());
  if (uno.length !== 1) console.log("diag", await p.evaluate(() => JSON.stringify({ log: globalThis.__numinia.session.features.log.filter((l) => l.feature === "cogibles").map((l) => `${l.event}:${JSON.stringify(l.msg)}`).slice(-5), pos: globalThis.__numinia.session.predicted ?? null, cerca: globalThis.__numinia.session.features.reachable?.(-3.6, 0.4)?.map((r) => r.key) })));
  ok(uno.length === 1, `one press of E took one thing at once (${uno}) [interaccion ${cerca}]`);
  const segunda = await p.evaluate((a) => { const yo = globalThis.__numinia.session.selfPosition(1); return globalThis.__numinia.cogibles.lista().filter((c) => c.portador < 0 && c.id !== a && c.id !== "caja-grande" && Math.hypot(c.x - yo.x, c.z - yo.z) < 1.95).map((c) => c.id); }, uno[0]); // the nearest other one in reach
  await p.waitForTimeout(700);
  const r = await p.evaluate((id) => globalThis.__numinia.cogibles.coger(id), segunda[0]);
  ok(r.ok, `asked for a second thing (${segunda[0]})`);
  console.log("diag2", await p.evaluate(() => JSON.stringify({ self: globalThis.__numinia.session.entity, lista: globalThis.__numinia.cogibles.lista().map((c) => [c.id, c.portador, c.mano]), ev: globalThis.__numinia.session.features.log.slice(-6).map((l) => `${l.feature}.${l.event}`) })));
  await p.waitForFunction(() => globalThis.__numinia.cogibles.mias().length === 2, null, { timeout: 20000 }).catch(() => {});
  const dos = await p.evaluate(() => globalThis.__numinia.cogibles.lista().filter((c) => c.portador === globalThis.__numinia.session.entity).map((c) => `${c.id}:${c.mano}`));
  ok(dos.length === 2 && new Set(dos.map((x) => x.split(":")[1])).size === 2, `two things, one in each hand (${dos})`);
  await p.waitForTimeout(1500);
  const puestos = await p.evaluate(() => globalThis.__numinia.view.puestos());
  const claves = Object.keys(puestos);
  ok(claves.some((k) => k.endsWith("#izq")) && claves.some((k) => !k.includes("#")), `both hands are drawn (${claves})`);
  if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await p.screenshot({ path: join(process.env.SHOTS, "cogibles-manos.png") }); }
  ok(errors.length === 0, `no page errors ${errors.join(" | ").slice(0, 200)}`);
} finally { await browser.close(); parar(); }
process.exit(fallos ? 1 : 0);

// e2e leg (PZ1, PZ1B): stepping on a jump pad throws the avatar into the air with no gesture, and the takeoff has no network delay, in a real page.
// Starts its OWN server (a copy of the qa-range template with the pad file replaced: one small pad 8 m high, 4 m in front of the arrival
// spot, nobody else's world) and page on E2E_SERVER_PORT / E2E_VITE_PORT. The page WALKS onto the pad (key W) and every animation frame is
// sampled (time, feet position, corrections). Checks: the page learns the pad (its state); the avatar is thrown to ~8 m (±10 %) and comes back to
// the ground on its feet; PZ1B: the delay between the feet reaching the pad's disc and the first upward tick (`despegue_ms` = ticks × 50 ms of the page's own
// clock: a HEADLESS number on localhost, labelled as such; on the old path it is the round trip, and it must be ≤ 1 tick here) and the corrections the page suffered from the first step to the first landing (`correcciones_vuelo`, expected 0); no page error.
// One screenshot mid-air if SHOTS=<folder>.
// Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS, PW_CORE, CHROME. Argument `--medir`: only print the takeoff delay (no ceiling), to measure it on an older base. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearNota } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9794), VP = Number(process.env.E2E_VITE_PORT ?? 9795);
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const ALTURA = 8, PAD_X = 0.94, PAD_Z = 7.2, RADIO = 1.2, DESPEGUE_MAX_MS = process.argv.includes("--medir") ? 1e9 : 50;
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-trampolin-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
writeFileSync(join(tmp, "mundo/entorno/trampolines.json"), JSON.stringify({ schema: "numinia-engine/trampolines@1", activa: true, plataformas: [{ id: "chica", x: PAD_X, y: 0, z: PAD_Z, radio: RADIO, altura: ALTURA, etiqueta: "Jump pad" }] }));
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
const r2 = (v) => Math.round(v * 100) / 100;

let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
  await saltarElegirAvatar(ctx);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("crash", () => errors.push("page crash"));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  // sample the feet after EVERY client tick (20 Hz: a headless page draws only ~5 frames a second, so frames are too coarse for a delay of a few
  // ticks): [tick number, ms, x, y, z, corrections so far]. The hook wraps `session.tick` once the session exists.
  await p.addInitScript(() => { globalThis.__mu = []; let n = 0; const f = () => { const w = globalThis.__numinia; if (w?.session && !w.session.__medido) { w.session.__medido = true; const t = w.session.tick.bind(w.session); w.session.tick = (...a) => { t(...a); if (w.session.entity >= 0) { const q = w.session.predicho(); globalThis.__mu.push([n++, performance.now(), q.x, q.y, q.z, w.session.stats.corrections]); } }; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  const pad = await p.evaluate(() => [...globalThis.__numinia.session.features.stateOf("trampolin").entries()]);
  nota("the page knows the pad", { pad });
  afirma(pad.length === 1 && Number(pad[0][1].altura) === ALTURA, "the page was told the pad and its height", pad);
  // the loading screen (#carga) covers the view until the whole world is in
  await p.waitForFunction(() => { const c = document.getElementById("carga"); return !c || c.hidden; }, null, { timeout: 90000 });
  await p.waitForTimeout(1500); // settle: first snapshots, the spawn correction
  const z0 = await p.evaluate(() => globalThis.__numinia.session.selfPosition(1).z);
  afirma(z0 < PAD_Z - 3, "the avatar starts a few steps from the pad, not on it", r2(z0));
  await p.evaluate(() => { globalThis.__mu.length = 0; });
  // walk onto the pad (W is forward = towards +z from the arrival spot), let go of the key as soon as the feet are in the disc
  await p.keyboard.down("KeyW");
  let llego = false;
  try { await p.waitForFunction((a) => globalThis.__numinia.session.selfPosition(1).z >= a, PAD_Z - RADIO * 0.8, { timeout: 20000 }); llego = true; } catch { /* reported below */ }
  await p.keyboard.up("KeyW");
  afirma(llego, "the avatar walked onto the pad", null);
  // the launch happens by itself (no key): wait until the feet are high, screenshot in the air
  let visto = false;
  try { await p.waitForFunction((h) => globalThis.__numinia.session.selfPosition(1).y > h, ALTURA * 0.6, { timeout: 30000 }); visto = true; } catch { /* reported below */ }
  afirma(visto, "stepping on the pad (no key but W to walk) threw the avatar into the air", await p.evaluate(() => globalThis.__mu.slice(-6)));
  if (SHOTS && visto) await p.screenshot({ path: `${SHOTS}/trampolin-en-el-aire.png` });
  // back on the ground (the avatar may bounce again if it landed on the pad: that is a trampoline)
  let bajo = false;
  try { await p.waitForFunction(() => { const a = globalThis.__mu, m = Math.max(...a.map((r) => r[3])); const k = a.findIndex((r) => r[3] === m); return a.slice(k).some((r) => r[3] < 0.05); }, null, { timeout: 20000 }); bajo = true; } catch { /* reported below */ }
  afirma(bajo, "the avatar came back down to the ground", null);
  const mu = await p.evaluate(() => globalThis.__mu);
  const max = Math.max(...mu.map((r) => r[3]));
  afirma(max >= ALTURA * 0.9 && max <= ALTURA * 1.1, `the apex the page saw is within 10 % of ${ALTURA} m`, r2(max));
  // PZ1B: from the first client tick whose feet are inside the disc to the first tick higher than the ground, counted in ticks (50 ms each)
  const dentro = mu.findIndex((r) => Math.hypot(r[2] - PAD_X, r[4] - PAD_Z) <= RADIO);
  const arriba = dentro < 0 ? -1 : mu.findIndex((r, i) => i >= dentro && r[3] > 0.05);
  const despegueTicks = dentro >= 0 && arriba >= 0 ? mu[arriba][0] - mu[dentro][0] : -1, despegue = despegueTicks * 50;
  // …and the corrections between that first step and the first landing
  const k0 = mu.findIndex((r) => r[3] === max), aterriza = mu.findIndex((r, i) => i > k0 && r[3] < 0.05);
  const correcciones = dentro >= 0 && aterriza >= 0 ? mu[aterriza][5] - mu[Math.max(0, dentro - 1)][5] : -1;
  nota("takeoff (headless, localhost)", { despegue_ticks: despegueTicks, despegue_ms: despegue, correcciones_vuelo: correcciones, apex: r2(max), ticks_medidos: mu.length });
  afirma(despegue >= 0 && despegue <= DESPEGUE_MAX_MS, `the takeoff showed within ${DESPEGUE_MAX_MS} ms of the feet reaching the pad (headless)`, despegue);
  afirma(correcciones === 0, "the page was not corrected from the first step to the first landing", correcciones);
  await ctx.close();

  out.errors = errors;
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) { fallos.push({ que: "the leg threw", dato: String(e?.stack ?? e).slice(0, 600) }); }
await browser.close().catch(() => {});
cerrar(procs);
console.log(JSON.stringify(out, null, 1));
if (!ok) for (const x of procs) console.log(`--- ${x.nombre} log (tail) ---\n${x.log().split("\n").slice(-12).join("\n")}`);
process.exit(ok ? 0 : 1);

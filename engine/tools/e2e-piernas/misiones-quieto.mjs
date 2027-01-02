// e2e leg MIS2: standing near a person who gives quests must not offer them over and over (2026-12-09 live QA in a headset:
// «al estar tan cerca de éstos te intenta coger misiones todo el rato… y una vez que ya estás fuera, ya sí»).
// Starts its OWN server and page (E2E_SERVER_PORT / E2E_VITE_PORT, default 8862 / 5194) on a throwaway data folder with the engine's
// example adventure (Alma stands at 2, -4 with a talking radius of 3 m); nothing else is touched. Counts, per approach:
//   · `shows`  = how many times the prompt «E: hablar con Alma» appeared (hidden → visible),
//   · `offers` = how many conversations (the offer card with the quest) opened.
// A) flat page: walk next to Alma and stand still QUIETO_S seconds (default 12; the numbers in the report used 60): the prompt appears
//    once and nothing opens by itself. E opens the conversation (1 offer); after it is closed the prompt does NOT come back while you
//    stay in reach (quiet), yet E still asks (the verb is always there). Walk out of her reach for 2 s and back: it is offered again.
// B) headset (IWER, an emulated Quest 3, not a real one): near Alma, five trigger pulls aimed at nothing (a trigger pulled for anything else)
//    open at most ONE conversation, not five; a ray on Alma + trigger (an explicit ask) still opens it.
// Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, readFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { caminar, cerrar, crearArrancar, crearNota, sleep, yo } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SP = Number(process.env.E2E_SERVER_PORT ?? 8862), VP = Number(process.env.E2E_VITE_PORT ?? 5194);
const QUIETO_MS = Number(process.env.QUIETO_S ?? 12) * 1000;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-mis2-"));
mkdirSync(join(tmp, "datos"), { recursive: true });
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), DATOS_DIR: join(tmp, "datos"), MUNDO_DIR: join(tmp, "entorno"), SESIONES_DIR: join(tmp, "sesiones") }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], errors }, t0 = Date.now();
const nota = crearNota(out, t0);
// MIDE=1: measuring mode (on a base that fails): record what does not hold and go on, the exit code stays 1
const verifica = (cond, msg, extra = {}) => { if (cond) return; if (process.env.MIDE) { (out.fallos ??= []).push(msg); return; } throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;

/** Open a page (a fresh context = a fresh guest); `vr`: with the headset emulator. */
async function abrir(vr) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
  if (vr) await ctx.addInitScript(IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;
    globalThis.__apuntar = (w) => {
      const r = globalThis.__numinia.view.vr.rig.position, c = globalThis.__iwer.controllers.right, p = c.position;
      const dx = w.x - (r.x + p.x), dy = w.y - (r.y + p.y), dz = w.z - (r.z + p.z);
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
      c.quaternion.set(cy * sx, sy * cx, -sy * sx, cy * cx);
    };`);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(URL_BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
  return p;
}
/** Count the prompt's appearances and the conversations that open, from now on. */
const contar = (p) => p.evaluate(() => {
  const q = globalThis.__q = { shows: 0, offers: 0 }, b = document.getElementById("interactuar"), m = globalThis.__numinia.misiones;
  let vis = !b.hidden, abierto = !!m.dialogo();
  new MutationObserver(() => { const v = !b.hidden; if (v && !vis) q.shows++; vis = v; }).observe(b, { attributes: true, attributeFilter: ["hidden"] });
  m.alCambiar((que) => { if (que !== "dialogo") return; const a = !!m.dialogo(); if (a && !abierto) q.offers++; abierto = a; });
  if (vis) q.shows = 1; // already on screen when counting began: that is the approach's one appearance
});
const cuenta = (p) => p.evaluate(() => ({ ...globalThis.__q, prompt: (() => { const b = document.getElementById("interactuar"); return b.hidden ? "" : b.textContent; })(), abierta: !!globalThis.__numinia.misiones.dialogo() }));

try {
  // ---- A) flat page ----
  const a = await abrir(false);
  await a.waitForFunction(() => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"), null, { timeout: 15000 });
  const alma = await a.evaluate(() => globalThis.__numinia.session.features.cards().find((c) => c.feature === "pnj" && c.key === "alma"));
  const d0 = await caminar(a, alma.at.x, alma.at.z + 1.6);
  await a.waitForFunction(() => /hablar con Alma/.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, { timeout: 6000 });
  await contar(a);
  await sleep(QUIETO_MS);
  const quieto = await cuenta(a);
  nota("A1 quieto junto a Alma", { segundos: QUIETO_MS / 1000, distancia: d0, ...quieto });
  verifica(quieto.shows === 1 && quieto.offers === 0 && /hablar con Alma/.test(quieto.prompt), "quieto: un aviso, ninguna oferta por sí sola", quieto);
  await a.keyboard.press("KeyE"); // asking
  await a.waitForFunction(() => !!globalThis.__numinia.misiones.dialogo(), null, { timeout: 6000 });
  nota("A2 E abre la oferta", await cuenta(a));
  await a.evaluate(() => globalThis.__numinia.misiones.adios()); // closed without taking it
  await sleep(3000);
  const tras = await cuenta(a);
  nota("A3 cerrada: en silencio", tras);
  verifica(tras.offers === 1 && tras.shows === 1 && tras.prompt === "", "cerrada la oferta, el aviso no vuelve mientras sigues a su alcance", tras);
  await a.keyboard.press("KeyE"); // asking again: the key still works
  await a.waitForFunction(() => !!globalThis.__numinia.misiones.dialogo(), null, { timeout: 6000 }).catch(() => {});
  const pedida = await cuenta(a);
  nota("A4 pedirla con E otra vez", pedida);
  verifica(pedida.abierta && pedida.offers === 2, "E sigue abriéndola cuando se pide", pedida);
  await a.evaluate(() => globalThis.__numinia.misiones.adios());
  await sleep(1000);
  // out of her reach (more than her 3 m, for over 1.5 s) and back: offered again, once
  await caminar(a, alma.at.x, alma.at.z + 8, 1.0);
  await sleep(2200);
  const fuera = await cuenta(a);
  await caminar(a, alma.at.x, alma.at.z + 1.6);
  await a.waitForFunction(() => !document.getElementById("interactuar").hidden, null, { timeout: 6000 }).catch(() => {});
  await sleep(2000);
  const vuelta = await cuenta(a);
  nota("A5 fuera y de vuelta", { fuera: fuera.prompt, vuelta });
  verifica(fuera.prompt === "" && vuelta.shows === 2 && /hablar con Alma/.test(vuelta.prompt) && vuelta.offers === 2, "al volver se ofrece de nuevo, una vez", { fuera, vuelta });
  await a.context().close();

  // ---- B) headset ----
  const v = await abrir(true);
  await v.waitForFunction(() => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"), null, { timeout: 15000 });
  await caminar(v, alma.at.x, alma.at.z + 1.6);
  await v.waitForFunction(() => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, { timeout: 15000 }).catch(() => {});
  await v.evaluate(() => document.getElementById("vr").click());
  await v.waitForFunction(() => globalThis.__numinia.view.vr.active, null, { timeout: 20000 });
  await sleep(1500);
  const boton = (b, n, x) => v.evaluate(([b, n, x]) => globalThis.__iwer.controllers[b].updateButtonValue(n, x), [b, n, x]);
  const gatillo = async () => { await boton("right", "trigger", 1); await sleep(90); await boton("right", "trigger", 0); await sleep(500); };
  const cielo = async () => { const me = await yo(v); await v.evaluate((m) => globalThis.__apuntar({ x: m.x, y: m.y + 60, z: m.z }), me); await sleep(300); }; // the ray at the sky: nothing aimed at
  await contar(v);
  await cielo();
  const pulsos = [];
  for (let i = 0; i < 5; i++) {
    await gatillo();
    pulsos.push(await v.evaluate(() => globalThis.__q.offers));
    await v.evaluate(() => globalThis.__numinia.misiones.adios());
    await sleep(500);
  }
  nota("B1 cinco gatillos al aire junto a Alma", { ofertasTrasCadaUno: pulsos });
  verifica(pulsos[4] <= 1, "cinco gatillos al aire abren a lo sumo una oferta", { pulsos });
  // an explicit ask: the ray on Alma + trigger
  const antes = await v.evaluate(() => globalThis.__q.offers);
  await v.evaluate((al) => globalThis.__apuntar({ x: al.x, y: 1.2, z: al.z }), alma.at);
  await sleep(500);
  await gatillo();
  const apuntada = await v.evaluate(() => ({ offers: globalThis.__q.offers, abierta: !!globalThis.__numinia.misiones.dialogo() }));
  nota("B2 rayo sobre Alma + gatillo", { antes, ...apuntada });
  verifica(apuntada.abierta && apuntada.offers === antes + 1, "apuntarle con el rayo la abre (se pide)", apuntada);
  await v.evaluate(() => globalThis.__numinia.view.vr.exit());
  ok = errors.length === 0 && !out.fallos;
  if (!ok) out.error = out.fallos ? "no se cumple lo medido" : "errores de página";
} catch (e) {
  out.error = String(e).split("\n")[0].slice(0, 700);
} finally {
  out.ok = ok;
  await browser.close().catch(() => {});
  cerrar(procs);
  if (!ok) for (const x of procs) out[`log-${x.nombre}`] = x.log().slice(-600);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ }
  console.log(JSON.stringify(out, null, 1));
  console.log(ok ? "E2E MISIONES-QUIETO OK" : "E2E MISIONES-QUIETO FALLA");
  process.exit(ok ? 0 : 1);
}

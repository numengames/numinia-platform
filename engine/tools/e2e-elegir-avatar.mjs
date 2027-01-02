// e2e-elegir-avatar (ELE1): browser check of «Choose your avatar before entering». Starts the REAL server on a throwaway world born from
// the QA Range template (the chooser is ON there) and on a second one with the switch off, opens the built page in one headless Chromium and
// asserts through the DOM and `__numinia`. Needs `npm run build` (the page is served from dist/plaza).
//   Run:  flock <lock> node tools/e2e-elegir-avatar.mjs        Env: E2E_SERVER_PORT (server, default 9900) · E2E_SHOTS=<dir> (keeps the screenshots)
// Not part of `npm test` / `npm run gates`: a browser is needed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RAIZ, abrirNavegador, dormir } from "./espejo-e2e-lib.mjs";
import { crearFoto } from "./e2e-piernas/_arnes.mjs";
import { ACCIONES } from "../apps/plaza/teclas.ts";
import { CONTRATO_INTERRUPTOR } from "../apps/plaza/interruptor-ui.ts";

const PUERTO = Number(process.env.E2E_SERVER_PORT ?? 9900);
const FOTOS = process.env.E2E_SHOTS ?? "";
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const plaza = process.env.E2E_PLAZA_DIST ?? join(RAIZ, "dist/plaza");
if (!existsSync(join(plaza, "index.html"))) throw new Error(`Missing ${plaza}/index.html: build the plaza first`);
const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|JWT_SECRET|ADMIN_CODE|WWW_DIR|APPS_DIR)/.test(k)));

function arrancar(env) {
  const hijo = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: RAIZ, env, stdio: ["ignore", "pipe", "pipe"] });
  const log = []; const guardar = (d) => log.push(String(d));
  hijo.stdout.on("data", guardar); hijo.stderr.on("data", guardar);
  return new Promise((ok, mal) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (log.join("").includes("[instancia]")) { clearInterval(t); ok({ hijo, log }); }
      else if (hijo.exitCode !== null || Date.now() - t0 > 40000) { clearInterval(t); hijo.kill("SIGTERM"); mal(new Error(`the server did not start:\n${log.join("")}`)); }
    }, 100);
  });
}
const parar = async (hijo) => { if (hijo.exitCode === null) { hijo.kill("SIGTERM"); await new Promise((r) => { hijo.once("exit", r); setTimeout(r, 3000); }); } };

/** A world born from the QA Range template; `interruptor` = what funciones.json says about «elegir-avatar» afterwards. */
async function mundo(puerto, interruptor) {
  const carpeta = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-elegir-")), raiz = join(carpeta, "mundo");
  const env = { ...limpio(), PORT: String(puerto), HOST: "127.0.0.1", MOTOR_MUNDO: raiz, MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no", MOTOR_ADMIN: "codigo-de-administracion-e2e-largo", MOTOR_SECRET: "secreto-de-prueba-e2e-largo-0123456789", WWW_DIR: join(RAIZ, "dist/plaza") };
  env.WWW_DIR = plaza; // An isolated build avoids overwriting the shared page during concurrent work.
  const a = await arrancar(env); await parar(a.hijo); // the first start only makes the world from the template
  const f = join(raiz, "entorno/funciones.json"), j = JSON.parse(readFileSync(f, "utf8"));
  assert.equal(j["elegir-avatar"], true, "the QA Range template turns the chooser on");
  j["elegir-avatar"] = interruptor; writeFileSync(f, JSON.stringify(j, null, 2));
  const b = await arrancar(env);
  return { url: `http://127.0.0.1:${puerto}/`, async parar() { await parar(b.hijo); rmSync(carpeta, { recursive: true, force: true }); } };
}

const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.session?.entity >= 0 && globalThis.__numinia.probe?.done && document.getElementById("carga")?.hidden !== false, null, { timeout: 60000 });
const yo = (p) => p.evaluate(() => { const s = globalThis.__numinia.session.selfPosition(1); return { x: s.x, z: s.z }; });
const abierto = (p) => p.evaluate(() => !!document.getElementById("elegir-avatar-panel")?.open);
const foto = crearFoto(FOTOS);
let hecho = 0; const ok = (m) => { hecho++; console.log(`ok ${hecho} · ${m}`); };

const nav = await abrirNavegador();
let m = null;
try {
  // ---------- switch ON (QA Range) ----------
  m = await mundo(PUERTO, true);
  const ctx = await nav.browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage(); const errores = []; p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(`${m.url}?webgl2`); await listo(p);
  await p.waitForSelector("#elegir-avatar-panel[open]", { timeout: 20000 });
  const tarjetas = await p.locator("#elegir-avatar-panel button[data-clave]").evaluateAll(b => b.map(x => ({ clave: x.dataset.clave, marcada: x.getAttribute("aria-pressed") })));
  assert.ok(tarjetas.length >= 2, `cards: ${tarjetas.length}`);
  assert.equal(tarjetas.filter((t) => t.marcada === "true").length, 1, "one preselected");
  ok(`the chooser opens after loading with ${tarjetas.length} cards and one preselected`);
  assert.equal(await p.evaluate(() => document.activeElement?.matches('#elegir-avatar-panel button[data-clave][aria-pressed="true"]')), true, "focus on the selected card");
  const antes = await yo(p);
  const adelante = ACCIONES.find(x => x.id === "adelante").defecto[0];
  await p.keyboard.down(adelante); await dormir(700); await p.keyboard.up(adelante);
  const despues = await yo(p);
  assert.ok(Math.hypot(despues.x - antes.x, despues.z - antes.z) < 0.3, "the world's keys stand still while it is open");
  ok("the person does not move before choosing");
  await foto(p, "elegir-avatar-escritorio");
  const otra = tarjetas.find((t) => t.marcada !== "true").clave;
  const tarjeta = p.locator(`#elegir-avatar-panel button[data-clave="${otra}"]`);
  await tarjeta.click();
  assert.equal(await tarjeta.getAttribute("aria-pressed"), "true");
  const nombre = (await tarjeta.innerText()).trim();
  assert.ok(nombre && await p.locator("#elegir-avatar-panel section").getByRole("heading", { name: nombre, exact: true }).isVisible(), "the selection is named above the Enter button");
  const credito = await p.locator('#elegir-avatar-panel [role="status"]').innerText();
  assert.ok(credito && (await tarjeta.getAttribute("title")) === `${nombre} · ${credito}`, "live credit matches the selected card");
  await p.click("#elegir-avatar-entrar");
  await p.waitForFunction(() => !document.getElementById("elegir-avatar-panel"), null, { timeout: 5000 });
  const indice = Number(otra.split(":")[1]);
  await p.waitForFunction((i) => { const v = globalThis.__numinia.session.features.stateOf("avatar").get(String(globalThis.__numinia.session.entity)); return v?.tipo === "casa" && v.modelo === i; }, indice, { timeout: 8000 });
  assert.ok(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("numinia.avatar-entrada."))), "remembered on this device");
  ok(`Enter sends the choice (casa ${indice}) to the server and remembers it`);
  await p.reload(); await listo(p); await dormir(4000);
  assert.equal(await abierto(p), false, "no second question");
  ok("after a reload on the same device it does not ask again");
  // the wardrobe keeps «Change avatar» and gains «ask me again»
  await p.locator("#hud-personaje-abrir").click();
  await p.locator("#ficha[open]").getByRole("button", { name: /^(Cambiar avatar|Change avatar)$/ }).click();
  await p.waitForSelector("#avatar-preguntar-otra-vez", { state: "visible", timeout: 5000 });
  await p.click("#avatar-preguntar-otra-vez");
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("numinia.avatar-entrada.")).length), 0);
  ok("«Ask me to choose again» forgets the device's memory");
  await p.reload(); await listo(p);
  await p.waitForSelector("#elegir-avatar-panel[open]", { timeout: 20000 });
  assert.equal(await tarjeta.getAttribute("aria-pressed"), "true", "the avatar worn is preselected");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => !document.getElementById("elegir-avatar-panel"), null, { timeout: 5000 });
  assert.ok(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("numinia.avatar-entrada."))), "Esc = Enter with what is selected");
  ok("asked again; the worn avatar is preselected; Esc enters with it");
  assert.deepEqual(errores, [], `page errors: ${errores.join(" | ")}`);
  await ctx.close();

  // ---------- phone layout ----------
  const tel = await nav.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const q = await tel.newPage(); await q.goto(`${m.url}?webgl2`); await listo(q);
  await q.waitForSelector("#elegir-avatar-panel[open]", { timeout: 20000 });
  const caja = await q.evaluate(() => { const r = document.getElementById("elegir-avatar-panel").getBoundingClientRect(), b = document.getElementById("elegir-avatar-entrar").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bx: b.x, by: b.y, bw: b.width, bh: b.height, ancho: innerWidth, alto: innerHeight, sobra: document.documentElement.scrollWidth - innerWidth }; });
  assert.ok(caja.x >= 0 && caja.x + caja.w <= caja.ancho + 0.5 && caja.y >= 0 && caja.y + caja.h <= caja.alto + 0.5, `fits 390×844: ${JSON.stringify(caja)}`);
  assert.ok(caja.by >= 0 && caja.by + caja.bh <= caja.alto && caja.bh >= CONTRATO_INTERRUPTOR.objetivoTactilPx, "the Enter button is in sight and meets the touch target");
  await foto(q, "elegir-avatar-movil");
  ok("phone 390×844: the card fits and Enter is in sight");
  await tel.close();
  await m.parar(); m = null;

  // ---------- switch OFF ----------
  m = await mundo(PUERTO, false);
  const c2 = await nav.browser.newContext({ viewport: { width: 1280, height: 720 } });
  const r = await c2.newPage(); await r.goto(`${m.url}?webgl2`); await listo(r); await dormir(4000);
  assert.equal(await r.evaluate(() => !!document.getElementById("elegir-avatar-panel")), false, "off: nothing is shown");
  ok("switch off: no chooser");
  await c2.close();
  console.log(`e2e-elegir-avatar: ${hecho} checks passed`);
} finally {
  await nav.cerrar().catch(() => {});
  if (m) await m.parar().catch(() => {});
}

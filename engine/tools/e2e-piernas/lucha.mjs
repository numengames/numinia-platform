// e2e leg (combate h2 + PVP): the character HUD shows the real Estado and Carga, and the three kit slots work. Starts its OWN
// server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 8798 / 5180) on a throwaway world: entorno.json with the
// player appearing next to the default creature (24, 10) and `pvp: true`; nothing of the house's worlds is touched. Then:
//  1) The «Qué hay de nuevo» card shows the running version (and is closed). The HUD reads Estado «Estable» and Carga 0 / 100 and
//     the three slots are buttons (no «Próximamente»).
//  2) Key 3 (Discontinuidad, costs 55) with Carga 0 is REFUSED by the server and the notice says so; the Carga does not move.
//  3) Key 1 (Corte Breve, gives Carga) raises the Carga; with enough Carga key 2 (Incisión Semántica, costs 30) LOWERS it.
//  4) E2E_PVP=1 only: a second page B (same browser, second context) joins; A strikes B until Aletargado, A sees the Estado
//     labels over B (≈ Desestabilizado, ? Confundido, ‼ Colapsado, ☾ Aletargado), one picture per blow (pvp-1…4).
// Env: SHOTS=<folder> saves pictures (novedades, hud-0, hud-carga, hud, pvp-1…4). Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearNota, sleep } from "./_arnes.mjs";
import { puertaLibro } from "./_puerta-libro.mjs";
import { ACCIONES } from "../../apps/plaza/teclas.ts";
import { ECLIPSE, HABILIDADES } from "../../features/lucha/habilidades.ts";

const tecla = (n, segunda = true) => (segunda ? "Shift+" : "") + ACCIONES.find(x => x.id === `barra${n}`).defecto[0];

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
// CHROME wins; else the newest chrome-headless-shell the Playwright cache has (highest revision), whatever number it is today.
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const PVP = process.env.E2E_PVP === "1";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8798), VP = Number(process.env.E2E_VITE_PORT ?? 5180);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-lucha-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 21, z: 10, radio: 1 }, pvp: PVP }, null, 2));

// the house creature, but coming back 1 s after it dissolves (a few Corte Breve may finish it: the leg must not depend on the dice),
// and pinned (`fija`): since creatures walk and strike on their own, a slow page could be felled before step 3 and every ability refused
// («Estás caído»); this leg is about the slots, not the walk (test/lucha-persigue.test.ts covers that)
writeFileSync(join(entorno, "lucha.json"), JSON.stringify({ schema: "numinia-engine/lucha@1", criaturas: [{ id: "guardian-1", especie: "guardian-crisalida", x: 24, y: 0, z: 10, reaparicion: 1, fija: true }] }));
const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  const hud = () => a.evaluate(() => ({
    estado: globalThis.__numinia.estado.actual?.() ?? null,
    carga: globalThis.__numinia.carga.actual?.() ?? null,
    hudEstado: document.querySelector('#hud-personaje ol[aria-label="Escalera del estado"]')?.previousElementSibling?.firstElementChild?.innerText ?? null,
    hudCarga: document.querySelector('#hud-personaje [role="meter"][aria-label="Carga"]')?.parentElement?.innerText ?? "",
    botones: [...document.querySelectorAll("#barra-huecos [data-fila='1'][data-hueco]")].slice(0, 3).map((b) => b.getAttribute("aria-label") ?? ""),
    sueltas: document.querySelectorAll("#habilidades button[data-habilidad]").length,
    pronto: document.querySelectorAll("#habilidades .prox").length,
    avisos: document.getElementById("avisos")?.textContent ?? "",
  }));
  const carga = () => a.evaluate(() => Math.round(globalThis.__numinia.lucha.carga()));
  const foto = async (n) => { if (SHOTS) await a.screenshot({ path: `${SHOTS}/${n}.png` }); };

  // 1) the news, then the HUD — ux2-barra: the news is a notice in the bell's history (no card over the HUD): the bell
  // counts it, opening the bell shows it whole and remembers the version
  const version = JSON.parse((await import("node:fs")).readFileSync(join(REPO, "package.json"), "utf8")).version;
  const campanaBtn = a.locator("#avisos-abrir");
  const cuenta = campanaBtn.locator("span:not([hidden])").filter({ hasText: /^\d+$/ });
  await cuenta.waitFor({ state: "attached", timeout: 8000 });
  const campana = { contador: await cuenta.textContent(), tarjeta: await a.locator("#novedades").count() };
  if (!Number(campana.contador) || !(await campanaBtn.getAttribute("aria-label")).includes(campana.contador)) throw new Error("Unread badge differs from the bell name");
  await puertaLibro(a, "ir-avisos");
  const avisos = a.locator("#avisos-centro[open]");
  await avisos.locator("aside button").filter({ hasText: `v${version}` }).click({ timeout: 5000 });
  const pagina = avisos.locator("section");
  const titulo = await pagina.getByRole("heading").innerText();
  const items = await pagina.locator("p:not([tabindex])").allInnerTexts();
  await pagina.getByRole("button", { name: /^(Marcar como leído|Mark as read)$/ }).click();
  const tarjeta = { titulo, items: items.filter(Boolean), guardada: await a.evaluate(() => localStorage.getItem("numinia.novedades.version")) };
  nota("1 novedades en la campana", { ...campana, ...tarjeta });
  if (campana.tarjeta || !campana.contador || !tarjeta.titulo.includes(version) || !tarjeta.items.length || tarjeta.guardada !== version) throw new Error(`news for ${version} not in the bell: ${JSON.stringify({ campana, tarjeta })}`);
  await foto("novedades");
  await a.keyboard.press("Escape");
  await a.waitForFunction(() => globalThis.__numinia.lucha.activo(), null, { timeout: 15000 });
  // Desktop keeps shortcuts on row one and puts the kit first on row two.
  await a.waitForFunction(names => names.every((nombre, h) => {
    const b = document.querySelector(`#barra-huecos [data-fila="1"][data-hueco="${h}"]`);
    return b?.getClientRects().length && b.getAttribute("aria-label")?.includes(nombre);
  }), HABILIDADES.map(k => ECLIPSE[k].nombre), { timeout: 8000 });
  await a.locator('#hud-personaje [role="meter"][aria-label="Carga"]').waitFor({ timeout: 5000 });
  const h1 = await hud();
  nota("1 HUD con Estado y Carga", h1);
  if (h1.hudEstado !== "Estable") throw new Error(`Estado: ${h1.hudEstado}`);
  if (!h1.carga || h1.carga.valor !== 0 || h1.carga.max !== 100 || !h1.hudCarga.includes("0 / 100")) throw new Error(`Carga: ${JSON.stringify(h1.carga)}`);
  if (h1.pronto !== 0) throw new Error("slots still say Próximamente");
  if (h1.sueltas !== 0) throw new Error(`the loose ability buttons are still drawn (${h1.sueltas})`);
  await a.mouse.click(550, 350);   // focus the canvas, never an input
  await foto("hud-0");

  // 2) Discontinuidad (55) without Carga: refused, said, Carga unchanged
  await a.keyboard.press(tecla(3));
  await a.waitForFunction(() => document.getElementById("avisos")?.textContent.trim().length > 0, null, { timeout: 4000 });
  const h2 = await hud();
  nota("2 tecla 3 sin Carga", { aviso: h2.avisos, carga: await carga() });
  if ((await carga()) !== 0) throw new Error("Carga moved on a refused ability");

  // 3) Corte Breve raises it; Incisión (30) lowers it
  let subio = 0;
  const enPie = () => a.waitForFunction(() => globalThis.__numinia.lucha.criaturas().some((c) => c.modo !== "disuelta"), null, { timeout: 6000 });
  for (const t = Date.now(); Date.now() - t < 30000 && (await carga()) < 30; ) { await enPie(); await a.keyboard.press(tecla(1)); await sleep(1100); subio++; }
  const alta = await carga();
  nota("3 tecla 1 sube la Carga", { carga: alta, pulsaciones: subio });
  if (alta < 30) throw new Error(`Carga never reached 30: ${alta}`);
  await sleep(1300);   // the HUD re-reads once a second
  await foto("hud-carga");
  await enPie(); await sleep(300);
  await a.keyboard.press(tecla(2));
  await a.waitForFunction((v) => Math.round(globalThis.__numinia.lucha.carga()) < v, alta, { timeout: 4000 });
  const baja = await carga();
  // 3b) cooldown on the slot: Incisión (4 s) was just confirmed (read at once: a screenshot under software GL can take seconds), so its slot is still dark with the seconds left, and
  // pressing it again sends nothing and says so; Corte Breve (1 s) is long ready.
  const hueco = k => `#barra-huecos button[data-fila="1"][data-hueco="${HABILIDADES.indexOf(k)}"]`;
  const slot = k => a.locator(hueco(k)).evaluate(b => {
    const e = [...b.querySelectorAll('span[aria-hidden="true"]')].find(x => /^\d/.test(x.textContent));
    return { enfria: b.hasAttribute("data-enfria") && b.classList.contains("enfriando"), oculto: !e?.getClientRects().length, digitos: e?.innerText ?? "", etiqueta: b.getAttribute("aria-label") ?? "" };
  });
  // the bar shades its slots every 100 ms: wait for the shade to appear (by condition, not by a fixed pause) before reading it
  await a.locator(`${hueco("incision-semantica")}[data-enfria]`).waitFor({ timeout: 1500 });
  const inc = await slot("incision-semantica"), corte = await slot("corte-breve");
  const usosAntes = await a.evaluate(() => globalThis.__numinia.lucha.enfriamiento("incision-semantica").restanteMs);
  await a.keyboard.press(tecla(2));
  await a.waitForFunction(() => /recarg|recharg/i.test(document.getElementById("avisos")?.textContent ?? ""), null, { timeout: 3000 }).catch(() => {});
  const avisoRecarga = (await hud()).avisos;
  nota("3b enfriamiento en la casilla", { incision: inc, corte, restanteMs: usosAntes, aviso: avisoRecarga.slice(-80) });
  await foto("enfriamiento");
  if (!inc.enfria || inc.oculto || !/^\d/.test(inc.digitos) || !/recarg|recharg/i.test(inc.etiqueta)) throw new Error(`Incisión slot does not show its cooldown: ${JSON.stringify(inc)}`);
  if (corte.enfria || !corte.oculto) throw new Error(`Corte Breve still cooling after its 1 s: ${JSON.stringify(corte)}`);
  if (!/recarg|recharg/i.test(avisoRecarga)) throw new Error(`pressing a cooling slot said nothing: «${avisoRecarga}»`);
  nota("3 tecla 2 baja la Carga", { antes: alta, despues: baja, hudCarga: (await hud()).hudCarga.replace(/\s+/g, " ").slice(0, 120) });
  await sleep(1300);   // the HUD re-reads once a second
  const h3 = await hud();
  if (!h3.hudCarga.includes(`${baja} / 100`)) throw new Error(`HUD bar says «${h3.hudCarga}», Carga is ${baja}`);
  await foto("hud");
  await a.waitForFunction(sel => { const b = document.querySelector(sel); return b && !b.hasAttribute("data-enfria") && !b.classList.contains("enfriando"); }, hueco("incision-semantica"), { timeout: 6000 });
  nota("3b la casilla vuelve a estar lista", await slot("incision-semantica"));

  // 3c) CON1: the Book's «Spells» page lists the kit, «Actions» does not; ability 1 dragged-by-slot-number to slot 3 casts with the key 3
  await puertaLibro(a, "ir-conjuros");
  const filas = id => a.locator(`#libro-area[aria-labelledby="libro-tab-${id}"] aside button[data-sel]`);
  await filas("conjuros").first().waitFor({ timeout: 15000 });
  const conj = await a.evaluate(() => ({
    ids: [...document.querySelectorAll("#libro-area aside button[data-sel]")].map((f) => f.dataset.sel),
    cinta: document.getElementById("libro-tab-conjuros")?.getAttribute("aria-selected"),
    arrastrables: [...document.querySelectorAll("#libro-area aside button[data-sel]")].every((f) => f.draggable),
  }));
  nota("3c libro: conjuros", conj);
  if (conj.ids.join() !== "habilidad-1,habilidad-2,habilidad-3" || conj.cinta !== "true" || !conj.arrastrables) throw new Error(`Spells page: ${JSON.stringify(conj)}`);
  const elegir = async () => {
    await a.locator('#libro-area aside button[data-sel="habilidad-1"]').click();
    await a.locator("#libro-area").getByRole("button", { name: /^(Put on the bar|Poner en la barra)$/ }).click();
    await a.locator('#libro-area button[data-posicion="2"]').waitFor({ timeout: 5000 });
  };
  await elegir();
  await foto("conjuros");
  const cambiar = async id => {
    await a.locator('#libro [data-sec="indice"]').click();
    await a.locator(`#libro-area button[data-sel="ir-${id}"]`).click();
    await filas(id).first().waitFor({ timeout: 8000 });
  };
  await cambiar("acciones");
  const enAcciones = await filas("acciones").evaluateAll(bs => bs.map(b => b.dataset.sel).filter(i => i.startsWith("habilidad")));
  if (enAcciones.length) throw new Error(`abilities listed on Actions: ${enAcciones}`);
  await cambiar("conjuros");
  await elegir();
  await a.locator('#libro-area button[data-posicion="2"]').click();
  await a.waitForFunction(() => globalThis.__numinia.inventario.barra()?.huecos?.[2] === "a:habilidad-1", null, { timeout: 8000 });
  await a.keyboard.press("Escape");
  await a.waitForFunction(() => document.getElementById("libro").hidden, null, { timeout: 4000 }).catch(() => {});
  await a.mouse.click(550, 350);
  await sleep(1200);                                 // Corte Breve (1 s) is ready again
  await enPie();
  const antes3 = await carga();
  await a.keyboard.press(tecla(3, false));
  await a.waitForFunction((v) => Math.round(globalThis.__numinia.lucha.carga()) !== v, antes3, { timeout: 5000 });
  nota("3c tecla 3 lanza el conjuro 1", { antes: antes3, despues: await carga() });

  // 4) PVP labels (only with E2E_PVP=1)
  if (PVP) {
    const ctxB = await browser.newContext({ viewport: { width: 700, height: 500 } });
    const b = await ctxB.newPage();
    b.on("pageerror", (e) => errors.push(String(e)));
    await b.goto(BASE);
    await b.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
    const idB = await b.evaluate(() => globalThis.__numinia.session.entity);
    await sleep(1500);
    const vistos = [];
    for (let i = 0; i < 4; i++) {
      await a.evaluate((id) => globalThis.__numinia.lucha.golpear(`p:${id}`), idB);
      await sleep(1100);
      vistos.push(await a.evaluate((id) => globalThis.__numinia.lucha.estadoDe(id), idB));
      await foto(`pvp-${i + 1}`);
    }
    const avisoA = (await hud()).avisos;
    nota("4 PVP: golpes a B", { estadoDeB: vistos, avisoA, estadoPropioB: await b.evaluate(() => globalThis.__numinia.estado.actual?.() ?? null) });
    if (!vistos.some((v) => v !== "ninguno")) throw new Error(`no Estado heard over B: ${JSON.stringify(vistos)} ${avisoA}`);
    await ctxB.close();
  }
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").filter((l) => l.includes("lucha") || l.includes("mundo")).slice(-12);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);

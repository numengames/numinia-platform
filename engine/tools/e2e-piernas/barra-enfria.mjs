// e2e leg (BAR2, headless): the dash slot darkens, shows the whole seconds left and clears; reduced motion keeps the dim without the sweep; the jetpack in a slot wears
// its picture; the reel-in is not a default slot. Own server (a world with a jetpack) and page. Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS=<folder>. Exit 0 = right.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
const PW = process.env.PW_CORE ?? REPO + "/node_modules/playwright-core";
const CHROME = resolveChrome();
const { chromium } = createRequire(import.meta.url)(PW);
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8859), VP = Number(process.env.E2E_VITE_PORT ?? 5359), DIR = `${process.env.TMPDIR ?? tmpdir()}/barra-enfria-${process.pid}`;
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR + "/entorno", { recursive: true }); mkdirSync(DIR + "/datos", { recursive: true });
writeFileSync(DIR + "/entorno/entorno.json", JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }));
writeFileSync(DIR + "/entorno/jetpacks.json", JSON.stringify({ schema: "numinia-engine/jetpacks@1", activa: true, sitios: [{ id: "m1", x: 1.2, y: 0, z: 0, etiqueta: "Mochila de prueba" }] }));
const run = (cmd, args, env) => spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore", detached: true });
const srv = run("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: DIR + "/entorno", DATOS_DIR: DIR + "/datos" });
const vite = run("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
const kill = () => { for (const p of [srv, vite]) try { process.kill(-p.pid); } catch { /* gone */ } rmSync(DIR, { recursive: true, force: true }); };
for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${SP}/status`)).ok && (await fetch(`http://127.0.0.1:${VP}/`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const out = {}, fallos = [];
const URL_ = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && document.querySelector("#barra-huecos .bh"), null, { timeout: 90000 });
const foto = async (pg, n) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); const r = await pg.locator("#barra-huecos").boundingBox(); await pg.screenshot({ path: `${SHOTS}/${n}.png`, clip: r ? { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 20), width: Math.min(1440, r.width + 40), height: r.height + 40 } : undefined }); await pg.screenshot({ path: `${SHOTS}/${n}-pagina.png` }); };
const estado = (pg, rotulo) => pg.evaluate((k) => { const b = [...document.querySelectorAll("#barra-huecos .bh")].find((x) => x.querySelector("kbd")?.textContent === k && !x.closest("[hidden]")); if (!b) return null; const a = getComputedStyle(b, "::after"); return { enfriando: b.classList.contains("enfriando"), numero: b.querySelector(".espera")?.textContent ?? null, enfria: b.style.getPropertyValue("--enfria"), fondo: a.backgroundImage.slice(0, 40), label: b.getAttribute("aria-label"), title: b.title }; }, rotulo);
try {
  for (const reducido of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: reducido ? "reduce" : "no-preference" });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
    await p.goto(URL_); await listo(p); await p.waitForFunction(() => { const c = document.querySelector("#carga"); return !c || c.hidden || getComputedStyle(c).display === "none" || getComputedStyle(c).opacity === "0" || getComputedStyle(c).visibility === "hidden"; }, null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(2000);
    await p.evaluate(() => globalThis.__numinia.inventario.ponerEnHueco(0, 0, { tipo: "accion", id: "impulso" })); await p.waitForTimeout(1200); // the dash is not in the first ten of the default: put it in slot 1
    if (!reducido) { // before the dash: the pack must be within reach
      await p.evaluate(() => globalThis.__numinia.jetpack.coger("m1")); await p.waitForTimeout(1500);
      const it = await p.evaluate(() => globalThis.__numinia.inventario.lista().find((o) => o.clase === "jetpack") ?? null);
      if (!it) fallos.push("no jetpack in the bag");
      else {
        await p.evaluate((id) => globalThis.__numinia.inventario.ponerEnHueco(0, 9, { tipo: "objeto", id }), it.id); await p.waitForTimeout(1200);
        const s = await estado(p, "0"); const svg = await p.evaluate(() => [...document.querySelectorAll("#barra-huecos .bh")].find((x) => x.querySelector("kbd")?.textContent === "0")?.classList.contains("con-foto"));
        out.jetpack = { ...s, conFoto: svg }; await foto(p, "jetpack-hueco");
        if (!svg) fallos.push("the jetpack slot does not wear its picture");
      }
    }
    const lista = await p.evaluate(() => [...document.querySelectorAll("#barra-huecos .bh-fila[data-fila='0'] .bh")].filter((b) => !b.hidden && !b.classList.contains("vacio")).map((b) => ({ k: b.querySelector("kbd").textContent, label: b.getAttribute("aria-label"), title: b.title })));
    const dash = lista.find((h) => /Dash|Impulso/i.test(h.label));
    const tag = reducido ? "reducido" : "normal";
    out["huecos_" + tag] = lista.map((h) => h.label);
    if (!dash) { fallos.push(tag + ": no dash slot in the default bar: " + JSON.stringify(lista)); await ctx.close(); continue; }
    if (lista.some((h) => /sedal|Reel/i.test(h.label))) fallos.push(tag + ": the reel-in must not be a default slot on a desktop (E does it)");
    await p.keyboard.press("Digit" + (dash.k === "0" ? "0" : dash.k)); await p.waitForTimeout(500);
    const e1 = await estado(p, dash.k); out["enfriando_" + tag] = e1; await foto(p, "enfria-" + tag);
    if (!e1?.enfriando || !/^[12]$/.test(e1.numero ?? "")) fallos.push(tag + ": the dash slot does not show the cooldown number: " + JSON.stringify(e1));
    if (!/recharging|recargando/.test(e1?.label ?? "")) fallos.push(tag + ": a reader is not told it recharges: " + e1?.label);
    if (reducido ? e1?.fondo?.includes("conic") : !e1?.fondo?.includes("conic")) fallos.push(tag + ": the sweep is " + (reducido ? "on under reduced motion" : "missing") + ": " + e1?.fondo);
    await p.waitForTimeout(2600);
    const e2 = await estado(p, dash.k); out["listo_" + tag] = e2;
    if (e2?.enfriando || e2?.numero !== null || !/^(Slot|Hueco)/.test(e2?.label ?? "")) fallos.push(tag + ": the slot did not clear / lost its name: " + JSON.stringify(e2));
    if (errs.length) fallos.push(tag + " page errors: " + errs.join("; ").slice(0, 300));
    await ctx.close();
  }
} catch (e) { fallos.push("error: " + e.message); }
out.fallos = fallos; await browser.close().catch(() => {}); kill();
console.log(JSON.stringify(out, null, 1)); process.exit(fallos.length ? 1 : 0);

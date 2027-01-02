// e2e leg (action bar of numbered slots, headless): the default bar (today's instant actions) → pick up the jetpack (it does NOT go on) → drag it from the Bag to slot 1
// → «Put on the bar» on the card puts it on slot 3 too → close the Bag, key 1 puts it on, fly, land, key 1 takes it off → reload: slot 1 still holds it (kept on the server)
// → a phone draws 5 slots per row. Own server (a world with a jetpack) and page. Env: E2E_SERVER_PORT (8858), E2E_VITE_PORT (5358), SHOTS=<folder>. Exit 0 = right.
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
const SP = Number(process.env.E2E_SERVER_PORT ?? 8858), VP = Number(process.env.E2E_VITE_PORT ?? 5358), DIR = `${process.env.TMPDIR ?? tmpdir()}/barra-huecos-${process.pid}`;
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
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  const foto = async (pg, n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  await p.goto(URL_); await listo(p); await p.waitForTimeout(2500);
  const huecos = (pg) => pg.evaluate(() => [...document.querySelectorAll("#barra-huecos .bh-fila[data-fila='0'] .bh")].filter((b) => !b.hidden).map((b) => ({ k: b.querySelector("kbd")?.textContent, t: b.querySelector(".bh-n")?.textContent, vacio: b.classList.contains("vacio"), w: Math.round(b.getBoundingClientRect().width), puesto: b.classList.contains("puesto") })));
  const fila = await huecos(p); out.escritorio = { huecos: fila.length, rotulos: fila.map((h) => h.k).join(""), primeros: fila.filter((h) => !h.vacio).map((h) => h.t), ancho: fila[0]?.w };
  if (fila.length !== 10) fallos.push("a desktop draws 10 slots in the first row, not " + fila.length);
  if (fila.map((h) => h.k).join("") !== "1234567890") fallos.push("slots are numbered 1…0: " + fila.map((h) => h.k).join(""));
  if (fila[0].vacio) fallos.push("the default bar is today's instant actions: slot 1 is empty");
  const guardada0 = await p.evaluate(() => globalThis.__numinia.inventario.barra().guardada);
  if (guardada0) fallos.push("a person who never touched the bar has nothing saved (the page draws the default)");
  await foto(p, "barra-defecto");
  // pick up: it goes to the bag, NOT on the back
  await p.evaluate(() => globalThis.__numinia.jetpack.coger("m1")); await p.waitForTimeout(1500);
  const it = await p.evaluate(() => (globalThis.__numinia.inventario.lista().find((o) => o.clase === "jetpack") ?? null));
  if (!it) fallos.push("E did not put the jetpack in the bag");
  else {
    out.alCoger = { portado: it.portado, mia: await p.evaluate(() => globalThis.__numinia.jetpack.mia() !== null) };
    if (it.portado || out.alCoger.mia) fallos.push("picking the jetpack up put it on: it must wait for its slot key");
    // drag it from the Bag to slot 1 (the real pointer)
    await p.keyboard.press("KeyI"); await p.waitForSelector(`#inventario button.hueco[data-id="${it.id}"]`, { timeout: 8000 });
    const de = await p.locator(`#inventario button.hueco[data-id="${it.id}"]`).boundingBox();
    const a = await p.locator("#barra-huecos .bh-fila[data-fila='0'] .bh").first().boundingBox();
    await p.mouse.move(de.x + de.width / 2, de.y + de.height / 2); await p.mouse.down();
    await p.mouse.move(de.x + de.width / 2 + 20, de.y + de.height / 2 - 20, { steps: 4 });
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2, { steps: 12 }); await foto(p, "arrastrando"); await p.mouse.up(); await p.waitForTimeout(1200);
    out.tras_arrastre = await p.evaluate(() => globalThis.__numinia.inventario.barra().huecos.slice(0, 3));
    if (out.tras_arrastre[0] !== "o:" + it.id) fallos.push("dragging the jetpack onto slot 1 did not put it there: " + JSON.stringify(out.tras_arrastre));
    // the keyboard / touch twin: the card's «Put on the bar», then the slot number 3
    await p.locator(`#inventario button.hueco[data-id="${it.id}"]`).click(); await p.waitForTimeout(300);
    await p.locator("#inventario .ficha-objeto button.en-barra").click(); await p.waitForSelector("#inventario .en-barra-hueco", { timeout: 5000 });
    out.botones_hueco = await p.locator("#inventario .en-barra-hueco").count();
    await foto(p, "poner-en-la-barra");
    await p.locator("#inventario .en-barra-hueco", { hasText: /^3$/ }).first().click(); await p.waitForTimeout(1200);
    out.tras_boton = await p.evaluate(() => globalThis.__numinia.inventario.barra().huecos.slice(0, 4));
    if (out.tras_boton[2] !== "o:" + it.id || out.tras_boton[0] !== "") fallos.push("«Put on the bar» + 3 must MOVE it to slot 3 (the same thing is in one slot only): " + JSON.stringify(out.tras_boton));
    // back to slot 1 by the same twin so the rest follows the story
    await p.locator("#inventario .ficha-objeto button.en-barra").click(); await p.locator("#inventario .en-barra-hueco", { hasText: /^1$/ }).first().click(); await p.waitForTimeout(1000);
    await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    // key 1: on; fly; land; key 1: off
    await p.keyboard.press("Digit1"); await p.waitForTimeout(1500);
    out.tecla1 = { mia: await p.evaluate(() => globalThis.__numinia.jetpack.mia() !== null), puesto: (await huecos(p))[0].puesto };
    if (!out.tecla1.mia) fallos.push("key 1 did not put the jetpack on");
    await foto(p, "puesta");
    await p.evaluate(() => globalThis.__numinia.jetpack.despegar(true)); await p.waitForTimeout(1500);
    out.volando = await p.evaluate(() => globalThis.__numinia.session.volando());
    if (!out.volando) fallos.push("could not fly with the pack on");
    await p.evaluate(() => globalThis.__numinia.jetpack.despegar(false)); await p.waitForFunction(() => !globalThis.__numinia.session.volando(), null, { timeout: 30000 }).catch(() => fallos.push("did not land"));
    await p.keyboard.press("Digit1"); await p.waitForTimeout(1500);
    out.tecla1_otra = await p.evaluate(() => globalThis.__numinia.jetpack.mia() !== null);
    if (out.tecla1_otra) fallos.push("key 1 again did not take it off");
    // typing in the chat box does not use the slots
    await p.keyboard.press("Enter"); await p.keyboard.type("1"); await p.waitForTimeout(500);
    out.escribiendo = await p.evaluate(() => globalThis.__numinia.jetpack.mia() !== null);
    if (out.escribiendo) fallos.push("a «1» typed in the chat put the jetpack on");
    await p.keyboard.press("Escape");
    // the second row switch
    await p.locator("#barra-huecos .bh-mas").click(); await p.waitForTimeout(800);
    out.segunda = await p.evaluate(() => ({ visible: !document.querySelector("#barra-huecos .bh-fila[data-fila='1']").hidden, guardada: globalThis.__numinia.inventario.barra().segunda }));
    if (!out.segunda.visible || !out.segunda.guardada) fallos.push("the second row did not open / was not saved: " + JSON.stringify(out.segunda));
    await foto(p, "dos-filas");
    // reload: the layout comes back from the server
    await p.reload(); await listo(p); await p.waitForTimeout(2500);
    out.tras_recargar = await p.evaluate(() => ({ b: globalThis.__numinia.inventario.barra().huecos.slice(0, 2), segunda: !document.querySelector("#barra-huecos .bh-fila[data-fila='1']").hidden }));
    if (out.tras_recargar.b[0] !== "o:" + it.id) fallos.push("after a reload slot 1 does not hold the jetpack: " + JSON.stringify(out.tras_recargar));
    if (!out.tras_recargar.segunda) fallos.push("after a reload the second row is not open");
    await foto(p, "tras-recargar");
  }
  if (errs.length) fallos.push("page errors: " + errs.join("; ").slice(0, 400));
  await ctx.close();
  // a phone: five slots
  const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const m = await ctxM.newPage(); const errsM = []; m.on("pageerror", (e) => errsM.push(String(e)));
  await m.goto(URL_); await listo(m); await m.waitForTimeout(2500);
  const fm = await huecos(m); out.telefono = { huecos: fm.length, ancho: fm[0]?.w };
  if (fm.length !== 5) fallos.push("a phone draws 5 slots per row, not " + fm.length);
  if (fm[0] && fm[0].w < 44) fallos.push("phone slots are touch targets of 44 px or more: " + fm[0].w);
  await foto(m, "telefono");
  if (errsM.length) fallos.push("phone page errors: " + errsM.join("; ").slice(0, 400));
  await ctxM.close();
} catch (e) { fallos.push("error: " + e.message); }
out.fallos = fallos; await browser.close().catch(() => {}); kill();
console.log(JSON.stringify(out, null, 1)); process.exit(fallos.length ? 1 : 0);

// e2e leg (PZ2, music player): a world with a speaker plays its OGG track in a real page; the HTML control and the audio element tell the truth.
// Starts its OWN server (a copy of the qa-range template with a generated tone track, one positional OGG speaker and one ambient MP3 speaker that
// starts paused) and page on E2E_SERVER_PORT / E2E_VITE_PORT. Checks, with two pages (A = the world's owner via /dueño, B = a guest who joins later):
//  - the page learns the speakers; the panel (#musica-panel) names the track and its buttons are real <button>s with labels, reachable with the keyboard;
//  - after a first gesture the <audio> element is not paused, its currentTime ADVANCES, it is plugged into the graph and the `musica` bus is up;
//  - the guest who arrives 6 s later is within 1 s of the owner's position (the server keeps the start);
//  - «Mute for me» silences only that page (gain 0, element paused) and the other keeps playing; unmuting brings it back;
//  - the guest has no «Pause for everyone» button; the owner has, and pausing stops both pages' elements, resuming goes on from the same place;
//  - the ambient MP3 speaker the owner starts is heard by the guest too (decodes in this browser);
//  - the Features switch «Music» off silences and removes the panel, on brings it back; no page error.
// One screenshot with the track playing if SHOTS=<folder>.
// Env: E2E_SERVER_PORT, E2E_VITE_PORT, SHOTS, PW_CORE, CHROME. Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, writeFileSync, readFileSync, renameSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { saltarElegirAvatar } from "../e2e-elegir.mjs";
import { cerrar, crearArrancar, crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9760), VP = Number(process.env.E2E_VITE_PORT ?? 9761);
const ADMIN = "codigo-de-administracion-largo";
if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-musica-"));
cpSync(join(REPO, "plantillas/qa-range"), join(tmp, "mundo"), { recursive: true });
// two generated test tracks (a tone, 40 s): never a music asset of the engine
const hacer = (ext, codec) => {
  const f = join(tmp, `tono.${ext}`);
  const r = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=330:duration=40", "-ac", "1", "-c:a", codec, f]);
  if (r.status !== 0) { console.error(`ffmpeg could not make the ${ext} test track: ${String(r.stderr).slice(0, 200)}`); process.exit(2); }
  const b = readFileSync(f), sha = createHash("sha256").update(b).digest("hex");
  renameSync(f, join(tmp, "mundo/datos/activos", `${sha}.${ext}`)); return `${sha}.${ext}`;
};
const OGG = hacer("ogg", "libvorbis"), MP3 = hacer("mp3", "libmp3lame");
writeFileSync(join(tmp, "mundo/entorno/altavoces.json"), JSON.stringify({ schema: "numinia-engine/altavoces@1", activa: true, altavoces: [
  { id: "patio", nombre: "Courtyard speaker", pista: OGG, titulo: "Test tone", credito: "generated", x: 4, y: 0, z: 4, radio: 40, volumen: 0.8, sonando: true },
  { id: "ambiente", nombre: "Everywhere", pista: MP3, titulo: "Ambient test tone", credito: "generated", ambiente: true, volumen: 0.5, sonando: false },
] }));
const procs = [];
const arrancar = crearArrancar(procs, REPO);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_MUNDO: join(tmp, "mundo"), MOTOR_HABITANTES: "no", MOTOR_ADMIN: ADMIN }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const a = await fetch(`http://127.0.0.1:${VP}/`), b = await fetch(`http://127.0.0.1:${SP}/status`); if (a.ok && b.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], fallos = [], t0 = Date.now(), out = { pasos: [], errors, fallos };
const nota = crearNota(out, t0);
const afirma = (ok, que, dato) => { if (!ok) fallos.push({ que, dato }); return ok; };
const r2 = (v) => Math.round(v * 100) / 100;
const ver = (p, id = "patio") => p.evaluate((i) => globalThis.__numinia.musica?.estado().find((e) => e.id === i) ?? null, id);
const unirse = async (ctx) => {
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
const FILA = "#musica-panel .altavoz";
/** Visible fixed/absolute leaf elements that overlap the music panel by more than 6 px in both directions (the same idea as the «hud-solapes» leg). */
const solapes = (p) => p.evaluate(() => {
  const panel = document.getElementById("musica-panel"); if (!panel || panel.hidden) return { sinPanel: true };
  const r = panel.getBoundingClientRect(), malos = [];
  for (const e of document.body.querySelectorAll("*")) {
    if (panel.contains(e) || e.contains(panel)) continue;
    const s = getComputedStyle(e); if (!(s.position === "fixed" || s.position === "absolute") || s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0 || e.tagName === "CANVAS") continue;
    const b = e.getBoundingClientRect(); if (b.width < 8 || b.height < 8) continue;
    const dx = Math.min(r.right, b.right) - Math.max(r.left, b.left), dy = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
    if (dx > 6 && dy > 6 && ![...e.querySelectorAll("*")].some((h) => { const c = getComputedStyle(h); return c.position === "fixed" || c.position === "absolute"; })) malos.push((e.id ? "#" + e.id : e.tagName.toLowerCase()) + ` ${Math.round(dx)}x${Math.round(dy)}`);
  }
  return { panel: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], malos, fuera: r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1 };
});
const botones = (p) => p.evaluate((f) => [...([...document.querySelectorAll(f)].find((r) => /Courtyard/.test(r.textContent))?.querySelectorAll("button") ?? [])].map((b) => ({ texto: b.textContent, etiqueta: b.getAttribute("aria-label"), tab: b.tabIndex, pulsado: b.getAttribute("aria-pressed") })), FILA);
const boton = (p, i = 0) => p.locator(FILA, { hasText: "Courtyard" }).locator("button").nth(i);
const gesto = async (p) => { await p.mouse.click(450, 320); await sleep(300); };

let ok = false;
try {
  const A = await unirse(await browser.newContext({ viewport: { width: 900, height: 640 } }));
  const a0 = await A.evaluate(() => [...globalThis.__numinia.session.features.stateOf("musica").entries()].map(([k, v]) => [k, v.titulo, v.sonando, v.ambiente]));
  nota("the page knows the speakers", { a0 });
  afirma(a0.length === 2, "the page was told both speakers", a0);
  await gesto(A);                                              // the first gesture lets the audio context start (a real person clicks too)
  let e1 = null;
  try { await A.waitForFunction(() => { const e = globalThis.__numinia.musica?.estado().find((x) => x.id === "patio"); return e && e.enGrafo && !e.pausado && e.segundo > 0.3; }, null, { timeout: 30000 }); } catch { /* reported below */ }
  e1 = await ver(A); await sleep(1500); const e2 = await ver(A);
  nota("playing", { e1, e2 });
  afirma(!!e1 && e1.enGrafo && e1.pausado === false, "the element plays and is plugged into the audio graph", e1);
  afirma(!!e1 && !!e2 && e2.segundo - e1.segundo > 1.0, "currentTime advances while it plays (≈1.5 s in 1.5 s)", [e1?.segundo, e2?.segundo]);
  afirma(!!e2 && e2.ganancia > 0.5 && e2.bus > 0, "the speaker's gain and the music bus are up", { g: e2?.ganancia, bus: e2?.bus });
  afirma(!!e2 && e2.duracion > 30 && e2.duracion < 50, "the browser decoded the ogg (≈40 s)", e2?.duracion);
  // the HTML control: names the track; real buttons with labels; the first is reachable by keyboard
  const bA = await botones(A);
  const panel = await A.evaluate(() => { const p = document.getElementById("musica-panel"); return p ? { oculto: p.hidden, texto: p.textContent } : null; });
  nota("panel", { panel, bA });
  afirma(!!panel && !panel.oculto && /Test tone/.test(panel.texto) && /Courtyard speaker/.test(panel.texto), "the panel shows the speaker's name and the track", panel);
  afirma(bA.length === 1 && bA[0].etiqueta && bA[0].tab >= 0 && /Mute|Silenciar/.test(bA[0].texto), "an ordinary person sees only «Mute for me», labelled and focusable", bA);
  await boton(A).focus(); const foco = await A.evaluate(() => document.activeElement?.closest("#musica-panel") !== null);
  afirma(foco, "the button takes keyboard focus", foco);
  if (SHOTS) await A.screenshot({ path: `${SHOTS}/musica-sonando.png` });

  // a guest arrives later: the server kept when the track began
  await sleep(4500);
  const B = await unirse(await browser.newContext({ viewport: { width: 900, height: 640 } }));
  await gesto(B);
  try { await B.waitForFunction(() => { const e = globalThis.__numinia.musica?.estado().find((x) => x.id === "patio"); return e && e.enGrafo && !e.pausado && e.segundo > 0.3; }, null, { timeout: 30000 }); } catch { /* reported below */ }
  await sleep(1500);
  const [ea, eb] = await Promise.all([ver(A), ver(B)]);
  nota("late joiner", { ea, eb });
  afirma(!!eb && !eb.pausado, "the guest's element plays", eb);
  afirma(!!ea && !!eb && Math.abs(ea.segundo - eb.segundo) < 1.0 && eb.segundo > 6, "the latecomer is at the same second as the owner (within 1 s, and not at 0)", [ea?.segundo, eb?.segundo]);
  const bB = await botones(B);
  afirma(bB.length === 1 && /Mute|Silenciar/.test(bB[0].texto), "the guest has no «Pause for everyone»", bB);

  // mute for me: only mine
  await boton(B).click();
  await sleep(800);
  const [mb, ma] = [await ver(B), await ver(A)];
  nota("B mutes", { mb, ma });
  afirma(!!mb && mb.pausado && mb.silenciado, "«Mute for me» pauses the element on that page", mb);
  afirma(!!ma && !ma.pausado, "the other page keeps playing", ma);
  const bB2 = await botones(B);
  afirma(bB2[0]?.pulsado === "true", "the mute button says it is pressed (aria-pressed)", bB2);
  await boton(B).click();
  try { await B.waitForFunction(() => { const e = globalThis.__numinia.musica.estado().find((x) => x.id === "patio"); return e && !e.pausado; }, null, { timeout: 10000 }); } catch { /* reported below */ }
  afirma(!(await ver(B)).pausado, "unmuting brings it back", await ver(B));

  // the owner: /dueño → «Pause for everyone»
  await A.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  try { await A.waitForFunction(() => [...document.querySelectorAll("#musica-panel .altavoz")].find((r) => /Courtyard/.test(r.textContent))?.querySelectorAll("button").length === 2, null, { timeout: 10000 }); } catch { /* reported below */ }
  const bA2 = await botones(A);
  const sA = await solapes(A);
  nota("panel vs the rest of the screen (owner, desktop)", { sA });
  afirma(!sA.sinPanel && sA.malos.length === 0 && !sA.fuera, "the panel overlaps no other control on the owner's desktop screen (the builder bar is there too)", sA);
  afirma(bA2.length === 2 && /Pause for everyone|Pausar para todos/.test(bA2[0].texto), "the owner sees «Pause for everyone»", bA2);
  const antes = await ver(A);
  await boton(A).click();
  try { await B.waitForFunction(() => { const e = globalThis.__numinia.musica.estado().find((x) => x.id === "patio"); return e && !e.sonando && e.pausado; }, null, { timeout: 10000 }); } catch { /* reported below */ }
  const [pa, pb] = [await ver(A), await ver(B)];
  nota("paused for everyone", { antes, pa, pb });
  afirma(!!pa && !!pb && pa.pausado && pb.pausado && !pa.sonando, "pausing for everyone stops both elements", [pa, pb]);
  await sleep(2500);
  const [pa2] = [await ver(A)];
  afirma(Math.abs(pa2.segundo - pa.segundo) < 0.3, "it stays where it was paused", [pa.segundo, pa2.segundo]);
  await boton(A).click();
  try { await A.waitForFunction(() => { const e = globalThis.__numinia.musica.estado().find((x) => x.id === "patio"); return e && !e.pausado; }, null, { timeout: 10000 }); } catch { /* reported below */ }
  await sleep(1200);
  const ra = await ver(A);
  afirma(!!ra && !ra.pausado && Math.abs(ra.segundo - (pa.segundo + 1.2)) < 1.5 && ra.segundo > pa.segundo, "resuming goes on from where it was", [pa.segundo, ra?.segundo]);

  // the ambient MP3 speaker: starting it reaches every page (the owner asks through the page's own controller; the server decides)
  await A.evaluate(() => globalThis.__numinia.musicaPagina?.poner("ambiente"));
  try { await B.waitForFunction(() => { const e = globalThis.__numinia.musica?.estado().find((x) => x.id === "ambiente"); return e && e.enGrafo && !e.pausado && e.segundo > 0.3; }, null, { timeout: 20000 }); } catch { /* reported below */ }
  const ma2 = await ver(B, "ambiente");
  nota("ambient mp3", { ma2 });
  afirma(!!ma2 && !ma2.pausado && ma2.segundo > 0.3 && ma2.duracion > 30, "an ambient MP3 speaker plays on the guest's page", ma2);

  // a phone (touch, portrait): the panel fits and overlaps no control
  const M = await unirse(await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }));
  await sleep(1500);
  const sM = await solapes(M);
  nota("panel on a phone", { sM, aparato: await M.evaluate(() => document.documentElement.dataset.aparato) });
  afirma(!sM.sinPanel && sM.malos.length === 0 && !sM.fuera, "on a phone the panel is on screen and overlaps no control", sM);
  if (SHOTS) await M.screenshot({ path: `${SHOTS}/musica-movil.png` });
  await M.context().close();

  // the Features switch
  const sw = await A.evaluate(async () => { const m = globalThis.__numinia.musicaPagina; const r = m.interruptor.poner(false); await new Promise((x) => setTimeout(x, 1500)); return { r, activa: m.interruptor.activa(), n: m.altavoces().length, panel: document.getElementById("musica-panel")?.hidden }; });
  nota("switch off", { sw });
  afirma(sw.activa === false && sw.n === 0 && sw.panel === true, "the «Music» switch off removes the speakers and hides the panel", sw);
  afirma((await ver(B)) === null, "…and the guest's page has no speaker left", await ver(B));
  const sw2 = await A.evaluate(async () => { const m = globalThis.__numinia.musicaPagina; m.interruptor.poner(true); await new Promise((x) => setTimeout(x, 1500)); return { activa: m.interruptor.activa(), n: m.altavoces().length }; });
  afirma(sw2.activa === true && sw2.n === 2, "switching it on brings both speakers back", sw2);

  out.errors = errors;
  ok = fallos.length === 0 && errors.length === 0;
} catch (e) { fallos.push({ que: "the leg threw", dato: String(e?.stack ?? e).slice(0, 600) }); }
await browser.close().catch(() => {});
cerrar(procs);
console.log(JSON.stringify(out, null, 1));
if (!ok) for (const x of procs) console.log(`--- ${x.nombre} log (tail) ---\n${x.log().split("\n").slice(-12).join("\n")}`);
process.exit(ok ? 0 : 1);

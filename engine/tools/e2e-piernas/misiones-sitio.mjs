// e2e leg «misiones-sitio» (A6): where the quest pieces sit on screen. In the example adventure it walks to Alma, opens her offer card,
// e2e-tiempo: 240 (four screen sizes one after another, ~27 s each = 105-115 s measured on this machine: 120 s left no margin, 1 run in 5 was cut)
// accepts, follows the quest to its end, and measures at each state:
//  H3 the «now» line shows its distance («a N m al …») inside its box (distance first, not eaten by «…»);
//  H4 the 4 s note and the 4 s banner sit in the notices zone (top, with the notices' stack), never in the middle of the scene;
//  H6 on a phone in portrait the offer card is at most 55 % of the height; in landscape (a right-hand column) it covers neither the minimap nor the menu.
// Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Env: SIZES="1600x900,1280x720,390x844m,844x390m" («m» = phone), SHOTS=<folder>,
// PREFIX=<name for pictures>. Prints JSON; exit 0 only when every check passes.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { yo } from "./_arnes.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const SHOTS = process.env.SHOTS ?? "", PREFIX = process.env.PREFIX ?? "a6";
const SIZES = (process.env.SIZES ?? "1600x900,1280x720,390x844m,844x390m").split(",").map((s) => { const m = /^(\d+)x(\d+)(m?)$/.exec(s.trim()); return { n: s.trim(), w: +m[1], h: +m[2], movil: m[3] === "m" }; });
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [], tamanos: {} };
const mal = (n, m) => { r.ok = false; r.fallos.push(`${n}: ${m}`); };

async function caminar(p, x, z, cerca = 1.2, maxMs = 40000) {
  const t = Date.now();
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z;
    if (Math.hypot(dx, dz) <= cerca) break;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const corre = Math.max(Math.abs(dx), Math.abs(dz)) > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(100, Math.min(1500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
}
const esperar = (p, fn, arg, ms = 8000) => p.waitForFunction(fn, arg, { timeout: ms });
const objetivos = (p) => p.evaluate(() => globalThis.__numinia.misiones.objetivos());
// The «E» prompt shows only while the body is within reach, and the server decides that from where the body really is. The walk stops 1.2 m
// short of its spot, which can land just outside the reach (seen: 2.0 m from the crate, no prompt, the key does nothing): so wait for the prompt
// itself, on a phone too (it shows there without the key cap, so «Coger la caja» with a capital: the match ignores case), and when it is not up, step closer and wait again, instead of a fixed pause and a blind key.
const prompt = async (p, texto, x, z) => {
  const fin = Date.now() + 15000;
  for (;;) {
    try { await esperar(p, (t) => new RegExp(t, "i").test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, texto, 3000); return; }
    catch (e) { if (Date.now() > fin) throw e; await caminar(p, x, z, 0.5, 4000); }
  }
};

/** Boxes (rounded) of the pieces that matter, plus the viewport. */
const cajas = (p) => p.evaluate(() => {
  const q = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); if (e.hidden || c.display === "none" || c.visibility === "hidden") return null; const b = e.getBoundingClientRect(); if (!b.width || !b.height) return null; return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { vista: { w: innerWidth, h: innerHeight }, dialogo: q("#dialogo"), nota: q("#mision-nota"), banner: q("#mision-completada:not(:empty)"), seguida: q("#mision-seguida"), pila: q("#avisos-pila:not(:empty)"), minimapa: q("#minimapa"), menu: q("#barra-arriba > #menu-abrir"), personaje: q("#hud-personaje") };
});
const toca = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Does the distance part of the «now» line show inside its box? (a Range over «a 17 m al este» against the box edge) */
const distanciaVisible = (p) => p.evaluate(() => {
  const e = document.getElementById("mision-seguida"); if (!e || e.hidden) return { hay: false };
  const t = e.firstChild, txt = e.textContent ?? "", m = /(?:^|[ ·,])(a \d+ m al? \w+|a \d+ m al \w+)/.exec(txt);
  if (!t || !m) return { hay: true, texto: txt, rumbo: false };
  const ini = m.index + m[0].length - m[1].length, rg = document.createRange(); rg.setStart(t, ini); rg.setEnd(t, ini + m[1].length);
  const f = rg.getBoundingClientRect(), b = e.getBoundingClientRect(), c = getComputedStyle(e);
  const fin = b.right - parseFloat(c.paddingRight);
  return { hay: true, texto: txt, rumbo: true, dentro: f.right <= fin + 1 && f.left >= b.left && f.bottom <= b.bottom + 1 && f.width > 0 };
});

for (const s of SIZES) {
  const n = s.n, out = { }; r.tamanos[n] = out;
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, ...(s.movil ? { hasTouch: true, isMobile: true } : {}) });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => mal(n, `page error: ${String(e).split("\n")[0]}`));
  const foto = async (c) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${PREFIX}-${c}-${n}.png` }); };
  try {
    await p.goto(BASE);
    await esperar(p, () => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, 40000);
    await esperar(p, () => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"), null, 10000);
    await p.waitForTimeout(800);
    const alma = await p.evaluate(() => globalThis.__numinia.session.features.cards().find((c) => c.feature === "pnj" && c.key === "alma").at);
    await caminar(p, alma.x, alma.z + 1.5);
    await prompt(p, "hablar con Alma", alma.x, alma.z + 1.5);
    await p.keyboard.press("KeyE");
    await esperar(p, () => !document.getElementById("dialogo").hidden, null, 5000);
    await p.waitForTimeout(500);
    await foto("1-saludo");
    // 2. the offer card (the same box with data-ficha="mision")
    await p.keyboard.press("Digit1");
    await esperar(p, () => /pilar dorado/.test(globalThis.__numinia.misiones.dialogo()?.texto ?? "") && document.getElementById("dialogo").dataset.ficha === "mision", null, 5000);
    await p.waitForTimeout(700);
    const c2 = await cajas(p); out.ficha = c2;
    await foto("2-ficha");
    if (s.movil) {
      if (!c2.dialogo) mal(n, "no offer card");
      else {
        if (c2.vista.h > c2.vista.w && c2.dialogo.h > 0.55 * c2.vista.h + 1) mal(n, `H6 the offer card is ${c2.dialogo.h} px of ${c2.vista.h} (> 55 %)`);
        if (c2.vista.w > c2.vista.h) { for (const k of ["minimapa", "menu"]) if (toca(c2.dialogo, c2[k])) mal(n, `H6 in landscape the offer card covers the ${k}`); }
      }
    } else if (c2.dialogo && toca(c2.dialogo, c2.minimapa)) mal(n, "the offer card covers the minimap");
    // 3. accept: the note «Aventura nueva…» (4 s)
    await p.keyboard.press("Digit1");
    await esperar(p, () => globalThis.__numinia.misiones.libro().some((m) => m.id === "primeros-pasos" && m.lista.length === 3), null, 5000);
    await esperar(p, () => !document.getElementById("mision-nota").hidden, null, 3000).catch(() => {});
    await p.waitForTimeout(350);
    const c3 = await cajas(p); out.nota = c3;
    await foto("3-nota");
    const pilaTop = c3.pila ? c3.pila.y : 0;
    const zonaMax = Math.min(0.2 * c3.vista.h + 40, 140) + (s.movil ? 80 : 0);
    if (!c3.nota) mal(n, "the note «Aventura nueva» did not show");
    else {
      if (c3.nota.y > zonaMax || c3.nota.y + c3.nota.h > 0.5 * c3.vista.h) mal(n, `H4 the note is in the middle of the scene: ${JSON.stringify(c3.nota)}`);
      if (c3.pila && toca(c3.nota, c3.pila)) mal(n, "H4 the note covers the notices' stack");
      if (toca(c3.nota, c3.seguida)) mal(n, "H4 the note covers the «now» line");
    }
    await p.keyboard.press("Digit1"); // «hasta luego»: the book opens by itself
    await esperar(p, () => document.getElementById("dialogo").hidden, null, 5000);
    await esperar(p, () => !document.getElementById("libro").hidden, null, 3000).catch(() => {});
    await p.keyboard.press("KeyJ").catch(() => {});
    await p.waitForTimeout(600);
    await esperar(p, () => /Primeros pasos/.test(document.getElementById("mision-seguida")?.textContent ?? ""), null, 5000).catch(() => {});
    await p.waitForTimeout(4600); // the note is gone
    await foto("4-ahora");
    // 4. H3: the distance on the «now» line
    const d = await distanciaVisible(p); out.ahora = d;
    if (!d.hay) mal(n, "no «now» line"); else if (!d.rumbo) mal(n, `H3 the «now» line has no distance: ${d.texto}`); else if (!d.dentro) mal(n, `H3 the distance is cut off the «now» line: ${d.texto}`);
    // 5. play the quest to its end: pillar, Bruno, the box → the banner
    const ob1 = (await objetivos(p))[0];
    await caminar(p, ob1.x - 2, ob1.z);
    await esperar(p, () => globalThis.__numinia.misiones.libro()[0]?.paso === 1, null, 8000);
    await esperar(p, () => !document.getElementById("mision-nota").hidden, null, 3000).catch(() => {});
    await p.waitForTimeout(300);
    out.paso = await cajas(p); await foto("5-paso");
    if (out.paso.nota && (out.paso.nota.y > zonaMax || out.paso.nota.y + out.paso.nota.h > 0.5 * out.paso.vista.h)) mal(n, `H4 the step note is in the middle of the scene: ${JSON.stringify(out.paso.nota)}`);
    const ob2 = (await objetivos(p))[0];
    await caminar(p, ob2.x, ob2.z + 1.5);
    await prompt(p, "hablar con Bruno", ob2.x, ob2.z + 1.5);
    await p.keyboard.press("KeyE");
    await esperar(p, () => /Te manda Alma/.test(globalThis.__numinia.misiones.dialogo()?.texto ?? ""), null, 5000);
    await p.keyboard.press("Digit1");
    await esperar(p, () => globalThis.__numinia.misiones.libro()[0]?.paso === 2, null, 5000);
    await p.keyboard.press("Digit1");
    await esperar(p, () => document.getElementById("dialogo").hidden, null, 5000);
    const ob3 = (await objetivos(p))[0];
    await caminar(p, ob3.x, ob3.z + 1);
    await prompt(p, "coger la caja", ob3.x, ob3.z + 1);
    await p.keyboard.press("KeyE");
    await esperar(p, () => document.getElementById("mision-completada")?.classList.contains("visible"), null, 6000);
    await p.waitForTimeout(450);
    const c6 = await cajas(p); out.banner = c6;
    await foto("6-banner");
    if (!c6.banner) mal(n, "the banner did not show");
    else {
      if (c6.banner.y > zonaMax + 20 || c6.banner.y + c6.banner.h > 0.55 * c6.vista.h) mal(n, `H4 the banner is in the middle of the scene: ${JSON.stringify(c6.banner)}`);
      if (c6.pila && toca(c6.banner, c6.pila)) mal(n, "H4 the banner covers the notices' stack");
      if (toca(c6.banner, c6.seguida)) mal(n, "H4 the banner covers the «now» line");
      if (c6.banner.x < 0 || c6.banner.x + c6.banner.w > c6.vista.w) mal(n, "H4 the banner leaves the screen");
    }
  } catch (e) { mal(n, `${String(e).split("\n")[0]} @${String(e.stack).split("\n").find((l) => l.includes("misiones-sitio")) ?? ""}`); }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

// The character card opens the wardrobe sheet. On a phone the groups come before their cards.
// Exercise keyboard selection and the real file picker on both layouts. BASE comes from the legs runner.
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync } from "node:fs";
import { MARCOS } from "../../apps/plaza/marco-casa.ts";
import { CONTRATO_INTERRUPTOR } from "../../apps/plaza/interruptor-ui.ts";
import { crearFoto } from "./_arnes.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const foto = crearFoto(process.env.SHOTS ?? "");
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const result = { tamanos: {}, ok: true };
try {
  for (const [n, w, h, movil] of [["1280x720", 1280, 720, false], ["390x844", 390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(movil ? { hasTouch: true, isMobile: true } : {}) });
    const p = await ctx.newPage();
    const fallos = [];
    p.on("pageerror", (e) => fallos.push(String(e).split("\n")[0]));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && document.getElementById("carga")?.hidden !== false, null, { timeout: 40000 });
    const marco = async (id, tipo) => {
      const panel = p.locator(`#${id}[open][data-marco="${tipo}"]`);
      await panel.waitFor();
      const r = await panel.boundingBox();
      if (!r || r.x < 0 || r.y < 0 || r.x + r.width > w || r.y + r.height > h || r.width !== (movil ? w : MARCOS[tipo].ancho) || (movil && r.height !== h)) fallos.push(`${id}: wrong frame ${JSON.stringify(r)}`);
      return panel;
    };
    await p.locator("#hud-personaje-abrir").click();
    const ficha = await marco("ficha", "ficha");
    await ficha.getByRole("button", { name: /^(Cambiar avatar|Change avatar)$/ }).click();
    const panel = await marco("avatar-panel", "hoja");
    if (await ficha.count()) fallos.push("the sheet stayed open under the chooser");
    const grupo = panel.locator('[data-grupo="casa"][aria-current="true"]');
    const tarjetas = panel.locator("button[data-clave]");
    const volver = panel.getByRole("button", { name: /^(Grupos de avatares|Avatar groups)$/ });
    if (!(await tarjetas.first().isVisible())) {
      if (!(await grupo.evaluate(b => b === document.activeElement))) fallos.push("focus did not land on the active group");
      await grupo.press("Enter");
      await p.keyboard.press("Tab"); // the selected avatar's Enter button
      await p.keyboard.press("Tab"); // the first card
    }
    await tarjetas.first().waitFor();
    const caja = await panel.boundingBox();
    const cards = await tarjetas.evaluateAll(bs => bs.map(b => ({ ...b.getBoundingClientRect().toJSON(), n: b.dataset.clave })));
    if (cards.length < 3) fallos.push(`only ${cards.length} cards`);
    const min = CONTRATO_INTERRUPTOR.objetivoTactilPx;
    for (const t of cards) {
      if (t.height < min || t.width < min) fallos.push(`card «${t.n}» is ${t.width}×${t.height} (< ${min})`);
      if (t.x < caja.x || t.right > caja.x + caja.width) fallos.push(`card «${t.n}» leaves the panel sideways`);
    }
    await foto(p, `${n}-cards`);
    const foco = () => p.evaluate(() => document.activeElement?.dataset.clave);
    const f0 = await foco();
    const i = cards.findIndex(t => t.n === f0);
    if (i < 0) fallos.push("focus did not land on a card");
    const paso = i === cards.length - 1 ? -1 : 1;
    await p.keyboard.press(paso === 1 ? "ArrowRight" : "ArrowLeft");
    const f1 = await foco();
    if (!f1 || f1 !== cards[i + paso]?.n) fallos.push(`arrow did not move the focus to the next card (${f0} → ${f1})`);
    await p.keyboard.press("Enter");
    const marcada = await panel.locator('button[data-clave][aria-pressed="true"]').evaluateAll(bs => bs.map(b => b.dataset.clave));
    if (marcada.length !== 1 || marcada[0] !== f1) fallos.push(`after Enter the worn card is «${marcada}», not «${f1}»`);
    if (await volver.isVisible()) await volver.click();
    await panel.locator('[data-grupo="subido"]').click();
    const subir = panel.getByRole("button", { name: /^(Subir tu|Upload your) \.vrm$/ });
    const dentro = async (el) => {
      const r = await el.boundingBox();
      return r && r.x >= caja.x && r.x + r.width <= caja.x + caja.width && r.y >= caja.y && r.y + r.height <= caja.y + caja.height;
    };
    if (!(await dentro(subir))) fallos.push("the upload button is out of the panel or screen");
    // Upload is a standard button now, not a card. Check the theme's control size and the touch floor.
    const control = await subir.evaluate(b => Number.parseFloat(getComputedStyle(b).getPropertyValue("--n-control")));
    const medida = await subir.boundingBox();
    if (!(control > 0 && medida && medida.width >= control && medida.height >= control && (!movil || Math.min(medida.width, medida.height) >= min))) fallos.push(`upload size: ${JSON.stringify(medida)}; control ${control}`);
    const [picker] = await Promise.all([p.waitForEvent("filechooser"), subir.click()]);
    await picker.setFiles({ name: "no-es-un-vrm.vrm", mimeType: "application/octet-stream", buffer: Buffer.from("hello, this is not a vrm") });
    const estado = panel.locator('#avatar-estado[role=status][data-tipo="error"]');
    await estado.waitFor();
    const error = await estado.innerText();
    if (!["Cannot open this avatar. Choose another .vrm file.", "No se puede abrir este avatar. Elige otro archivo .vrm."].includes(error)) fallos.push(`wrong error for a non-VRM (${error})`);
    if (!(await dentro(estado))) fallos.push("the status line is out of the panel or screen");
    await foto(p, `${n}-invalid`);
    await p.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    if (await p.locator("#avatar-panel[open]").count()) fallos.push("Esc did not close the chooser");
    result.tamanos[n] = { tarjetas: cards.length, caja, fallos };
    if (fallos.length) result.ok = false;
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);

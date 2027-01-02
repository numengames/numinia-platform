// e2e leg «capas» (A08-M4): with several layers open, N Escapes, N «back» (?atras) or N presses of the pad's B close
// them one by one, last opened first; the focus goes back; with nothing open one spare «back» at most and then it leaves.
// Gets BASE (?webgl2&server=…) from tools/auto.sh e2e.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const PAD = () => {
  const pad = { id: "test pad", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  let puesto = false;
  navigator.getGamepads = () => [puesto ? pad : null];
  globalThis.__pad = { conectar() { puesto = true; dispatchEvent(new Event("gamepadconnected")); }, boton(i, si) { pad.buttons[i] = { pressed: si, value: si ? 1 : 0 }; } };
};
const abrir = async (opciones, url = BASE) => {
  const ctx = await browser.newContext(opciones), p = await ctx.newPage();
  p.on("pageerror", (e) => mal(`page error: ${String(e).split("\n")[0]}`));
  await p.addInitScript(PAD);
  await p.goto("about:blank");
  await p.goto(url);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.control.puede(), null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  return { ctx, p };
};
// what is on screen, of the layers this leg opens
const estado = (p) => p.evaluate(() => [...globalThis.__numinia.ventanas.abiertas(), ...(document.getElementById("chat-form").hidden ? [] : ["chat"])].join(" "));
const espera = (p) => p.waitForTimeout(500);
const abierta = (p, id) => p.waitForFunction((i) => globalThis.__numinia.ventanas.abiertas().includes(i), id, { timeout: 30000 });
async function tres(p) { // chat first (an open window keeps Enter), then the Bag (by keyboard) and the sheet
  await p.evaluate(() => document.activeElement?.blur?.());
  await p.keyboard.press("Enter"); await p.waitForFunction(() => !document.getElementById("chat-form").hidden, null, { timeout: 5000 });
  await p.focus("#inventario-abrir"); await p.keyboard.press("Enter"); await abierta(p, "inventario");
  await p.evaluate(() => document.activeElement?.blur?.());
  await p.keyboard.press("KeyC"); await abierta(p, "ficha");
  await espera(p);
}
const QUEDA = ["inventario chat", "chat", ""];
async function deUnoEnUno(p, nombre, una) {
  const visto = [await estado(p)];
  for (let i = 0; i < 3; i++) { await una(); await espera(p); visto.push(await estado(p)); }
  r[nombre] = visto;
  if (visto.slice(1).join("|") !== QUEDA.join("|")) mal(`${nombre}: expected ${JSON.stringify(QUEDA)} after each press, saw ${JSON.stringify(visto)}`);
}
try {
  {
    const { ctx, p } = await abrir({ viewport: { width: 1440, height: 900 } });
    await tres(p);
    await deUnoEnUno(p, "escape", () => p.keyboard.press("Escape"));
    r.foco = await p.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    if (r.foco !== "inventario-abrir") mal(`focus did not go back to the Bag's button: ${r.foco}`);
    await p.evaluate(() => __pad.conectar()); await p.waitForTimeout(1500);
    await tres(p);
    await deUnoEnUno(p, "mandoB", async () => { await p.evaluate(() => __pad.boton(1, true)); await p.waitForTimeout(90); await p.evaluate(() => __pad.boton(1, false)); });
    await ctx.close();
  }
  for (const [nombre, opciones, url] of [
    ["atras", { viewport: { width: 1440, height: 900 } }, `${BASE}&atras`],
  ]) {
    const { ctx, p } = await abrir(opciones, url);
    await tres(p);
    await deUnoEnUno(p, nombre, () => p.evaluate(() => history.back()));
    // nothing open: the next back leaves the world
    await p.evaluate(() => history.back()); await p.waitForTimeout(1500);
    r.salida = p.url();
    if (r.salida !== "about:blank") mal(`with nothing open «back» did not leave: ${r.salida}`);
    await ctx.close();
  }
  { // a phone: one sheet and the chat; two backs close them, one more leaves (two at most)
    const { ctx, p } = await abrir({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await p.evaluate(() => document.getElementById("inventario-abrir").click()); await abierta(p, "inventario"); await espera(p);
    await p.touchscreen.tap(5, 5); await espera(p);
    r.movil = [await estado(p)];
    await p.evaluate(() => history.back()); await p.waitForTimeout(800); r.movil.push(await estado(p));
    if (r.movil[1] !== "") mal(`phone: one «back» did not close the sheet: ${JSON.stringify(r.movil)}`);
    for (let i = 0; i < 2 && p.url() !== "about:blank"; i++) { await p.evaluate(() => history.back()); await p.waitForTimeout(1200); }
    r.salidaMovil = p.url();
    if (r.salidaMovil !== "about:blank") mal(`phone: trapped: ${r.salidaMovil}`);
    await ctx.close();
  }
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);

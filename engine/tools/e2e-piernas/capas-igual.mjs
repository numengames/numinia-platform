// e2e leg «capas-igual» (A08-M4, criterion 4): what must behave as before capas.ts. Escape with everything closed; typing
// in a field (chat, and a box outside every window); build mode's own Escape steps. The expected values are the ones the
// base gave with this same leg. The lifted object is in the leg «bolsa-mover». The page never captures the mouse.
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: resolveChrome(), args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = {}, errors = [];
try {
  const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on("pageerror", (e) => errors.push(String(e).split("\n")[0]));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.control.puede(), null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  const ver = () => p.evaluate(() => {
    const id = (x) => document.getElementById(x), dock = id("dock-construir");
    return [`windows=${globalThis.__numinia.ventanas.abiertas().join()}`, `chat=${id("chat-form").hidden ? 0 : 1}`,
      `build=${id("panel-construir") && !id("panel-construir").hidden ? 1 : 0}`,
      `drawer=${[...(dock?.querySelectorAll("[aria-expanded=true]") ?? [])].map((b) => b.id).join()}`,
      `dialogs=${document.querySelectorAll("dialog[open]").length}`].join(" ");
  });
  const tecla = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(500); };
  const blur = () => p.evaluate(() => document.activeElement?.blur?.());
  await tecla("Escape"); r.closed = await ver();
  // typing in the chat: letters open nothing, Escape closes the chat only
  await tecla("Enter"); await p.keyboard.type("bcm"); r.typing = `${await ver()} value=${await p.evaluate(() => document.activeElement?.value)}`;
  await tecla("Escape"); r.typingEsc = await ver();
  // a box outside every window keeps its Escape: the Bag stays
  await p.focus("#inventario-abrir"); await tecla("Enter"); await p.waitForTimeout(2000);
  await p.evaluate(() => { const i = document.createElement("input"); i.id = "box"; document.body.append(i); i.focus(); });
  await tecla("Escape"); r.outsideBox = await ver();
  await p.evaluate(() => document.getElementById("box").remove());
  await tecla("Escape"); r.thenEsc = await ver();
  // build mode: a drawer, then the mode
  await blur(); await tecla("KeyB"); await p.waitForTimeout(3000); r.build = await ver();
  await p.locator("#dock-anadir").click(); await p.waitForTimeout(3000); r.drawer = await ver();
  await blur(); await tecla("Escape"); r.buildEsc1 = await ver();
  await tecla("Escape"); r.buildEsc2 = await ver();
  await tecla("Escape"); r.after = await ver();
} catch (e) { r.error = String(e).split("\n")[0]; }
await browser.close();
r.errors = errors;
console.log(JSON.stringify(r, null, 1));
process.exit(r.error || errors.length ? 1 : 0);

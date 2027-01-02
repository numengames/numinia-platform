// e2e leg ux2-gente («Gente» with friends, and the card of someone you click in the world). Three people (one context
// each: tabs of one context are the same guest): A watches; B (wearing Astrodisco) and C (Polybot) come in.
// A goes next to B, clicks B's body → B's small card (busto, name, «Saludar», «Mensaje», «Ver ficha», «⋮»); the «⋮»
// opens Silenciar · Bloquear · Denunciar · Añadir amigo; «Añadir amigo» keeps B in THIS browser (localStorage
// numinia.amigos, keyed by the tag the server sends, never the identity); Escape closes the card. A adds C from
// «Aquí ahora», C leaves → C is under «Desconectados» with «visto hace…». «Ver ficha» opens Gente on B with their row open: bust,
// where they are, «Ir a su lado». Silenciar = voz.ts drops B's voice; Mensaje = the chat with «@Lucía »;
// Bloquear = /bloquear; Denunciar = the form → /denunciar (the server keeps it). A reload keeps the friends.
// Phone (390×844): the panel fits and the picked row opens its actions in place (one column, 384×560 on a big screen). FOTOS=<dir> saves screenshots there.
// Usage: BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/gente.mjs
import { createRequire } from "node:module";
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearFoto } from "./_arnes.mjs";
import { teclas } from "../../apps/plaza/teclas.ts";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const FOTOS = process.env.FOTOS ?? "";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
const MODELOS = JSON.parse(readFileSync(new URL("../../activos/avatares/catalogo.json", import.meta.url), "utf8")).modelos.map((m) => m.id);
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const checks = {};
const T0 = Date.now();
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; console.error(`[t+${Math.round((Date.now() - T0) / 100) / 10}s] ${k} ${v ? "ok" : "FAIL"}`); }; // progress on stderr: where the 120 s go
const contexto = async (o = { viewport: { width: 900, height: 680 } }) => { // 900×680: the 384×560 panel is cut to the height minus ~96 px by its frame; a bigger page only makes the software rasteriser work more
  const c = await browser.newContext({ locale: "es-ES", ...o });
  await c.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch { /* */ } }, VERSION);
  return c;
};
const open = async (ctx, url = BASE) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(url);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who && globalThis.__numinia.viajar.estado.recibido, null, { timeout: 60000 });
  return p;
};
const ent = (p) => p.evaluate(() => globalThis.__numinia.session.entity);
const foto = crearFoto(FOTOS, "gente-");
const ser = (p, avatar) => p.evaluate((i) => globalThis.__numinia.session.features.send("avatar", "elegir", { tipo: "casa", modelo: i, sha: "", ext: "" }), Math.max(0, MODELOS.indexOf(avatar)));
/** The name the server gives someone (the one «Gente» and the orders use). */
const nombreDe = async (p, quien) => { await p.evaluate(() => globalThis.__numinia.viajar.pedirGente()); await p.waitForFunction((q) => globalThis.__numinia.viajar.estado.gente.some((g) => g.quien === q), quien, { timeout: 8000 }); return p.evaluate((q) => globalThis.__numinia.viajar.estado.gente.find((g) => g.quien === q).nombre, quien); };
const ultimoAviso = (p) => p.evaluate(() => globalThis.__numinia.chat.lineas.filter((l) => l.tipo === "aviso").map((l) => l.texto).slice(-1)[0] ?? "");
/** Click B's body as A sees it (the view's own projection of their head, a little lower: the chest). */
async function pulsar(a, quien) {
  // A click on B's body can be lost while B's avatar or the card's chunk is still arriving (the page is starved: measured, ronda 4, 5 of 10 runs under 4 busy CPUs
  // opened no card, with the click at the right place). A person would click again; so does this: up to 4 clicks, each one waiting for the card it should open.
  let s = null;
  for (let intento = 0; intento < 4; intento++) {
    for (let i = 0; i < 30; i++) {
      s = await a.evaluate((q) => globalThis.__numinia.view.personaEnPantalla(q), quien);
      if (s && s.x > 40 && s.x < 860 && s.y > 40 && s.y < 640) {
        const pie = await a.evaluate((q) => { const n = globalThis.__numinia; for (let dy = 10; dy <= 80; dy += 10) { const s = n.view.personaEnPantalla(q); if (n.view.pickPerson(s.x, s.y + dy) === q) return dy; } return 30; }, quien);
        await a.mouse.click(s.x, s.y + pie);
        break;
      }
      await a.waitForTimeout(200);
    }
    const abierta = await a.waitForFunction((q) => globalThis.__numinia.gente.tarjetaAbierta() === q, quien, { timeout: 6000 }).then(() => true, () => false);
    if (abierta) return s;
  }
  return s;
}

try {
  // A is the one page that needs a big screen (the card and the 384×560 panel, the click on B's body). B and C only have to be in the
  // world: a small viewport keeps the software rasteriser's work (every open page draws) low, or the phone's waits starve (LEG5).
  const PEQUENA = { viewport: { width: 320, height: 200 } };
  const ctxA = await contexto(), ctxB = await contexto(PEQUENA), ctxC = await contexto(PEQUENA);
  const a = await open(ctxA), b = await open(ctxB), c = await open(ctxC);
  const A = await ent(a), B = await ent(b), C = await ent(c);
  await ser(b, "astrodisco"); await ser(c, "polybot");
  const nB = await nombreDe(a, B), nC = await nombreDe(a, C);
  const ord = [nB, nC].sort((x, y) => x.localeCompare(y, "es")).join("|");
  // A and B go to an open bit of the plaza (the map's «Ir»), 6 m apart, and A looks at B
  // C must be within name tag range for a departure event, but clear of A's sightline to B.
  await c.evaluate(() => globalThis.__numinia.viajar.irAPunto(14, 8));
  await b.evaluate(() => globalThis.__numinia.viajar.irAPunto(4, 2));
  await a.evaluate(() => globalThis.__numinia.viajar.irAPunto(4, 8));
  // wait for what the next line reads (B in view, both arrived) instead of fixed pauses
  await a.waitForFunction((q) => { const n = globalThis.__numinia, r = n.session.remotePositions().find((x) => x.id === q), y = n.session.selfPosition(1); return !!r && Math.hypot(r.x - y.x, r.z - y.z) <= 8; }, B, { timeout: 30000 }).catch(() => {});
  await a.evaluate((q) => { const n = globalThis.__numinia, r = n.session.remotePositions().find((x) => x.id === q), y = n.session.selfPosition(1); if (r) n.view.cam.mirarHacia(Math.atan2(-(r.x - y.x), -(r.z - y.z)), 0.15); }, B);

  // ---- the card ----
  const s = await pulsar(a, B);
  await a.waitForFunction((q) => globalThis.__numinia.gente.tarjetaAbierta() === q, B, { timeout: 4000 }).catch(() => {});
  await a.waitForTimeout(400);
  const tarjeta = await a.locator("#gente-tarjeta").evaluate(t => {
    const r = t.getBoundingClientRect(), nombre = t.querySelector("b");
    return { visible: !t.hidden && r.width > 0, nombre: nombre?.textContent, sub: nombre?.nextElementSibling?.textContent,
      img: t.querySelector("img")?.getAttribute("src") ?? null,
      botones: [...t.querySelectorAll("#gente-tarjeta-saludar, #gente-tarjeta-mensaje, #gente-tarjeta-ficha")].map(x => x.textContent || x.title),
      dentro: r.right <= innerWidth && r.bottom <= innerHeight && r.x >= 0 && r.y >= 0 };
  });
  ok("tarjeta", s && tarjeta.visible && tarjeta.nombre === nB && /astrodisco-busto/.test(tarjeta.img ?? "") && tarjeta.dentro && tarjeta.botones.join("|") === "Saludar|Mensaje|Ver ficha", { s, tarjeta });
  await foto(a, "tarjeta");
  const card = a.locator("#gente-tarjeta");
  await card.getByRole("button", { name: `Más opciones con ${nB}`, exact: true }).click();
  const opciones = card.getByRole("menu");
  await opciones.waitFor();
  const menu = await opciones.getByRole("menuitem").allTextContents();
  ok("menu", menu.join("|") === "Silenciar|Bloquear|Denunciar|Añadir amigo", { menu });
  await foto(a, "tarjeta-menu");
  await opciones.getByRole("menuitem", { name: "Añadir amigo", exact: true }).click();
  const am1 = await card.evaluate(t => ({ lista: globalThis.__numinia.gente.amigos(), guardado: localStorage.getItem("numinia.amigos"), sub: t.querySelector("b")?.nextElementSibling?.textContent }));
  const idB = await b.evaluate(() => globalThis.__numinia.session.who.id);
  ok("anadir", am1.lista.length === 1 && am1.lista[0].nombre === nB && /^h:[0-9a-f]{16}$/.test(am1.lista[0].clave) && !am1.guardado.includes(idB) && /^En tus amigos/.test(am1.sub ?? ""), { am1 });
  await a.keyboard.press("Escape");
  ok("escape", (await a.evaluate(() => globalThis.__numinia.gente.tarjetaAbierta())) === null, {});
  // a click elsewhere closes it too
  await pulsar(a, B);
  await a.waitForTimeout(200);
  await a.mouse.click(60, 640);
  ok("fuera", (await a.evaluate(() => globalThis.__numinia.gente.tarjetaAbierta())) === null, {});

  // ---- C as a friend, then C leaves ----
  await a.keyboard.press(teclas.principal("gente"));
  const filaC = a.locator(`#gente[open] [data-quien="${C}"]`);
  await filaC.click({ timeout: 8000 });
  await a.click("#gente-anadir");
  ok("anadirCabecera", (await a.evaluate(() => globalThis.__numinia.gente.amigos().map((x) => x.nombre).sort((x, y) => x.localeCompare(y, "es")).join("|"))) === ord, {});
  await filaC.waitFor();
  await ctxC.close();
  await filaC.waitFor({ state: "detached", timeout: 15000 });
  ok("salida", await a.locator(`#gente[open] [data-quien="${B}"]`).isVisible());
  await a.keyboard.press("Escape");

  // ---- «Ver ficha» from the card: Gente on B ----
  await pulsar(a, B);
  await a.waitForFunction((q) => globalThis.__numinia.gente.tarjetaAbierta() === q, B, { timeout: 4000 }).catch(() => {});
  await a.click("#gente-tarjeta-ficha");
  await a.setViewportSize({ width: 1280, height: 816 }); // check the full-size book, not its compact viewport clamp
  const gente = a.locator("#gente[open]");
  await gente.locator("#gente-denunciar").waitFor({ timeout: 4000 });
  const perfil = await gente.locator("section:has(#gente-mensaje)").evaluate(p => ({
    nombre: p.querySelector("h2").textContent, sub: p.innerText, busto: p.querySelector("img")?.getAttribute("src"),
    botones: [...p.querySelectorAll("button[id]")].map(b => b.textContent).join("|"),
  }));
  ok("perfil", perfil.nombre === nB && /desde el/.test(perfil.sub) && /Astrodisco/.test(perfil.sub) && /m de ti|a tu lado/.test(perfil.sub)
    && /astrodisco-busto/.test(perfil.busto) && perfil.botones === "Mensaje|Silenciar|Bloquear|Denunciar›", { perfil });
  await gente.locator("aside").getByRole("button", { name: /^Gente/ }).click();
  await gente.locator('[data-id="amigos"]').click();
  await gente.locator('[data-clave]:not([data-quien])').filter({ hasText: nC }).waitFor({ timeout: 15000 });
  await gente.locator(`[data-quien="${B}"]`).click();
  const ficha = await gente.evaluate(g => {
    const caja = g.getBoundingClientRect(), lista = g.querySelector("aside"), pag = g.querySelector("section:has(#gente-ir)");
    const dentro = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= caja.left && r.top >= caja.top && r.bottom <= caja.bottom + 0.5 && r.right <= caja.right + 0.5; };
    const estilo = getComputedStyle(g);
    return { nombre: pag.querySelector("h2").textContent, elegida: lista.querySelector('[aria-current=true]')?.dataset.quien,
      estados: [...lista.querySelectorAll("[data-clave] small")].map(x => x.textContent), fuera: lista.querySelector('[data-clave]:not([data-quien])')?.textContent,
      botones: [...pag.querySelectorAll("button[id]")].map(b => b.textContent), letra: lista.innerText,
      filasDelicadas: new Set([...pag.querySelectorAll("#gente-silenciar, #gente-bloquear, #gente-quitar")].map(x => Math.round(x.getBoundingClientRect().top))).size,
      acciones: g.querySelectorAll("#gente-ir").length, marco: g.dataset.marco, ancho: caja.width, alto: caja.height,
      esperado: [parseFloat(estilo.getPropertyValue("--mc-ancho")), parseFloat(estilo.getPropertyValue("--mc-alto"))], listaDentro: dentro(lista) && dentro(pag) };
  });
  ok("ficha", ficha.nombre === nB && ficha.elegida === String(B) && ficha.estados.length === 2 && ficha.estados[0] === "En línea" && /^Sin conexión · .*hace/.test(ficha.estados[1])
    && ficha.fuera.includes(nC) && ficha.botones.join("|") === "Saludar|Ir con ella|Quitar de amigos|Silenciar|Bloquear|Ficha de persona›"
    && ficha.letra.includes("Amigos: 2. Solo se guardan en este navegador.") && ficha.filasDelicadas === 1 && ficha.acciones === 1 && ficha.marco === "libro"
    && ficha.ancho === ficha.esperado[0] && ficha.alto === ficha.esperado[1] && ficha.listaDentro, { ficha });
  await foto(a, "amigos");
  await a.click("#gente-buscar");
  const filaB = a.locator(`#lista-gente [data-quien="${B}"]`);
  await filaB.waitFor();
  await foto(a, "aqui");
  ok("aqui", (await filaB.locator("strong").textContent()) === nB && /Amistad/.test(await filaB.innerText()) && /^(\d+) de \1( |$)/.test(await a.locator("#lista-gente .lm-cuenta").innerText()));
  await filaB.click();

  // ---- the actions ----
  await a.click("#gente-silenciar");
  ok("silenciar", await a.evaluate((q) => globalThis.__numinia.voz.silenciado(q) && document.getElementById("gente-silenciar").getAttribute("aria-pressed") === "true", B), {});
  await a.click("#gente-silenciar");
  await a.click("#gente-bloquear");
  await a.waitForTimeout(500);
  const bloq = await ultimoAviso(a);
  ok("bloquear", /no lees ni oyes/.test(bloq) && (await a.evaluate(() => document.getElementById("gente-bloquear").textContent)) === "Desbloquear", { bloq });
  await a.click("#gente-bloquear");
  await a.waitForTimeout(300);
  await a.click("#gente-denunciar");
  await a.fill("#gente-denuncia-motivo", "Prueba e2e: insulta en el chat");
  await foto(a, "denuncia");
  await a.click("#gente-denuncia-enviar");
  await a.waitForTimeout(500);
  const den = await ultimoAviso(a);
  ok("denunciar", /Aviso (guardado|enviado)/.test(den) && !await a.locator("#gente-denuncia-motivo").count()
    && await gente.locator("#gente-mensaje").isVisible() && await gente.locator("section h2").textContent() === nB, { den });
  await a.click("#gente-mensaje");
  await a.waitForTimeout(200);
  const msg = await a.evaluate(() => ({ gente: document.getElementById("gente").open, chat: document.getElementById("chat-texto")?.value, abierto: !document.getElementById("chat-form")?.hidden }));
  ok("mensaje", !msg.gente && msg.chat === `@${nB} ` && msg.abierto, msg);
  await a.keyboard.press("Escape");

  // ---- a reload keeps the friends ----
  await a.reload();
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.viajar.estado.recibido, null, { timeout: 60000 });
  // «Gente» mounts after the first frame (0.83.0): until it lands `gente.amigos()` answers an empty list; the friends are in localStorage all along
  await a.waitForFunction((n) => globalThis.__numinia.gente.amigos().length === n, ord.split("|").length, { timeout: 20000 }).catch(() => {});
  ok("recarga", (await a.evaluate(() => globalThis.__numinia.gente.amigos().map((x) => x.nombre).sort((x, y) => x.localeCompare(y, "es")).join("|"))) === ord, {});

  // ---- phone ---- (A's big page is done: close it, an idle page still draws and starves the phone's waits)
  await ctxA.close();
  const ctxM = await contexto({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const m = await open(ctxM);
  await m.evaluate(() => globalThis.__numinia.gente.abrir());
  const r1 = await m.locator(`#gente[open] [data-quien="${B}"]`).evaluate(e => {
    const r = e.getBoundingClientRect(), l = e.closest("aside").getBoundingClientRect(), g = e.closest("dialog").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, alto: r.height, listaDentro: l.width > 0 && l.right <= g.right + 0.5 && l.bottom <= g.bottom + 0.5 };
  });
  await m.touchscreen.tap(r1.x, r1.y);
  await m.waitForSelector("#gente-ir", { timeout: 15000 });
  await m.waitForTimeout(300);
  const mv = await m.locator("#gente[open]").evaluate(panel => {
    const g = panel.getBoundingClientRect(), ir = panel.querySelector("#gente-ir").getBoundingClientRect();
    const filas = [...panel.querySelectorAll("#gente-anadir, #gente-silenciar, #gente-bloquear, #gente-ficha")].map(x => x.getBoundingClientRect().height);
    return { dentro: g.x >= 0 && g.right <= innerWidth + 0.5 && g.bottom <= innerHeight + 0.5, ir: ir.height, filas };
  });
  ok("movil", r1.alto >= 44 && mv.dentro && mv.ir >= 44 && r1.listaDentro && mv.filas.length === 4 && mv.filas.every(h => h >= 44), { r1, mv });
  await foto(m, "movil");
  await ctxM.close();
  await ctxB.close();
} catch (e) { checks.excepcion = { ok: false, error: String(e).split("\n").slice(0, 24).join(" | ") }; }
await browser.close();

const allOk = Object.values(checks).every((c) => c.ok) && errors.length === 0 && Object.keys(checks).length >= 14;
console.log(JSON.stringify({ checks, errors }, null, 1));
console.log(allOk ? "E2E GENTE OK" : "E2E GENTE FALLA");
process.exit(allOk ? 0 : 1);

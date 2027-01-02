// e2e leg U2 (one owner of the keys + the game menu), chromium (BROWSERS=chromium,firefox to add firefox).
// Desktop, a small window (640×400): Escape on a free screen opens the native «Menú del juego» dialog with its six fixed entries
// in order, every one a button with a spoken description; opening is announced; ↑ ↓ move; Escape closes. Escape while typing in the
// chat closes the chat and does NOT open the menu; Escape on an open panel closes the panel and not the menu; the next one opens it.
// Settings, Controls and help, User zone, People each open their own thing and close the menu; Escape closes that, not the menu.
// A declared entry joins after the six and cannot replace one; the bar's Menú carries a «Menú del juego» entry (reachable by tap).
// «Salir» asks first, then closes the connection for good. Phone (touch, 360×640): the bar's Menú → «Menú del juego» opens the same
// six entries inside the screen, «Controles y ayuda» shows the touch map. No page errors. Receives BASE. Prints JSON; exit 0 = right.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
import { teclas } from "../../apps/plaza/teclas.ts";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const launchers = {
  chromium: () => chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }),
  firefox: () => firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }),
};
const ENGINES = (process.env.BROWSERS ?? "chromium").split(",");
const FIJAS = ["continuar", "ajustes", "controles", "zona", "gente", "salir"];

const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.probe?.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.menuJuego && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 60000 });
const abierto = (p, id = "menu-juego") => p.evaluate((x) => !!document.getElementById(x)?.open, id);
const pausa = (p) => p.waitForTimeout(150); // the router decides after the dispatch (one task later)
const entradas = p => p.locator('#menu-juego[open] [role="group"] button[data-entrada]').evaluateAll(bs => bs.map(b => {
  const desc = b.querySelector("small"), texto = b.getAttribute("aria-label"), r = b.getBoundingClientRect();
  return { id: b.dataset.entrada, texto, desc: desc?.textContent ?? "",
    describedby: !!desc && desc.id === b.getAttribute("aria-describedby") && document.getElementById(desc.id) === desc,
    visible: b.checkVisibility() && !!texto && b.innerText.includes(texto),
    dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
}));
const abiertosAhora = (p) => p.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.id));

async function pierna(engine) {
  const r = { engine, errors: [], c: {} };
  const ok = (k, v, d) => { r.c[k] = v ? true : { fallo: true, ...d }; };
  const browser = await launchers[engine]();
  try {
    // ================= desktop, a small window =================
    const ctx = await browser.newContext({ viewport: { width: 640, height: 400 }, locale: "es-ES" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => r.errors.push(String(e)));
    await p.goto(BASE);
    await listo(p);
    ok("seis entradas fijas, en orden", JSON.stringify(await p.evaluate(() => globalThis.__numinia.menuJuego.entradas().slice(0, 6).map((e) => e.id))) === JSON.stringify(FIJAS));
    ok("cerrado de entrada", !(await abierto(p)));

    // 1. Escape on a free screen opens it; focus on «Continuar»; each entry named and described; announced
    await p.keyboard.press("Escape"); await pausa(p);
    ok("Esc abre el menú", await abierto(p));
    const lista = await entradas(p);
    const declaradas = await p.evaluate(() => globalThis.__numinia.menuJuego.entradas().map(e => e.id));
    ok("six fixed entries followed by the world's declared entries", lista.every(e => e.visible)
      && JSON.stringify(lista.map(e => e.id)) === JSON.stringify(declaradas)
      && JSON.stringify(lista.slice(0, FIJAS.length).map(e => e.texto)) === JSON.stringify(["Continuar", "Ajustes", "Controles y teclas", "Zona de usuario", "Gente", "Salir del mundo"]), { lista });
    ok("cada entrada dice qué hace (aria-describedby a un texto)", lista.every((e) => e.describedby && e.desc.length > 3), { lista });
    ok("el foco empieza en «Continuar»", await p.evaluate(() => document.activeElement?.id) === "menu-juego-continuar");
    ok("se anuncia al abrir", /Menú de juego\. Continuar/.test(await p.evaluate(() => document.getElementById("avisos")?.textContent ?? "")));
    ok("capas dice que el menú manda", await p.evaluate(() => globalThis.__numinia.capas.arriba()) === "menu-juego");
    await p.keyboard.press("ArrowDown");
    ok("↓ mueve a «Ajustes»", await p.evaluate(() => document.activeElement?.id) === "menu-juego-ajustes");
    const pc = await p.locator('#menu-juego [role="group"]').evaluate(el => ({
      libro: !!el.querySelector("aside [data-entrada]") && el.querySelector("section h2")?.textContent === "Partida",
      paginas: el.querySelectorAll(":scope > :is(aside, section)").length,
      partida: [...el.querySelectorAll("section [data-partida]")].map(b => b.dataset.partida + ":" + (b.querySelector("kbd")?.textContent ?? "")),
    }));
    ok("desktop: two pages and the current match shortcuts", pc.libro && pc.paginas === 2 && JSON.stringify(pc.partida) === JSON.stringify(["superior:", `camara:${teclas.etiqueta("camara")}`, `avisos:${teclas.etiqueta("avisos")}`]), pc);
    await p.keyboard.press("End");
    ok("End focuses the last row", await p.locator('#menu-juego [role="group"] button:visible').last().evaluate(b => b === document.activeElement));
    await p.keyboard.press("Escape"); await pausa(p);
    ok("Esc cierra el menú", !(await abierto(p)));

    // 2. typing in the chat: Escape closes the chat and does not open the menu
    await p.keyboard.press("Enter"); await p.keyboard.type("hola");
    ok("el chat escribe", await p.evaluate(() => document.activeElement?.id) === "chat-texto");
    await p.keyboard.press("Escape"); await pausa(p);
    ok("Esc con el chat escribiendo cierra el chat y no abre el menú", !(await abierto(p)) && await p.evaluate(() => document.getElementById("chat-form").hidden));

    // 3. an open panel owns Escape; the next Escape (nothing open) opens the menu
    await p.keyboard.press(teclas.principal("bolsa")); await pausa(p);
    ok("la bolsa está abierta", (await abiertosAhora(p)).includes("inventario"));
    await p.keyboard.press("Escape"); await pausa(p);
    ok("Esc con la bolsa abierta la cierra y no abre el menú", !(await abiertosAhora(p)).length);
    await p.keyboard.press("Escape"); await pausa(p);
    ok("el siguiente Esc abre el menú", await abierto(p));
    await p.keyboard.press("Escape"); await pausa(p);

    // 3b. U2B: the Bag is a registered layer; a lifted object (data-esc-propio) keeps its own Escape; Start on a gamepad opens and closes the menu
    await p.keyboard.press(teclas.principal("bolsa")); await pausa(p);
    ok("U2B: la bolsa es una capa registrada", await p.evaluate(() => globalThis.__numinia.capas.abiertas().includes("ventana:inventario")), { ab: await p.evaluate(() => globalThis.__numinia.capas.abiertas()) });
    await p.locator("#inventario[open] aside").evaluate(e => { e.dataset.escPropio = "1"; });
    await p.keyboard.press("Escape"); await pausa(p);
    ok("U2B: con un objeto cogido, Esc no cierra la bolsa ni abre el menú", (await abiertosAhora(p)).includes("inventario") && !(await abierto(p)));
    await p.locator("#inventario[open] aside").evaluate(e => { delete e.dataset.escPropio; });
    await p.keyboard.press("Escape"); await pausa(p);
    ok("U2B: soltado el objeto, Esc cierra la bolsa", !(await abiertosAhora(p)).length && !(await abierto(p)));
    await p.evaluate(() => {
      const pad = { connected: true, id: "test pad", index: 0, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
      globalThis.__pad = pad; navigator.getGamepads = () => [pad]; dispatchEvent(new Event("gamepadconnected"));
    });
    const pulsar = async (i) => { await p.evaluate((n) => { globalThis.__pad.buttons[n].pressed = true; }, i); await p.waitForTimeout(300); await p.evaluate((n) => { globalThis.__pad.buttons[n].pressed = false; }, i); await p.waitForTimeout(300); };
    await p.waitForTimeout(1500); // the pad piece is fetched when a pad connects: a press before it lands is not seen
    await pulsar(9);
    ok("U2B: Start del mando abre el menú del juego", await abierto(p));
    await pulsar(9);
    ok("U2B: Start otra vez lo cierra", !(await abierto(p)));
    await pulsar(9); await pulsar(1);
    ok("U2B: B del mando cierra el menú", !(await abierto(p)));

    // 3c. «atrás» (history, forced on with ?atras) closes the open menu, like any layer
    const q = await ctx.newPage();
    q.on("pageerror", (e) => r.errors.push(String(e)));
    await q.goto(BASE + (BASE.includes("?") ? "&" : "?") + "atras");
    await listo(q);
    await q.keyboard.press("ShiftLeft"); await pausa(q); // the browser only keeps a history entry added after a gesture
    await q.keyboard.press("Escape"); await pausa(q); // with nothing open, back leaves the page (capas.ts): the menu opens with Escape
    ok("U2B: el menú abre para probar «atrás»", await abierto(q));
    await q.waitForTimeout(300);
    await q.evaluate(() => history.back()); await q.waitForTimeout(500);
    ok("U2B: «atrás» cierra el menú", !(await abierto(q)));
    await q.close();

    // 4. the entries open their things and fold the menu; Escape then closes THAT
    for (const [id, dialogo] of [["ajustes", "ajustes"], ["controles", "teclas"], ["zona", "ficha"], ["gente", "gente"]]) {
      await p.keyboard.press("Escape"); await pausa(p);
      await p.click(`#menu-juego-${id}`);
      await p.waitForFunction((d) => !!document.getElementById(d)?.open, dialogo, { timeout: 15000 }).catch(() => {});
      const ab = await abiertosAhora(p);
      ok(`«${id}» abre #${dialogo} y pliega el menú`, ab.includes(dialogo) && !ab.includes("menu-juego"), { ab });
      await p.keyboard.press("Escape"); await pausa(p);
      const ab2 = await abiertosAhora(p);
      if (id === "ajustes") { // Settings goes back to the game menu it came from
        ok("Esc cierra Ajustes y vuelve al menú, con el foco en «Ajustes»", ab2.length === 1 && ab2[0] === "menu-juego" && await p.evaluate(() => document.activeElement?.id) === "menu-juego-ajustes", { ab2 });
        await p.keyboard.press("Escape"); await pausa(p);
        ok("y el segundo Esc cierra el menú, sin bucle", !(await abiertosAhora(p)).length);
      } else ok(`Esc cierra #${dialogo} y no abre el menú`, ab2.length === 0, { ab2 });
    }

    // 4b. U2C: the chat, the bar's drop-down and the settings dialog are layers; Escape closes only the top one, the game menu stays shut
    await p.keyboard.press("Enter"); await p.keyboard.type("hola");
    ok("U2C: el chat abierto es una capa", await p.evaluate(() => globalThis.__numinia.capas.abiertas().includes("chat")));
    await p.keyboard.press("Escape"); await pausa(p);
    ok("U2C: Esc cierra solo el chat", !(await p.evaluate(() => globalThis.__numinia.capas.abiertas().length)) && !(await abierto(p)) && await p.evaluate(() => document.getElementById("chat-form").hidden));
    await p.click("#menu-abrir");
    await p.waitForFunction(() => !document.getElementById("menu-lista").hidden, null, { timeout: 10000 });
    ok("U2C: el desplegable de la barra es una capa", await p.evaluate(() => globalThis.__numinia.capas.abiertas().includes("menu-barra:menu-abrir")), { ab: await p.evaluate(() => globalThis.__numinia.capas.abiertas()) });
    await p.keyboard.press("Escape"); await pausa(p);
    ok("U2C: Esc cierra solo el desplegable (el menú del juego sigue cerrado)", await p.evaluate(() => document.getElementById("menu-lista").hidden) && !(await abierto(p)));
    await p.keyboard.press("Escape"); await pausa(p);
    await p.click("#menu-juego-ajustes");
    await p.waitForFunction(() => !!document.getElementById("ajustes")?.open, null, { timeout: 15000 }).catch(() => {});
    ok("U2C: Ajustes es una capa registrada", await p.evaluate(() => globalThis.__numinia.capas.arriba()) === "ventana:ajustes", { ab: await p.evaluate(() => globalThis.__numinia.capas.abiertas()) });
    await p.keyboard.press("Escape"); await pausa(p);
    ok("U2C: Esc cierra solo Ajustes y vuelve al menú del juego", await abierto(p) && !(await p.evaluate(() => !!document.getElementById("ajustes").open)));
    await p.keyboard.press("Escape"); await pausa(p);

    // 4c. U2D: the AR chooser, the evaluation card and the class results are layers too. None of them can be opened by a person in this world
    // (the chooser needs a world with a dart link on a device with AR; the card needs a completed quest with `evaluacion`; the results need
    // someone who directs the class), and the product has no test door on purpose. So the leg builds each one with the page's own module
    // (vite serves apps/plaza as its root: the same URL the page loads, so the same layer router) over a stub of what it asks the page for, and opens it as its own code does.
    // Nothing else of the page is touched: only Escape, the router and the pieces' real closing code are under test.
    const piezas = [
      { id: "ar-elegir", rotulo: "el selector de AR", abrir: () => import("/ar-elegir.ts").then(async (m) => {
        const e = m.crearElegirAR({ enlace: { vigente: () => ({ enlace: { servidor: "wss://prueba.invalid/ws", diana: "prueba", nombre: "Prueba" } }), enlace: async () => null },
          view: { ar: { state: "off", jugando: false, exit: async () => {} } }, condiciones: () => null, alMiniatura() {}, falloAR: () => "", movil: () => false, decir() {} });
        await e.abrir(); globalThis.__u2d = { abierta: () => e.abierto() };
      }) },
      { id: "evaluacion", rotulo: "la tarjeta de evaluación", abrir: () => import("/evaluacion-tarjeta.ts").then((m) => {
        const t = m.crearTarjeta(document.getElementById("evaluacion"), { tactil: false, escribiendo: () => false,
          libro: () => [{ id: "prueba", titulo: "Prueba", evaluacion: { titulo: "Evaluación", puntos: 8, base: 10, minimo: 0, resumen: "Bien.", filas: [] } }] });
        t.ver("prueba", true); globalThis.__u2d = { abierta: () => !document.getElementById("evaluacion").hidden };
      }) },
      { id: "resultados-clase", rotulo: "los resultados de la clase", abrir: () => import("/resultados-clase.ts").then((m) => {
        const r = m.crearResultadosClase(document.getElementById("resultados-clase"), { escribiendo: () => false, anunciar() {},
          clase: { estado: { filas: [], minimo: 3, listo: true }, pedir: () => ({ ok: true }), reiniciar: () => ({ ok: true }), alCambiar: () => () => {} } });
        r.abrir(); globalThis.__u2d = { abierta: () => !document.getElementById("resultados-clase").hidden };
      }) },
    ];
    for (const pz of piezas) {
      await p.evaluate(pz.abrir); await pausa(p);
      ok(`U2D: ${pz.rotulo} abierto es una capa y manda`, await p.evaluate(() => globalThis.__u2d.abierta()) && await p.evaluate(() => globalThis.__numinia.capas.arriba()) === pz.id, { arriba: await p.evaluate(() => globalThis.__numinia.capas.arriba()), ab: await p.evaluate(() => globalThis.__numinia.capas.abiertas()) });
      await p.keyboard.press("Escape"); await pausa(p);
      ok(`U2D: un Esc cierra solo ${pz.rotulo} (el menú del juego sigue cerrado)`, !(await p.evaluate(() => globalThis.__u2d.abierta())) && !(await p.evaluate((x) => globalThis.__numinia.capas.abiertas().includes(x), pz.id)) && !(await abierto(p)), { ab: await p.evaluate(() => globalThis.__numinia.capas.abiertas()) });
      await p.keyboard.press("Escape"); await pausa(p);
      ok(`U2D: el segundo Esc llega al siguiente dueño (abre el menú del juego) tras ${pz.rotulo}`, await abierto(p));
      await p.keyboard.press("Escape"); await pausa(p);
      ok(`U2D: y un tercer Esc cierra el menú tras ${pz.rotulo}`, !(await abierto(p)) && !(await abiertosAhora(p)).length);
    }

    // 5. a declared entry joins after the six and cannot replace one
    const decl = await p.evaluate(() => {
      const m = globalThis.__numinia.menuJuego; globalThis.__prueba = 0;
      return { reemplazo: m.agregar({ id: "salir", etiqueta: "Falso", accion() {} }), malo: m.agregar({ id: "x", etiqueta: "", accion() {} }), bueno: m.agregar({ id: "addon:prueba/uno", etiqueta: "Prueba", describe: "Una entrada declarada.", accion() { globalThis.__prueba++; } }), ids: m.entradas().map((e) => e.id) };
    });
    ok("one new entry, no replacement or reordering", decl.reemplazo.ok === false && /already used/.test(decl.reemplazo.error) && decl.malo.ok === false && decl.bueno.ok === true && JSON.stringify(decl.ids) === JSON.stringify([...declaradas, "addon:prueba/uno"]), decl);
    await p.keyboard.press("Escape"); await pausa(p);
    await p.click('[data-entrada="addon:prueba/uno"]');
    ok("la entrada declarada hace su acción y pliega el menú", await p.evaluate(() => globalThis.__prueba) === 1 && !(await abierto(p)));

    // 6. the bar's Menú carries the entry (tap/click, no gesture needed)
    await p.click("#menu-abrir");
    await p.waitForFunction(() => !document.getElementById("menu-lista").hidden, null, { timeout: 10000 });
    const ultima = await p.evaluate(() => { const es = [...document.querySelectorAll("#menu-lista [role=menuitem]")].filter((b) => !b.hidden); return es.at(-1)?.id; });
    ok("la última entrada del Menú es «Menú del juego»", ultima === "menu-juego-abrir", { ultima });
    await p.click("#menu-juego-abrir");
    ok("la entrada de la barra abre el menú", await abierto(p));
    await p.keyboard.press("Escape"); await pausa(p);

    // 7. «Salir» asks first, then leaves for good
    await p.keyboard.press("Escape"); await pausa(p);
    await p.click("#menu-juego-salir");
    ok("«Salir» pregunta antes", await p.evaluate(() => !!document.getElementById("menu-juego-salir-pregunta") && !!document.getElementById("menu-juego-quedarme") && document.getElementById("menu-juego").open));
    await p.click("#menu-juego-quedarme");
    ok("Stay restores every entry without leaving the world", JSON.stringify((await entradas(p)).map(e => e.id)) === JSON.stringify(decl.ids) && await p.evaluate(() => globalThis.__numinia.session.entity >= 0));
    await p.click("#menu-juego-salir"); await p.click("#menu-juego-irme");
    await p.waitForFunction(() => !document.getElementById("mundo-lleno").hidden, null, { timeout: 10000 });
    const salio = await p.evaluate(() => ({ aviso: document.getElementById("mundo-lleno").textContent, abierto: !!document.getElementById("menu-juego").open }));
    ok("«Salir» cierra la conexión y lo dice", /Has salido del mundo/.test(salio.aviso) && !salio.abierto, salio);
    await p.keyboard.press("Escape"); await pausa(p);
    ok("fuera del mundo el menú no se abre", !(await abierto(p)));
    await ctx.close();

    // ================= phone: touch, 360×640 =================
    const mov = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true, locale: "es-ES" });
    const t = await mov.newPage();
    t.on("pageerror", (e) => r.errors.push(String(e)));
    await t.goto(BASE);
    await listo(t);
    ok("móvil: el botón Menú está a la vista", await t.evaluate(() => { const b = document.getElementById("menu-abrir"); const x = b.getBoundingClientRect(); return b.checkVisibility() && x.width >= 40 && x.right <= innerWidth && x.left >= 0; }));
    await t.tap("#menu-abrir");
    await t.waitForFunction(() => !document.getElementById("menu-lista").hidden, null, { timeout: 10000 });
    await t.tap("#menu-juego-abrir");
    ok("móvil: el Menú de la barra abre el menú del juego", await abierto(t));
    const lm = await entradas(t);
    ok("móvil: las mismas seis entradas, dentro de la pantalla", JSON.stringify(lm.slice(0, 6).map((e) => e.id)) === JSON.stringify(FIJAS) && lm.every((e) => e.visible && e.dentro), { lm });
    await t.tap("#menu-juego-controles");
    await t.waitForFunction(() => !!document.getElementById("menu-controles")?.open, null, { timeout: 10000 });
    const mapa = await t.evaluate(() => ({ filas: document.querySelectorAll("#menu-controles dt").length, texto: document.getElementById("menu-controles").innerText }));
    ok("móvil: «Controles y ayuda» enseña el mapa táctil", mapa.filas >= 2 && /andar/i.test(mapa.texto) && !(await abierto(t)), mapa);
    await t.locator("#menu-controles[open] header").getByRole("button", { name: "Cerrar", exact: true }).tap();
    ok("móvil: se cierra con la X", !(await abierto(t, "menu-controles")));
    await mov.close();
  } catch (e) { r.errors.push(`leg: ${e?.stack ?? e}`); }
  finally { await browser.close(); }
  r.fallos = Object.entries(r.c).filter(([, v]) => v !== true).map(([k]) => k);
  return r;
}

let bad = 0;
for (const engine of ENGINES) {
  const r = await pierna(engine);
  console.log(JSON.stringify(r, null, 1));
  if (r.errors.length || r.fallos.length) bad++;
}
process.exit(bad ? 1 : 0);

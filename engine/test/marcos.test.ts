// U3 (minimum): frames as data — the boxes of the wireframe, the CSS made from the table, the clock, the notices' stack, the setting.
// Pure and fast; the look is checked in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MARCOS_PLAZA, ANCHO_MIN_MARCOS, ANCHO_COMPACTO, ANCHO_ESTRECHO, TOPE_AVISOS, AVISOS_MAX, SEGUNDOS_AL_CAMBIAR, apilarAviso, avisosVisibles, cajaDe, rectDe, sitioDe, nombreSitio, marcosConSitio, cssMarcos, validarMarcos, marcosVisibles,
  formatoHora, etiquetaHora, modoHora, msHastaMinuto, MODOS_HORA, AJUSTES_MOTOR, resolverTexto, validarAjuste, crearAjustes, crearCapacidades, leerNavegador,
} from "../packages/client/src/ajustes.ts";
import type { MarcoDensidad, Densidad, Guardado } from "../packages/client/src/ajustes.ts";
import { codigo } from "./util/fuente.ts";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const marco = (id: string) => MARCOS_PLAZA.find((m) => m.id === id)!;
const rect = (id: string, n: Densidad = "normal", W = 1600, H = 900) => rectDe(cajaDe(marco(id), n)!, W, H);
const choca = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("the table stays valid with its boxes; invalid anchors, offsets and dependencies are rejected", () => {
  assert.deepEqual(validarMarcos(MARCOS_PLAZA), []);
  const base: MarcoDensidad = { id: "x", selector: "#x", densidad: "normal", cuando: "siempre", nombre: "x" };
  assert.equal(validarMarcos([{ ...base, caja: { ancla: "medio" as never, dx: 0, dy: 0 } }]).length, 1);
  assert.ok(validarMarcos([{ ...base, caja: { ancla: "abajo-centro", dx: 0, dy: 10 } }])[0].includes("ancho"), "a centred box needs its width");
  assert.equal(validarMarcos([{ ...base, caja: { ancla: "arriba-izquierda", dx: -4, dy: 0 } }]).length, 1);
  assert.match(validarMarcos([{ ...base, caja: { ancla: "arriba-derecha", dx: 16, dy: 62, tras: [base.id] } }])[0], /tras names x/);
  assert.equal(validarMarcos([{ ...base, caja: { ancla: "arriba-derecha", dx: 16, dy: 62 } }]).length, 0);
});

test("the wireframe's boxes at 1600×900: «now» top left, map + clock top right, chat 440×150 bottom left, actions centred below", () => {
  assert.deepEqual(rect("hud.ahora"), { x: 16, y: 16, w: 480, h: 38 });
  assert.equal(cajaDe(marco("hud.reloj"), "normal")!.ancla, "arriba-derecha");
  assert.equal(cajaDe(marco("hud.minimapa"), "normal")!.dy, 12); // wireframe «world»: the compass opens the corner, the clock inside its foot
  assert.deepEqual(rect("hud.avisos"), { x: 580, y: 16, w: 440, h: 0 }, "notices: centred, 440 wide, at y = 16");
  // the action bar grows with its chips (no fixed height: two rows of chips took 112 px and the second row left the screen); what is stacked
  // over it is pushed by its real height (`tras` + the page's --sitio-* variable), here 112 + 12 of air
  const sitios = { "hud.acciones": sitioDe(112, true), "hud.habilidades": sitioDe(66, true) };
  assert.deepEqual(rectDe({ ...cajaDe(marco("hud.acciones"), "normal")!, alto: 112 }, 1600, 900), { x: 510, y: 776, w: 580, h: 112 });
  assert.deepEqual(rectDe({ ...cajaDe(marco("hud.habilidades"), "normal")!, alto: 66 }, 1600, 900, sitios), { x: 510, y: 698, w: 580, h: 66 });
  assert.deepEqual(rectDe(cajaDe(marco("hud.accion"), "normal")!, 1600, 900, sitios), { x: 620, y: 650, w: 360, h: 36 }, "the prompt sits above the bar and the skills: it appears without moving them");
  // pulido-hud: the action bar has a floor of 60 (one row of 48 px chips) and grows UP from there; bar and skills share the axis and the width
  assert.equal(cajaDe(marco("hud.acciones"), "normal")!.altoMin, 60);
  assert.equal(cajaDe(marco("hud.acciones"), "normal")!.ancho, cajaDe(marco("hud.habilidades"), "normal")!.ancho);
  assert.equal(cajaDe(marco("hud.chat"), "normal")!.ancho, 440);
  assert.deepEqual(rectDe({ ...cajaDe(marco("hud.chat"), "normal")!, alto: 150 }, 1600, 900), { x: 16, y: 734, w: 440, h: 150 });
  assert.equal(cajaDe(marco("hud.misiones"), "normal")!.ancho, 48);
  assert.equal(cajaDe(marco("hud.ayuda"), "completo")!.ancho, 410);
});

const screens = [[1600, 900], [1280, 720], [1000, 700], [1440, 816], [1920, 1080]] as const;

test("painted frames stay apart at every density, with the chat folded, showing recent lines or open", () => {
  const layout = leer("apps/plaza/marco-juego.css"), chat = leer("apps/plaza/comunicacion.css");
  assert.match(chat, /#chat-acceso \{[^}]*margin-top: var\(--n-e4\); width: var\(--n-casilla\); height: var\(--n-casilla\)/);
  assert.match(chat, /width: min\(385px, 100vw - 30px\)/);
  assert.match(leer("apps/plaza/tema.css"), /#chat-boton \{[^}]*margin: var\(--n-e4\) 0 0 110px/);
  assert.ok(layout.includes("margin-bottom: calc(var(--pie-chat) - 80px)") && layout.includes("8px + var(--sitio-hud-acciones, 0px) + var(--sitio-hud-habilidades, 0px)"));
  assert.ok(layout.includes("left: var(--despeje-chat, 0px)") && layout.includes("1184px - 100vw"));
  for (const [W, H] of screens) for (const n of ["minimo", "normal", "completo"] as const)
  for (const state of ["folded", "lines", "open"]) for (const counters of [true, false]) for (const rows of [60, 112]) {
    const narrow = W < ANCHO_ESTRECHO, visible = marcosVisibles(n);
    const box = (id: string) => cajaDe(marco(id), n, W < ANCHO_COMPACTO, narrow);
    const heights: Record<string, number> = { "hud.barra": 44, "hud.microfono.aviso": 68, "hud.avisos": 39, "hud.objetivo": 92, "hud.acciones": rows, "hud.personaje": 93 };
    const widths: Record<string, number> = { "hud.barra": 100, "hud.personaje": 248, "hud.contadores": 240 };
    const sites: Record<string, number> = {};
    for (const m of marcosConSitio()) sites[m.id] = sitioDe(box(m.id)?.alto ?? heights[m.id] ?? 0, visible.includes(m.id));
    const top = 16 + sites["hud.personaje"] + sites["hud.ahora"];
    const foot = W < 1520 ? Math.max(80, 8 + sites["hud.acciones"] + sites["hud.habilidades"]) : 80;
    const log = state === "lines" && visible.includes("hud.chat.lineas");
    const content = state === "open" ? 326 : log ? (n === "normal" ? 150 : 252) : 0;
    const panel = Math.min(content, W < 1520 ? Math.max(180, H - foot - top - 108) : H);
    sites["hud.chat"] = sitioDe((panel ? foot + panel : 80) - 16, true);
    const room = H - top - 16 - sites["hud.chat"];
    heights["hud.contadores"] = Math.min(281, room);
    const helpRight = W < 1100 && state === "open";
    const helpFoot = helpRight ? foot + 48 : narrow ? Math.max(foot, 16 + sites["hud.chat"]) : 80;
    heights["hud.ayuda"] = narrow ? Math.min(148, H - top - helpFoot) : 111;
    const cajas: [string, ReturnType<typeof rectDe>][] = [];
    for (const id of visible) {
      const c = box(id);
      if (!c || (id === "hud.contadores" && !counters) || (id === "hud.ayuda" && narrow && counters)) continue;
      // The transparent chat container has two independent painted children, not one solid rectangle.
      if (id === "hud.chat") {
        const pill = n === "minimo";
        const launcher = rectDe({ ...c, dx: c.dx + (pill ? 110 : 0), ancho: pill ? 97 : 48, alto: 48 }, W, H);
        cajas.push([pill ? "#chat-boton" : "#chat-acceso", launcher]);
        const mic = rectDe(box("hud.microfono")!, W, H);
        assert.ok(pill ? launcher.x >= mic.x + mic.w + 6 : mic.x >= launcher.x + launcher.w + 6);
        if (panel) cajas.push([log ? "#chat-lista" : "#chat .panel-j5", { x: c.dx - (log ? 0 : 1), y: H - foot - panel, w: log ? Math.min(c.ancho!, narrow ? 384 : W) : 385, h: panel }]);
        continue;
      }
      const r = rectDe({ ...c, alto: c.alto ?? heights[id], ancho: c.ancho ?? widths[id] }, W, H, sites);
      if (id === "hud.ahora") r.w = Math.min(r.w, W / 2 - 200);
      if (["hud.acciones", "hud.habilidades", "hud.accion"].includes(id)) r.x = (W - r.w + (id === "hud.accion" && panel ? Math.max(0, 1184 - W) : 0)) / 2;
      if (id === "hud.ayuda") {
        r.w = narrow ? W / 2 - 211 : Math.min(r.w, W / 2 - 318);
        if (!narrow || helpRight) r.x = W - c.dx - r.w;
        r.y = H - r.h - helpFoot;
      }
      cajas.push([id, r]);
    }
    const where = `${W}×${H} ${n} ${state} rows=${rows} counters=${counters}`;
    for (const [id, r] of cajas) assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, `${where}: invalid ${id} (${JSON.stringify(r)})`);
    for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
      const par = [cajas[i][0], cajas[j][0]];
      if (par.includes("hud.reloj") && par.includes("hud.minimapa")) {
        const clock = cajas[par[0] === "hud.reloj" ? i : j][1], compass = cajas[par[0] === "hud.minimapa" ? i : j][1];
        assert.ok(clock.x === compass.x && clock.w === compass.w && clock.y >= compass.y && clock.y + clock.h <= compass.y + compass.h);
      } else assert.equal(choca(cajas[i][1], cajas[j][1]), false, `${where}: ${par.join(" and ")} overlap`);
    }
  }
});

test("below 1300 px the key help gives way to the counters: they share the left column", () => {
  const css = readFileSync(new URL("../apps/plaza/tema.css", import.meta.url), "utf8");
  assert.ok(css.includes(`@media (max-width: ${ANCHO_ESTRECHO - 1}px) { body:has(#contadores-panel:not([hidden])) #help { display: none !important; } }`));
});

test("a frame stacked behind another follows it: its box is pushed by the measured room, the CSS carries the variable, nothing named is unknown", () => {
  assert.equal(sitioDe(130, true), 142);
  assert.equal(sitioDe(130, false), 0, "a hidden frame leaves no gap");
  assert.equal(sitioDe(0, true), 0, "an empty one neither");
  assert.equal(nombreSitio("hud.acciones"), "--sitio-hud-acciones");
  assert.deepEqual(marcosConSitio().map((m) => m.id).sort(), ["hud.acciones", "hud.ahora", "hud.avisos", "hud.chat", "hud.habilidades", "hud.minimapa", "hud.personaje"]);
  const css = cssMarcos();
  assert.match(css, /#microfono-aviso\{[^}]*top:calc\(12px \+ var\(--sitio-hud-minimapa, 0px\)\)/);
  for (const [w, h] of screens) {
    const notice = cajaDe(marco("hud.microfono.aviso"), "normal", w < ANCHO_COMPACTO, w < ANCHO_ESTRECHO)!;
    const compass = rect("hud.minimapa", "normal", w, h);
    for (const height of [compass.h, compass.h + 52, 0]) {
      const r = rectDe(notice, w, h, { "hud.minimapa": sitioDe(height, height > 0) });
      assert.equal(r.y, height ? compass.y + height + 12 : 12, `notice follows ${height}px compass at ${w}×${h}`);
      assert.equal(r.x + r.w, compass.x + compass.w);
    }
  }
  assert.ok(css.includes("bottom:calc(12px + var(--sitio-hud-acciones, 0px)"), "skills ride on the action bar's real height");
  assert.ok(css.includes("@media (min-width:900px) and (max-width:1299px)"), "the narrow screens have their own rules");
  assert.equal(validarMarcos([{ ...marco("hud.accion"), caja: { ...marco("hud.accion").caja!, tras: ["hud.no-existe"] } }, ...MARCOS_PLAZA.filter((m) => m.id !== "hud.accion")]).length, 1);
});

test("cssMarcos only positions boxes on wide screens; visibility and surfaces do not depend on graphics quality", () => {
  const css = cssMarcos();
  assert.ok(css.startsWith(`@media (min-width:${ANCHO_MIN_MARCOS}px){`));
  for (const m of MARCOS_PLAZA.filter((x) => x.caja)) assert.ok(css.includes(`html[data-densidad-nivel] body ${m.selector}{position:fixed`), `${m.id} placed`);
  assert.ok(css.includes("html[data-densidad-nivel] body #reloj{position:fixed !important;right:16px !important;left:auto !important;top:96px"));
  assert.ok(css.includes("left:calc(50% - 180px + 0px)"), "centred boxes use their width");
  for (const m of MARCOS_PLAZA) assert.ok(!("cristal" in m), `${m.id}: no per-frame blur setting`);
  assert.ok(!/display\s*:/.test(css), "visibility is the dial's and the hidden attribute's");
  assert.doesNotMatch(css, /background|opacity|filter|blur\(|rgba\(|color:/i);
  assert.doesNotMatch(leer("apps/plaza/tema.css"), /--hud-(?:cristal|blur)|data-sin-cristal|backdrop-filter\s*:\s*(?!none\b)\S/i);
  assert.ok(css.includes(`@media (min-width:900px) and (max-width:1599px){\nhtml[data-densidad-nivel] body #avisos-pila{position:fixed !important;left:calc(50% - 220px + 0px) !important;right:auto !important;top:60px`), "narrow screens: the notices drop under the «now» line");
  // a level that changes a box gets its own rule after the base
  const conNivel: MarcoDensidad = { id: "t.caja", selector: "#t", densidad: "normal", cuando: "siempre", nombre: "t", caja: { ancla: "abajo-izquierda", dx: 16, dy: 16, ancho: 440 }, cajaEn: { completo: { alto: 300 } } };
  const c2 = cssMarcos([conNivel]);
  assert.ok(c2.indexOf('html[data-densidad-nivel="completo"] body #t{') > c2.indexOf("html[data-densidad-nivel] body #t{") && c2.includes("height:300px"));
});

test("the clock: «Normal», HH:MM local or «HH:MM UTC», once a minute", () => {
  const r = marco("hud.reloj");
  assert.equal(r.densidad, "normal"); assert.equal(r.cuando, "siempre");
  assert.ok(!marcosVisibles("minimo").includes("hud.reloj") && marcosVisibles("normal").includes("hud.reloj") && marcosVisibles("completo").includes("hud.reloj"));
  const t = Date.UTC(2026, 9, 18, 22, 14, 59);
  assert.equal(formatoHora(t, "utc"), "22:14 UTC");
  const d = new Date(t); assert.equal(formatoHora(t, "local"), `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
  assert.equal(formatoHora(Date.UTC(2026, 0, 1, 3, 5), "utc"), "03:05 UTC", "zero padded");
  assert.deepEqual([modoHora("utc"), modoHora("local"), modoHora("x"), modoHora(undefined)], ["utc", "local", "local", "local"]);
  assert.ok(etiquetaHora("utc").includes("UTC") && etiquetaHora("local").includes("local"));
  assert.equal(msHastaMinuto(Date.UTC(2026, 9, 18, 22, 14, 59, 0)), 1050);
  assert.ok(msHastaMinuto(60000 * 7) > 59000 && msHastaMinuto(60000 * 7) <= 60050);
  assert.ok(msHastaMinuto(60000 * 7 + 59999) >= 1000, "never a spinning timer");
});

test("the setting «Hora del reloj»: Interfaz group, Local or UTC, Local by default, kept on the device", () => {
  const d = AJUSTES_MOTOR.find((a) => a.grupo === "interfaz" && a.id === "hora")!;
  assert.deepEqual(validarAjuste({ ...d, nombre: resolverTexto(d.nombre, "en"), describe: resolverTexto(d.describe, "en") } as never, "hora"), []);
  assert.deepEqual(d.opciones!.map((o) => o.valor), [...MODOS_HORA]); assert.equal(d.defecto, "local");
  const datos = new Map<string, string>(), guardado: Guardado = { leer: (k) => datos.get(k) ?? null, escribir: (k, v) => { datos.set(k, v); } };
  const a = crearAjustes({ capacidades: crearCapacidades(leerNavegador({})), guardado, mundo: "plaza" });
  assert.deepEqual(a.declarar(AJUSTES_MOTOR), []);
  assert.equal(a.get("interfaz.hora"), "local");
  assert.equal(a.set("interfaz.hora", "utc").ok, true); assert.equal(a.set("interfaz.hora", "marte").ok, false);
});

test("the notices' stack: ≤ 3, 6 s, a repeat renews, Mínimo and Normal show the newest, Completo the stack", () => {
  assert.equal(SEGUNDOS_AL_CAMBIAR, 6); assert.equal(marco("hud.avisos").segundos, 6); assert.equal(marco("hud.avisos").cuando, "al_cambiar");
  let p = apilarAviso([], "uno", 0); p = apilarAviso(p, "dos", 1000); p = apilarAviso(p, "tres", 2000); p = apilarAviso(p, "cuatro", 3000);
  assert.deepEqual(p.map((a) => a.texto), ["dos", "tres", "cuatro"], "at most three; the oldest leaves");
  assert.equal(p.length <= AVISOS_MAX, true);
  assert.deepEqual(avisosVisibles(p, 3500, "completo").map((a) => a.texto), ["dos", "tres", "cuatro"]);
  assert.deepEqual(avisosVisibles(p, 3500, "normal").map((a) => a.texto), ["cuatro"]);
  assert.deepEqual(avisosVisibles(p, 3500, "minimo").map((a) => a.texto), ["cuatro"]);
  assert.deepEqual(avisosVisibles(p, 7500, "completo").map((a) => a.texto), ["tres", "cuatro"], "«dos» (until 7000) is gone at 6 s; the others are still alive");
  assert.deepEqual(avisosVisibles(p, 9100, "completo"), [], "everything gone after 6 s");
  const r = apilarAviso(p, "cuatro", 5000); assert.equal(r.length, 3); assert.equal(r[2].hasta, 11000, "a repeat only renews the newest");
  assert.deepEqual(apilarAviso([], "   ", 0), [], "an empty notice is nothing");
  assert.deepEqual(TOPE_AVISOS, { minimo: 1, normal: 1, completo: 3 });
});

test("the page carries what the table names: #reloj and #avisos-pila in the markup, the pieces mounted, no brand, fog untouched", () => {
  const html = leer("apps/plaza/index.html"), css = leer("apps/plaza/tema.css"), marcos = leer("apps/plaza/marcos.ts"), ajustes = leer("apps/plaza/menu-ajustes.ts");
  assert.ok(html.includes('id="reloj"') && html.includes('id="reloj-hora"') && html.includes('id="avisos-pila"'));
  assert.ok(html.includes('id="avisos-pila" aria-hidden="true"'), "the sighted twin is hidden from screen readers (#avisos already speaks)");
  assert.ok(marcos.includes("estilo.textContent = cssMarcos()") && marcos.includes("montarSitios()") && marcos.includes("montarReloj(a)") && marcos.includes("montarAvisos()"));
  assert.doesNotMatch(marcos, /data-sin-cristal|graficos\.(?:calidad|bateria)/, "no quality or battery listener changes the paper");
  assert.ok(ajustes.includes("montarMarcos(a)") && !ajustes.includes("montarDensidad(a)"));
  assert.ok(css.includes("#avisos-pila") && css.includes("min-width: 900px"));
  assert.ok(!/numinia|escarabajo/i.test(html.slice(html.indexOf('id="reloj"'), html.indexOf('id="reloj"') + 600)), "no brand in the new markup");
  assert.ok(!/fog|niebla/i.test(css.slice(css.indexOf("U3 (minimum)"))) && !codigo("apps/plaza/marcos.ts").match(/fog|niebla/i), "the fog is not touched");
  assert.ok(leer("apps/plaza/paneles.ts").includes("alAnunciar"), "anunciar feeds the stack");
  assert.ok(leer("apps/plaza/mapa-mini.ts").includes("if (!esTactil()) return;") && leer("apps/plaza/mapa-mini.ts").includes("U3: on a mouse screen"), "the map's touch nudge does not move it on a mouse screen");
});

test("key help and every non-empty card pair ink with opaque paper and a border, also in high contrast", () => {
  const css = leer("apps/plaza/tema.css");
  assert.equal(marco("hud.ayuda").densidad, "completo");
  const cards = ["ayuda", "avisos", "personaje", "ahora", "objetivo", "habilidades", "chat.lineas"].map(id => marco(`hud.${id}`).selector);
  const group = `:is(${cards.join(", ")}):not(:empty)`;
  const rule = (selector: string) => {
    const start = css.indexOf(selector);
    assert.ok(start >= 0, selector);
    return css.slice(css.indexOf("{", start), css.indexOf("}", start));
  };
  const paper = rule(`\n${group}`);
  assert.match(paper, /background: var\(--n-sup\) !important;/);
  assert.match(paper, /color: var\(--n-texto\) !important;/);
  assert.match(paper, /border: 1px solid var\(--n-contorno\);/);
  assert.match(css, /--n-sup: #fff(?:fff)?;/i);
  assert.match(css, /--n-texto: #171717;/i);
  assert.match(rule(`html.alto-contraste body ${group}`), /background-color: #000 !important; border-color: #fff !important; color: #fff !important;/);
  assert.match(rule("\n#help {"), /font-size: calc\(12px \* var\(--escala-texto, 1\)\); line-height: 1\.55; overflow-wrap: anywhere/);
});

test("M5: Objetivo and Habilidades are frames of the table (movable and hideable), Normal and up, with their elements in the page", async () => {
  for (const [id, sel] of [["hud.objetivo", "#objetivo"], ["hud.habilidades", "#habilidades"]]) {
    const m = marco(id);
    assert.equal(m.selector, sel); assert.ok(m.caja && m.densidad === "normal");
    assert.ok(leer("apps/plaza/index.html").includes(`id="${sel.slice(1)}"`), `${sel} in the page`);
  }
  const { porcentaje } = await import("../apps/plaza/objetivo.ts");
  assert.deepEqual([porcentaje(38, 100), porcentaje(-5, 100), porcentaje(500, 100), porcentaje(3, 0)], [38, 0, 100, 0]);
});

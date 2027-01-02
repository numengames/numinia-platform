// MIS-257 (menu hoja): checks that were missing for the game menu. Pure and code-shape only: no browser, no network.
// 1) the map's «Go» button keeps its visible word at the start of its accessible name, in both languages (WCAG 2.5.3);
// 2) the top line says «<group> 3/3» through ahora.ts when the group completes (the branch used to build the text by hand);
// 3) the sheet's Personaje page carries name, what you carry, adventures and badges on ONE screen, with no tab of its own for adventures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lineaDeGrupo } from "../apps/plaza/ahora.ts";
import { PESTANAS, tituloPestana } from "../apps/plaza/ficha.ts";
import { teclas } from "../apps/plaza/teclas.ts";
import { codigo } from "./util/fuente.ts";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("«Go»: the detail button's accessible name starts with its visible word in English; in Spanish «Ir andando a…» starts with «Ir»", () => {
  const f = leer("apps/plaza/mapa-detalle.ts");
  const m = f.match(/boton\(tx\("Go", "Ir"\), tx\(`([^`]*)`, `([^`]*)`\)\)/);
  assert.ok(m, "the Go button is built with a visible word and a label in both languages");
  assert.ok(m![1].startsWith("Go"), `English label «${m![1]}» must start with «Go»`);
  assert.ok(m![2].startsWith("Ir"), `Spanish label «${m![2]}» must start with «Ir»`);
  assert.match(m![1], /\$\{e\.nombre\}/); assert.match(m![2], /\$\{e\.nombre\}/); // both name the place
});

test("the top line of a completed group reads «★ Title · Group 3/3» and is built by lineaDeGrupo, not by hand", () => {
  assert.equal(lineaDeGrupo({ titulo: "Weavers", grupo: "Pieces gathered", hechos: 3, total: 3 }), "★ Weavers · Pieces gathered 3/3");
  assert.equal(lineaDeGrupo({ titulo: "Tejidos", grupo: "Piezas reunidas", hechos: 3, total: 3 }), "★ Tejidos · Piezas reunidas 3/3");
  const m = leer("apps/plaza/misiones.ts");
  assert.match(m, /gr\.hechos === gr\.total\) t = lineaDeGrupo\(\{ titulo: seg\.titulo, grupo: gr\.nombre, hechos: gr\.hechos, total: gr\.total \}\)/);
  assert.doesNotMatch(codigo("apps/plaza/misiones.ts"), /`★ \$\{seg\.titulo\} · \$\{gr\.nombre\}/, "no hand-built copy of the group line is left");
});

test("the sheet: Personaje holds name, what you carry, adventures and badges in one build; adventures have no tab", () => {
  assert.deepEqual(PESTANAS.map((t) => t.id), ["personaje", "reserva"]);
  const f = leer("apps/plaza/ficha.ts");
  const cuerpo = f.slice(f.indexOf("function personaje("), f.indexOf("function actualizar()"));
  for (const clase of ["tu-nombre", "tu-linea", "fi-holo", "tu-libro", "tu-ver-libro"]) assert.ok(cuerpo.includes(`"${clase}"`), `Personaje builds «${clase}»`);
  assert.match(cuerpo, /const ficha = datos\(\[.*?, equipo\].*?, aventuras\].*?, carga\].*?, insignias\]/, "kit, adventures, load and badges share one data block");
  assert.match(cuerpo, /c\.replaceChildren\(id, figura, acciones, ficha\)/);
  const refresco = f.slice(f.indexOf("function actualizar()"), f.indexOf("return actualizar;"));
  assert.match(refresco, /texto\(nombre, nombreActual\(\)\)/);
  assert.match(refresco, /equipoDeLaLista\(inv\.lista/); assert.match(refresco, /mostrarEquipo\(\)/);
  assert.match(refresco, /aventurasEnCurso\(lista\)/); assert.match(refresco, /insigniasDelLibro\(lista\)/);
});

test("the sheet's own words exist in both languages (tabs, headings, empty states)", () => {
  assert.equal(tituloPestana("personaje"), "Character"); // English by default in node; Spanish is the second language
  const f = leer("apps/plaza/ficha.ts");
  for (const par of [
    ['"Adventures under way", "Aventuras en curso"'], ['"You carry", "Llevas contigo"'], ['"No adventure under way. Talk to people in the plaza to start one.", "Ninguna aventura en curso. Habla con la gente de la plaza para empezar una."'],
    ['"Open the adventure journal", "Abrir el libro de aventuras"'],
  ]) assert.ok(f.includes(`tx(${par[0]})`), `ficha.ts has the pair ${par[0]}`);
  assert.match(f, /tecla = atajo\("misiones"\)/, "the journal hint uses the adventure shortcut");
  assert.match(f, /const atajo = \(accion: string\) => [^\n]*teclas\.etiqueta\(accion\)/, "the shortcut follows the key binding");
  for (const attr of ["role", "aria-valuemin", "aria-valuemax", "aria-valuenow"]) assert.ok(f.includes(`carga.setAttribute("${attr}",`));
  assert.match(f, /carga\.setAttribute\("role", "meter"\)/, "Load is a meter for screen readers");
});

// ---- the game menu (menu-juego-logica.ts): six fixed entries in order, both languages, and the page wires it ----
import { FIJAS, PARTIDA, TECLA_DE, abrirPuerta, fraseAlAbrir, puedeAbrir, salidaAjena, textosFijas, textosPartida, validarEntrada } from "../apps/plaza/menu-juego-logica.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

test("the six fixed entries, in this order, each with a name and a spoken line in both languages", () => {
  assert.deepEqual([...FIJAS], ["continuar", "ajustes", "controles", "zona", "gente", "salir"]);
  for (const idioma of ["en", "es"] as const) {
    fijarIdioma(idioma);
    const t = textosFijas();
    for (const id of FIJAS) {
      assert.ok(t[id].etiqueta.length > 0 && t[id].describe.length > 0, `${id}/${idioma}: needs a label and a description`);
      assert.ok(t[id].etiqueta.length <= 40, `${id}/${idioma}: label too long for a button`);
    }
  }
  fijarIdioma("es");
  assert.deepEqual(FIJAS.map((id) => textosFijas()[id].etiqueta), ["Continuar", "Ajustes", "Controles y teclas", "Zona de usuario", "Gente", "Salir del mundo"]);
  fijarIdioma("en");
  assert.deepEqual(FIJAS.map((id) => textosFijas()[id].etiqueta), ["Continue", "Settings", "Controls and keys", "User zone", "People", "Leave the world"]);
});

test("the computer's two pages: «Session» presses buttons the page has, and every key shown is an action of the keymap", () => {
  assert.deepEqual(PARTIDA.map((p) => p.puerta), ["menu-abrir", "camara-abrir", "avisos-abrir"]);
  assert.equal(PARTIDA[0].tecla, null, "the bar's Menú has no key: none is invented");
  const claves = [...PARTIDA.map((p) => p.tecla), ...FIJAS.map((id) => TECLA_DE[id])].filter((x): x is Exclude<typeof x, null> => !!x);
  for (const c of claves) assert.ok(teclas.accion(c), `«${c}» is in teclas.ts`);
  assert.deepEqual(["controles", "zona", "gente"].map((id) => teclas.etiqueta(TECLA_DE[id as "controles"]!)), ["F1", "C", "Tab"]);
  assert.deepEqual(["camara", "avisos"].map((id) => teclas.etiqueta(id)), ["P", "N"]);
  fijarIdioma("es");
  assert.deepEqual(PARTIDA.map((p) => textosPartida()[p.id]), ["Menú superior", "Cámara", "Avisos"]);
  fijarIdioma("en");
  const f = leer("apps/plaza/menu-juego.ts");
  assert.match(f, /teclas\.alCambiar\(/, "a rebound key repaints the open menu");
  assert.match(f, /!b\.hidden && !b\.disabled/, "a button kept from this person gives no row");
});

test("a «Session» row does what its key does: P is the camera menu (never a photo), and a window already up is not closed", () => {
  const main = leer("apps/plaza/main.ts");
  assert.match(main, /montarCamara\(\{ barra, boton: camaraB,/, "the camera page hangs from the same button the row presses");
  assert.match(leer("apps/plaza/foto-camara.ts"), /boton: o\.boton, tecla: "KeyP", accion: "camara"/, "and P opens it");
  assert.match(main, /botonBarra\("camara-abrir", "camara"\)/);
  assert.match(teclas.accion("camara")!.nombre, /^Camera menu/);
  for (const [abierta, pulsaciones, focos] of [["false", 1, 0], [null, 1, 0], ["true", 0, 1]] as const) {
    let clic = 0, foco = 0;
    abrirPuerta({ getAttribute: (n) => (n === "aria-expanded" ? abierta : "avisos-centro"), click: () => { clic++; } },
      (id) => (id === "avisos-centro" ? { focus: () => { foco++; } } : null));
    assert.deepEqual([clic, foco], [pulsaciones, focos], `aria-expanded=${abierta}`);
  }
  assert.match(leer("apps/plaza/menu-juego.ts"), /abrirPuerta\(b, /);
});

test("opening the menu is announced: every entry named, then how to move", () => {
  fijarIdioma("es");
  const f = fraseAlAbrir(["Continuar", "Ajustes"]);
  assert.match(f, /^Menú de juego\. Continuar, Ajustes\./);
  assert.match(f, /Escape/);
  fijarIdioma("en");
  assert.match(fraseAlAbrir(["Continue"]), /^Game menu\. Continue\./);
});

test("a declared entry joins after the fixed ones and can never replace them; every refusal says how to fix it", () => {
  const ok = { id: "addon:pesca/diario", etiqueta: "Fishing log", accion() {} };
  assert.deepEqual(validarEntrada(ok, []), { ok: true });
  for (const id of FIJAS) {
    const r = validarEntrada({ ...ok, id }, []);
    assert.equal(r.ok, false); assert.match((r as { error: string }).error, /already used|pick another id/);
  }
  assert.equal(validarEntrada(ok, ["addon:pesca/diario"]).ok, false, "a second entry with the same id");
  for (const malo of [null, 5, { ...ok, id: "Mayus" }, { ...ok, id: "" }, { ...ok, id: "x".repeat(49) }, { ...ok, etiqueta: "" }, { ...ok, etiqueta: "x".repeat(41) }, { ...ok, accion: "no" }, { ...ok, describe: 3 }]) {
    const r = validarEntrada(malo, []);
    assert.equal(r.ok, false, JSON.stringify(malo));
    assert.match((r as { error: string }).error, /: |entry/, "the error names the field");
  }
});

test("who may open the menu: joined, not leaving, headset off; and the page's own full-screen exit does not open it", () => {
  assert.equal(puedeAbrir({ unido: true, saliendo: false, enXR: false }), true);
  assert.equal(puedeAbrir({ unido: false, saliendo: false, enXR: false }), false, "loading or connection lost");
  assert.equal(puedeAbrir({ unido: true, saliendo: true, enXR: false }), false);
  assert.equal(puedeAbrir({ unido: true, saliendo: false, enXR: true }), false, "VR has its own menu");
  assert.equal(salidaAjena(5000, 4500), false);
  assert.equal(salidaAjena(5000, -Infinity), true);
});

test("the page mounts the router and the menu, the bar's Menú carries the entry, and the full-screen button marks its own exit", () => {
  const main = leer("apps/plaza/main.ts");
  assert.match(main, /montarCapas\(\);/);
  assert.match(main, /montarPuertaMenu\(\{/);
  const puerta = leer("apps/plaza/menu-juego-puerta.ts");
  assert.match(puerta, /import\("\.\/menu-juego\.ts"\)/, "the menu is fetched on demand");
  assert.doesNotMatch(codigo("apps/plaza/menu-juego-puerta.ts"), /^import (?!type)[^\n]*menu-juego(?:-logica)?\.ts/m, "and nothing of it is in the start bundle");
  assert.doesNotMatch(codigo("apps/plaza/main.ts"), /menu-juego\.ts"/, "the page imports the loader only");
  assert.match(main, /ayudaB, juegoB\]/, "the entry is the LAST of the Menú drop-down (the first stays Settings)");
  assert.match(leer("apps/plaza/montar-hud.ts"), /marcarSalidaPropia\(\); void document\.exitFullscreen/);
  const html = leer("apps/plaza/index.html");
  assert.doesNotMatch(html, /menu-juego/, "the menu is built by menu-juego.ts, not written into the page");
});

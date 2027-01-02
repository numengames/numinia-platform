// The book, help and device menus share one map name. North follows the minimap rim.
import { crearTeclas, lineaDeAyuda } from "../apps/plaza/teclas.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECCIONES_MUNDO, nombreDe, tituloDe } from "../packages/render/src/menu-secciones.ts";
import { puntoNorte } from "../packages/client/src/mapa.ts";
import { ACCIONES } from "../packages/client/src/mando.ts";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const cerca = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("only the map section is named Map in the menu", () => {
  for (const lang of ["es", "en"] as const) {
    const name = lang === "es" ? "Mapa" : "Map";
    assert.deepEqual(SECCIONES_MUNDO.filter(s => s[lang] === name).map(s => s.id), ["mapa"]);
    assert.equal(nombreDe("mapa", lang), name);
  }
  assert.equal(tituloDe("mapa"), "Mapa (M)");
});

test("live help, gamepad, phone and headset use the book's map name", t => {
  t.after(() => { fijarIdioma("en"); });
  const keys = crearTeclas(null);
  for (const lang of ["es", "en"] as const) {
    fijarIdioma(lang);
    const name = nombreDe("mapa", lang).toLowerCase();
    assert.ok(lineaDeAyuda(keys).includes(`M: ${name} ·`));
    assert.equal(ACCIONES.mapa.nombre, name);
  }
  assert.ok(keys.asignar("mapa", "KeyZ").ok);
  assert.match(lineaDeAyuda(keys), /Z: map ·/);
  assert.match(leer("apps/plaza/movil.ts"), /texto: nombreDe\("mapa"\)/, "the phone's tab takes the list's name");
  assert.match(leer("apps/plaza/xr-menu.ts"), /titulo: nombreDe\("mapa"\)/, "the VR panel takes the list's name");
});

test("north on the rim: up for a north-up map, swinging round as the map turns with the camera", () => {
  const c = 75, r = 73;
  let n = puntoNorte(0, c, r);
  cerca(n.x, c); cerca(n.y, c - r); // top centre
  n = puntoNorte(Math.PI / 2, c, r); // the camera looks west: north is on the right
  cerca(n.x, c + r); cerca(n.y, c);
  n = puntoNorte(Math.PI, c, r); // looking south: north is at the bottom
  cerca(n.x, c); cerca(n.y, c + r);
  n = puntoNorte(-Math.PI / 2, c, r); // looking east: north on the left
  cerca(n.x, c - r); cerca(n.y, c);
  for (const g of [0.3, -1.1, 2.4]) { const p = puntoNorte(g, c, r); cerca(Math.hypot(p.x - c, p.y - c), r, 1e-9); } // always on the rim
});

test("the minimap builds the north button (a compass that points north), draws the N of the wireframe, and the button's pressing re-centres (code shape)", () => {
  const f = leer("apps/plaza/mapa.ts") + leer("apps/plaza/mapa-mini.ts");
  assert.match(f, /id = "minimapa-norte"/);
  assert.match(f, /bNorte\.innerHTML = icono\("compass"/, "the house compass icon, its needle turned by the CSS variable --norte");
  assert.match(f, /setProperty\("--norte-x"/, "the rim position goes out as variables: the folded phone minimap shows the N there (mapa.css)");
  assert.match(f, /fillText\("N"/, "the compass of the wireframe carries its N");
  assert.match(f, /bNorte\.addEventListener\("click"/);
  assert.match(f, /function recentrarMini\(\)[^}]*ponerZoom\(ZOOM_INICIAL\); ponerGiro\(false\)/, "pressing it: usual radius and north up");
  const movil = leer("apps/plaza/movil.css");
  assert.doesNotMatch(movil, /#minimapa \.norte \{ display: none/, "the N must stay visible on the folded phone minimap");
  assert.match(leer("apps/plaza/mapa.css"), /html\[data-aparato\^="movil"\] body #minimapa #minimapa-norte \{[^}]*position: absolute/, "beside the 62 px phone minimap, but there");
});

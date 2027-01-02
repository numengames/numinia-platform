// keymap v1 (#353) left three panels on their old letters: the sheet opened with I, the bag with R and People with L, while the
// table said C, I and Tab (measured in a browser, 2026-11-11). A panel made with crearDialogo listens to `tecla` only when it
// has no `accion`; with one, the key in effect (Yours or Default) wins. So: every panel names its action, and the labels the page
// ships before any script runs say the Default of that action.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { crearTeclas, nombreTecla } from "../apps/plaza/teclas.ts";

const PLAZA = new URL("../apps/plaza/", import.meta.url);
const fuentes = readdirSync(PLAZA).filter((f) => f.endsWith(".ts")).map((f) => ({ f, texto: readFileSync(new URL(f, PLAZA), "utf8") }));

test("every panel made with crearDialogo opens with an action of the keymap, never a fixed letter", () => {
  const t = crearTeclas(null);
  const llamadas = fuentes.flatMap(({ f, texto }) => [...texto.matchAll(/crearDialogo\(\{([^\n]*)/g)].map((m) => ({ f, linea: m[1] })));
  assert.ok(llamadas.length >= 6, `found ${llamadas.length} panels`);
  for (const { f, linea } of llamadas) {
    const accion = /accion: "([a-zA-Z]+)"/.exec(linea)?.[1];
    assert.ok(accion, `${f}: crearDialogo without accion: ${linea.slice(0, 80)}`);
    assert.ok(t.accion(accion!), `${f}: «${accion}» is not an action of teclas.ts`);
    const tecla = /tecla: "([A-Za-z0-9]+)"/.exec(linea)?.[1];
    if (tecla) assert.equal(tecla, t.principal(accion!), `${f}: its fallback key ${tecla} is not the Default of «${accion}»`);
  }
});

test("new panel shortcuts are opt-in and leave the character and build keys alone", () => {
  const keys = crearTeclas(null);
  for (const id of ["avatar", "combate", "editar", "bienes", "directos"]) {
    assert.equal(keys.accion(id)?.grupo, "Panels");
    assert.deepEqual(keys.efectivas(id), []);
    assert.equal(keys.asignar(id, "KeyC").ok, false);
    assert.ok(keys.asignar(id, "KeyZ").ok);
    assert.ok(keys.es({ code: "KeyZ" }, id));
    keys.limpiar(id);
  }
  assert.ok(keys.es({ code: "KeyC" }, "ficha"));
  assert.ok(keys.es({ code: "KeyB" }, "construir"));
});

test("the labels index.html shows before any script runs name the Default keys of the bag and the sheet", () => {
  const html = readFileSync(new URL("index.html", PLAZA), "utf8"), t = crearTeclas(null);
  const bolsa = nombreTecla(t.principal("bolsa")), ficha = nombreTecla(t.principal("ficha"));
  assert.match(html, new RegExp(`data-en="Bag \\(${bolsa}\\)" data-es="Mochila \\(${bolsa}\\)"`));
  // The HUD now builds its own title, with the current binding. The pre-script help still names both default keys.
  assert.match(html, new RegExp(`id="help" data-en="[^"]*${ficha}: character · ${bolsa}: bag[^"]*" data-es="[^"]*${ficha}: personaje · ${bolsa}: mochila`));
  assert.match(html, /<button id="hud-personaje-abrir" type="button"/);
  assert.match(readFileSync(new URL("hud-personaje.ts", PLAZA), "utf8"), /teclas\.etiqueta\("ficha"\)/);
});

test("no page text still names a key keymap v1 moved: «(R)» for the bag, «(C)» to build, «(I)» for the sheet", () => {
  for (const { f, texto } of fuentes) {
    for (const viejo of ["Bolsa (R)", "Reserva (R)", "construir (C)", "Tú (I)", "You (I)"]) assert.ok(!texto.includes(viejo), `${f} still says «${viejo}»`);
  }
});

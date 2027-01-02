// ux2-barra: the top bar's drop-down menus (apps/plaza/menu-logica.ts, pure): keys move between the shown entries and
// wrap, a menu with nothing to show hides its button, the camera button's state, the help line as rows of keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { crearTeclas, lineaDeAyuda } from "../apps/plaza/teclas.ts";
import { botonVisible, entradasVisibles, estadoCamara, filasDeAyuda, siguienteEntrada } from "../apps/plaza/menu-logica.ts";
import { codigo } from "./util/fuente.ts";

test("arrows walk the shown entries only, and wrap; Home/End jump; other keys are not the menu's", () => {
  const vis = entradasVisibles([false, true, false, false]); // entry 1 hidden (e.g. «Volver a la ciudad» in a world without a city)
  assert.deepEqual(vis, [0, 2, 3]);
  assert.equal(siguienteEntrada(vis, -1, "ArrowDown"), 0, "nothing focused yet: the first");
  assert.equal(siguienteEntrada(vis, 0, "ArrowDown"), 2, "skips the hidden one");
  assert.equal(siguienteEntrada(vis, 3, "ArrowDown"), 0, "wraps to the top");
  assert.equal(siguienteEntrada(vis, 0, "ArrowUp"), 3, "wraps to the bottom");
  assert.equal(siguienteEntrada(vis, -1, "ArrowUp"), 3);
  assert.equal(siguienteEntrada(vis, 2, "Home"), 0);
  assert.equal(siguienteEntrada(vis, 0, "End"), 3);
  assert.equal(siguienteEntrada(vis, 0, "Enter"), null, "Enter clicks the entry itself (the browser does)");
  assert.equal(siguienteEntrada([], 0, "ArrowDown"), null, "an empty menu moves nothing");
});

test("a menu with every entry hidden hides its button (no dead button in the bar)", () => {
  assert.equal(botonVisible([true, true, true]), false, "XR: foto, grabar and compartir all hidden → no «Cámara»");
  assert.equal(botonVisible([true, false, true]), true);
  assert.equal(botonVisible([]), false);
});

test("the camera button says what runs behind it: recording first, then sharing", () => {
  assert.equal(estadoCamara({ grabando: false, compartiendo: false }), null);
  assert.equal(estadoCamara({ grabando: true, compartiendo: true }), "grabando");
  assert.equal(estadoCamara({ grabando: false, compartiendo: true }), "compartiendo");
});

test("«Teclas y ayuda» reads the help line into rows; notes without a key stay; repeats go", () => {
  const filas = filasDeAyuda("WASD: andar · Mayús: correr ·  · P: cámara (foto, grabar, compartir pantalla) · Compartir pantalla: solo en ordenador · solo una nota · WASD: andar");
  assert.deepEqual(filas, [
    { tecla: "WASD", que: "andar" }, { tecla: "Mayús", que: "correr" }, { tecla: "P", que: "cámara (foto, grabar, compartir pantalla)" },
    { tecla: "Compartir pantalla", que: "solo en ordenador" }, { tecla: "", que: "solo una nota" },
  ]);
  assert.deepEqual(filasDeAyuda(""), []);
});

test("the live help assigns P only to the camera, follows the bag key and leaves recording unbound", t => {
  fijarIdioma("es"); t.after(() => { fijarIdioma("en"); });
  const keys = crearTeclas(null), filas = filasDeAyuda(lineaDeAyuda(keys));
  assert.deepEqual(filas.filter(f => f.tecla === "P"), [{ tecla: "P", que: "cámara" }]);
  assert.deepEqual(filas.filter(f => f.tecla === "I"), [{ tecla: "I", que: "mochila" }]);
  assert.deepEqual(keys.efectivas("grabar"), []);
  assert.ok(!filas.some(f => /grabar/.test(f.que)));
  assert.ok(keys.asignar("bolsa", "KeyZ").ok);
  assert.match(lineaDeAyuda(keys), /Z: mochila/);
  assert.doesNotMatch(lineaDeAyuda(keys), /I: mochila/);
  assert.ok(!/"KeyP"/.test(codigo("apps/plaza/pantalla.ts")), "compartir pantalla has no key of its own (P opens «Cámara»)");
  assert.ok(!/if \(!activo\) \{\s*if \(e\.code === "KeyP"/.test(codigo("apps/plaza/foto.ts")), "photo mode does not open on P by itself");
});

// gente-logica: who a person is now and the nearby list's rows and summary, run in node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { actual, porQuien, donde, filasCerca, resumenCerca, conectados, type ContextoGente } from "../apps/plaza/gente-logica.ts";

const contexto: ContextoGente = {
  gente: () => [{ quien: 3, nombre: "Ada", huella: "" }] as ReturnType<ContextoGente["gente"]>,
  mirada: { avatar: () => null, distancia: () => 5, actividad: () => null, nombre: (q) => (q === 9 ? "Lia" : null) },
  ia: () => null, amigos: () => [], ahora: () => 1000,
};

test("a person by entity and the one picked", () => {
  assert.equal(porQuien(contexto, 3)?.nombre, "Ada");
  assert.equal(porQuien(contexto, 9)?.nombre, "Lia");
  assert.equal(porQuien(contexto, 4), null);
  assert.equal(actual(contexto, null), null);
  assert.equal(actual(contexto, { quien: 9, clave: "n:lia" })?.nombre, "Lia");
  assert.equal(actual(contexto, { quien: null, clave: "n:nobody" }), null);
});

test("the nearby list: rows, where and summary", () => {
  assert.notEqual(donde(40), donde(41));
  assert.equal(donde(null), donde(undefined));
  const filas = filasCerca(contexto, conectados(contexto), new Set(), null, () => 5);
  assert.deepEqual(filas.map((f) => [f.clave, f.nombre, f.metros, f.rumbo]), [["3", "Ada", 5, ""]]);
  assert.match(resumenCerca(filas, { todos: 4, listados: 1 }), /Ada.*3/);
});

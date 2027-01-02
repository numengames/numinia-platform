// What pieces share so they do not import each other: a switch, the box of capsules, «is it an AI?» and the ground height.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encendida, verSi } from "../features/encendida.ts";
import * as funciones from "../features/funciones/feature.ts";
import { capsulasPuestas } from "../features/ganchos-capsulas.ts";
import { leerCapsulas } from "../features/capsulas/server.ts";
import { esIA } from "../packages/feature/src/es-ia.ts";
import * as avatar from "../features/avatar/feature.ts";
import { sueloDe, sueloDeClave } from "../features/suelo-mundo.ts";
import * as objetos from "../features/objetos/server.ts";

test("shared switch: on unless its entry says activa false; the old door still answers", () => {
  for (const v of [undefined, {}, { activa: true }, { activa: "no" }]) assert.equal(encendida(v), true);
  assert.equal(encendida({ activa: false }), false);
  assert.deepEqual(verSi([1, 2], { activa: false }), []);
  assert.deepEqual(verSi([1, 2], undefined), [1, 2]);
  assert.equal(funciones.encendida, encendida);
  assert.equal(funciones.verSi, verSi);
});

test("shared box check: says the same as the box reading its own file", () => {
  for (const crudo of [undefined, null, 3, "x", [1], {}, { activa: "si" }, { activa: false }, { activa: true }, { activa: true, porPersona: 9 }]) {
    assert.equal(capsulasPuestas(crudo), leerCapsulas(crudo)?.valor.activa === true, JSON.stringify(crudo));
  }
});

test("shared AI check: an identity starting «ia-»; the old door still answers", () => {
  assert.equal(esIA("ia-a_1"), true);
  for (const id of [undefined, "", "a_1", "g:ia-1"]) assert.equal(esIA(id), false, String(id));
  assert.equal(avatar.esIA, esIA);
});

test("shared ground height: base first, then nature, else flat, and its key reads back; the old door still answers", () => {
  assert.match(sueloDe({}, {}).clave, /^b\d+$/);
  assert.match(sueloDe({ activa: false }, {}).clave, /^n/);
  assert.equal(sueloDe(undefined, undefined).altura(5, 5), 0);
  const s = sueloDe(undefined, { semilla: 9 });
  assert.equal(sueloDeClave(s.clave)!.altura(30, 40), s.altura(30, 40));
  assert.equal(objetos.sueloDe, sueloDe);
  assert.equal(objetos.sueloDeClave, sueloDeClave);
});

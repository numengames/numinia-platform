// The book's Adventures list with the server's catalogue (misiones@16): each offered adventure shows its real title and
// step count, the giver's single mark gives way to its rows, filters and the duration filter use those counts, and an
// accepted adventure leaves the offers (it is in the book now, never twice).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { consultarLista, inicioLista } from "../apps/plaza/lista-mundo-estado.ts";
import type { AventuraVista } from "../apps/plaza/libro-logica.ts";
import { criteriosAventuras, portadas } from "../apps/plaza/libro-aventuras-lista.ts";

function propia(id: string, total: number, hecha = false): AventuraVista {
  return { id, titulo: id, descripcion: "", estado: hecha ? "hecha" : "activa", seguida: false, hechos: hecha ? total : 0, total,
    pasos: [{ n: 0, texto: "Paso", estado: hecha ? "hecho" : "ahora", donde: "", falta: 0 }], recompensas: [], evaluacion: false };
}
const alma = { id: "alma", nombre: "Alma", descripcion: "" }, teo = { id: "teo", nombre: "Teo", descripcion: "" }, sin = { id: "sin", nombre: "Sin filas", descripcion: "" };
const CAT = [{ mision: "primeros", titulo: "Primeros pasos", pasos: 3, pnj: "alma" }, { mision: "manos", titulo: "Manos a la obra", pasos: 1, pnj: "teo" }];
const vacio = { activas: [], hechas: [], camino: { hechos: 0, total: 0 } };

test("catalogue rows replace the giver's mark with the real title and step count; a giver without rows keeps its mark", () => {
  fijarIdioma("es");
  const filas = portadas(vacio, [alma, teo, sin], null, CAT);
  assert.deepEqual(filas.map((f) => f.id), ["primeros", "manos", "pnj:sin"]);
  assert.deepEqual(filas.map((f) => f.titulo), ["Primeros pasos", "Manos a la obra", "Sin filas"]);
  assert.deepEqual(filas.map((f) => ("total" in f ? f.total : undefined)), [3, 1, undefined], "the mark has no length: never guessed");
  assert.deepEqual(portadas(vacio, [alma, teo], null, []).map((f) => f.id), ["pnj:alma", "pnj:teo"], "no catalogue (older server): the old marks only");
});

test("accepting: an adventure already in the book is not offered again", () => {
  fijarIdioma("es");
  const libro = { ...vacio, activas: [propia("primeros", 3)] };
  const filas = portadas(libro, [alma, teo], null, CAT);
  assert.deepEqual(filas.map((f) => f.id), ["primeros", "manos"]);
  assert.equal(filas[0].estado, "activa", "the one in the book is the book's, not an offer");
  assert.equal(portadas({ ...vacio, hechas: [propia("primeros", 3, true)] }, [alma], null, CAT).filter((f) => f.id === "primeros").length, 1);
});

test("filtering and duration over catalogue rows", () => {
  fijarIdioma("es");
  const filas = portadas({ ...vacio, activas: [propia("Mar", 2)] }, [alma, teo], null, CAT);
  const e = inicioLista("lista");
  const ids = () => consultarLista(filas, criteriosAventuras, e).visibles.map((x) => x.id);
  e.filtros.set(1, "3 o más pasos");
  assert.deepEqual(ids(), ["primeros"]);
  e.filtros.set(1, "1 o 2 pasos");
  assert.deepEqual(ids().sort(), ["Mar", "manos"]);
  e.filtros.clear(); e.filtros.set(0, "Por aceptar");
  assert.deepEqual(ids().sort(), ["manos", "primeros"]);
  e.filtros.clear(); e.buscar = "manos obra";
  assert.deepEqual(ids(), ["manos"]);
});

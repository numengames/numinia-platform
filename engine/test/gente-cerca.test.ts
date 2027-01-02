import { test } from "node:test";
import assert from "node:assert/strict";
import { cambiarIdioma } from "../packages/feature/src/idioma.ts";
import { consultarLista, inicioLista } from "../apps/plaza/lista-mundo-estado.ts";
import { criteriosGente, relacionGente } from "../apps/plaza/gente-cerca.ts";

test("Nearby people: distance is numeric, stable on ties and unknown is not zero", () => {
  cambiarIdioma("es");
  const datos = [null, 11, 2, 0, 2].map((metros, i) => ({ nombre: String(i), metros, relacion: relacionGente(false, false) }));
  const e = inicioLista("lista");
  const r = consultarLista(datos, criteriosGente, e);
  assert.deepEqual(r.visibles.map(p => p.nombre), ["3", "2", "4", "1", "0"]);
  assert.equal(r.texto, "5 de 5");
  assert.equal(criteriosGente.ordenes[0].nombre, "Más cerca");
});

test("Nearby people: intersect relationship and range with accent-insensitive search and count only matches", () => {
  cambiarIdioma("es");
  const datos = [
    { nombre: "Río azul", metros: 10, relacion: relacionGente(false, true) },
    { nombre: "Río verde", metros: 11, relacion: relacionGente(false, true) },
    { nombre: "Río rojo", metros: 1, relacion: relacionGente(false, false) },
    { nombre: "Nube", metros: null, relacion: relacionGente(true, true) },
  ];
  assert.deepEqual(datos.map(p => p.relacion), ["Amistad", "Amistad", "Visitante", "Asistente"]);
  const e = inicioLista("lista");
  e.buscar = "RIO";
  e.filtros.set(0, "Amistad"); e.filtros.set(1, "Hasta 10 m");
  const r = consultarLista(datos, criteriosGente, e);
  assert.deepEqual(r.visibles, [datos[0]]); assert.equal(r.texto, "1 de 4");
  e.filtros.set(1, "Más de 10 m"); e.buscar = "verde rio";
  assert.deepEqual(consultarLista(datos, criteriosGente, e).visibles, [datos[1]]);
  e.filtros.clear(); e.filtros.set(1, "Sin distancia"); e.buscar = "asistente";
  assert.deepEqual(consultarLista(datos, criteriosGente, e).visibles, [datos[3]]);
});

test("Nearby people: name and relationship sort both ways, with translated column headings", () => {
  cambiarIdioma("en");
  const datos = [
    { nombre: "Zeta", metros: 1, relacion: relacionGente(false, true) },
    { nombre: "Ámbar", metros: 2, relacion: relacionGente(false, false) },
  ];
  const e = inicioLista("lista"); e.orden = 1;
  assert.deepEqual(consultarLista(datos, criteriosGente, e).visibles, [...datos].reverse());
  e.orden = 2; e.inverso = true;
  assert.deepEqual(consultarLista(datos, criteriosGente, e).visibles, [...datos].reverse());
  assert.deepEqual(criteriosGente.ordenes.map(o => o.columna ?? o.nombre), ["Distance", "Name", "Relationship"]);
  cambiarIdioma("es");
  assert.deepEqual(criteriosGente.grupos?.map(g => g.nombre), ["Relación", "Distancia"]);
});

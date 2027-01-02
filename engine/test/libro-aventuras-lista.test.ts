import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { consultarLista, inicioLista } from "../apps/plaza/lista-mundo-estado.ts";
import type { AventuraVista } from "../apps/plaza/libro-logica.ts";
import { criteriosAventuras, portadas } from "../apps/plaza/libro-aventuras-lista.ts";

function propia(titulo: string, hecha = false): AventuraVista {
  return { id: titulo, titulo, descripcion: "En el puerto", estado: hecha ? "hecha" : "activa", seguida: false,
    hechos: hecha ? 1 : 0, total: 1, pasos: [{ n: 0, texto: "Busca la brújula", estado: hecha ? "hecho" : "ahora", donde: "", falta: 0 }],
    recompensas: [], evaluacion: false };
}

test("Adventure covers: search across steps and title, keep completed adventures in Yours", () => {
  fijarIdioma("es");
  const guia = { id: "guia", nombre: "Guía del río", descripcion: "El muelle" };
  const oferta = { pnj: guia.id, nombre: guia.nombre, oferta: { mision: "mar", titulo: "El mar", resumen: "Marea", objetivos: ["Nadar"], premios: "" } };
  const libro = { activas: [propia("Ruta")], hechas: [propia("Ámbar", true)], camino: { hechos: 1, total: 2 } };
  const filas = portadas(libro, [guia, { ...guia, id: "dos", nombre: "Sur" }], oferta);
  const e = inicioLista("cuadricula");
  const buscar = () => consultarLista(filas, criteriosAventuras, e);
  assert.deepEqual(buscar().visibles.map(a => a.titulo), ["Ruta", "El mar", "Sur", "Ámbar"]);
  e.buscar = "BRUJULA ambar";
  assert.equal(buscar().texto, "1 de 4");
  e.buscar = "nadar rio";
  assert.equal(buscar().visibles[0]?.id, "mar");
  e.tuyas = true;
  assert.equal(buscar().texto, "0 de 4");
  e.buscar = ""; e.orden = 1;
  assert.deepEqual(buscar().visibles.map(a => a.id), ["Ámbar", "Ruta"]);
  assert.equal(portadas({ ...libro, activas: [propia("mar")] }, [guia], oferta).length, 2);
});

test("Adventure duration uses step counts, never guesses a length for a preview", () => {
  fijarIdioma("es");
  const filas = portadas({ activas: [{ ...propia("Mar"), total: 3 }, { ...propia("Sol"), total: 2 }],
    hechas: [{ ...propia("Luna", true), total: 4 }], camino: { hechos: 4, total: 9 } },
    [{ id: "uno", nombre: "Guía", descripcion: "" }], null);
  const e = inicioLista("lista");
  const ids = () => consultarLista(filas, criteriosAventuras, e).visibles.map(x => x.id);
  e.filtros.set(1, "3 o más pasos");
  assert.deepEqual(ids(), ["Mar", "Luna"]);
  e.filtros.set(0, "En curso");
  assert.deepEqual(ids(), ["Mar"]);
  e.filtros.set(1, "1 o 2 pasos");
  assert.deepEqual(ids(), ["Sol"]);
  e.filtros.clear(); e.orden = 2;
  assert.deepEqual(ids(), ["Sol", "Mar", "Luna", "pnj:uno"]);
  fijarIdioma("en"); e.filtros.set(0, "Not accepted");
  assert.deepEqual(ids(), ["pnj:uno"]);
});

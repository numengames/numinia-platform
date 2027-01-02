import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { consultarLista, inicioLista } from "../apps/plaza/lista-mundo-estado.ts";
import { filasDeObjetos } from "../apps/plaza/objetos-mundo.ts";
import { biblioteca, colocados, describirModelo } from "../apps/plaza/constructor-listas.ts";
import modelos from "../features/objetos/biblioteca.json" with { type: "json" };
import { codigo } from "./util/fuente.ts";

fijarIdioma("es");
test("Library: catalogue order, accent-free search, type and use intersect; no ownership", () => {
  const datos = modelos.modelos.map(describirModelo);
  const e = inicioLista(biblioteca.vistaInicial);
  assert.equal(e.vista, "cuadricula"); assert.ok(!("tuyas" in biblioteca));
  const consultar = () => consultarLista(datos, biblioteca, e);
  assert.deepEqual(consultar().visibles.slice(0, 3).map(m => m.id), ["altavoz", "baculo", "bloque"]);
  assert.equal(consultar().texto, "15 de 15");
  e.buscar = "sesion BACULO"; assert.equal(consultar().texto, "1 de 15");
  e.buscar = ""; e.filtros.set(0, "Personaje"); e.filtros.set(1, "Escenario");
  assert.equal(consultar().texto, "0 de 15");
  e.filtros.set(1, "Personajes"); assert.equal(consultar().texto, "9 de 15");
  e.filtros.clear(); e.orden = 1; e.inverso = true;
  assert.equal(consultar().visibles[0].tipo, "Terreno");
  assert.equal(describirModelo({ id: "otra", nombre: "Otra", modelo: "" }).tipo, "Modelo");
});

test("Placed: all rows even beyond the former cut, piece filter, id, type, state and sort direction", () => {
  const datos = filasDeObjetos([{ id: "a1", nombre: "Árbol", enlace: "https://example.org", fijado: true },
    { id: "b", nombre: "Cartel", tipo: "imagen", oculto: true }, ...Array.from({ length: 121 }, (_, i) => ({ id: `x${i}` }))]);
  const e = inicioLista(colocados.vistaInicial);
  assert.equal(e.vista, "lista"); assert.ok(!("tuyas" in colocados));
  const consultar = () => consultarLista(datos, colocados, e);
  assert.equal(consultar().visibles.length, 123); assert.equal(consultar().visibles[0].id, "a1");
  e.buscar = "arbol A1 anclado"; assert.equal(consultar().texto, "1 de 123");
  e.buscar = ""; e.filtros.set(1, "Con pieza"); assert.equal(consultar().visibles[0].id, "a1");
  e.filtros.set(0, "Imagen"); assert.equal(consultar().texto, "0 de 123");
  e.filtros.delete(1); e.buscar = "oculto"; assert.equal(consultar().texto, "1 de 123");
  e.filtros.clear(); e.buscar = ""; e.orden = 1; assert.equal(consultar().visibles[0].id, "b");
  e.inverso = true; assert.equal(consultar().visibles.at(-1)?.id, "b");
});

test("Changing language updates the controls and the placed part labels", () => {
  try {
    fijarIdioma("en");
    const [f] = filasDeObjetos([{ id: "a", enlace: "https://example.org" }]);
    assert.deepEqual(f.piezas, ["link"]);
    assert.equal(colocados.ordenes[0].columna, "Name");
    assert.equal(biblioteca.grupos[1].nombre, "Use");
    assert.equal(describirModelo(modelos.modelos.find(m => m.id === "farolillo")!).tipo, "Light");
  } finally { fijarIdioma("es"); }
});

test("Builder: both lists use the shared window instead of the drawer searches", () => {
  const src = readFileSync("apps/plaza/constructor-ventanas.ts", "utf8");
  assert.doesNotMatch(codigo("apps/plaza/constructor.ts") + codigo("apps/plaza/constructor-ventanas.ts"), /buscar-biblioteca|buscar-objetos|objetos-solo-pieza/);
  assert.match(src, /crearListaMundo/);
});

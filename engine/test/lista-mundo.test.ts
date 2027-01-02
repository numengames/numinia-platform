import { test } from "node:test";
import assert from "node:assert/strict";
import { inicioLista, consultarLista, type Criterios } from "../apps/plaza/lista-mundo-estado.ts";

const datos = ["Música del sur", "Pesca sur", "Musica del norte", "Música sur"];
const criterios: Criterios<string> = {
  texto: x => x,
  ordenes: [{ nombre: "Longitud", comparar: (a, b) => a.length - b.length }],
};

test("world list: all words, independent of order, case and accents; stable source and count", () => {
  const estado = { ...inicioLista("lista"), buscar: "  SUR  músic " };
  const r = consultarLista(datos, criterios, estado);
  assert.deepEqual(r.visibles, ["Música sur", "Música del sur"]);
  assert.equal(r.texto, "2 de 4");
  assert.equal(datos[0], "Música del sur");
});
test("world list: intersect groups, including multi-valued rows, with own items and reverse order", () => {
  const c: Criterios<string> = {
    ...criterios, tuyas: x => x.startsWith("M"),
    grupos: [{ nombre: "Zona", valores: x => x.split(" ") }, { nombre: "Tipo", valores: () => "sitio" }],
    resumen: xs => `Sur ${xs.filter(x => x.endsWith("sur")).length}`,
  };
  const e = inicioLista("cuadricula");
  e.tuyas = e.inverso = true;
  e.filtros.set(0, "sur"); e.filtros.set(1, "sitio");
  const r = consultarLista(datos, c, e);
  assert.deepEqual(r.visibles, [datos[0], datos[3]]);
  assert.equal(r.texto, "2 de 4 · Sur 2");
  e.filtros.set(1, "otro");
  assert.equal(consultarLista(datos, c, e).texto, "0 de 4 · Sur 0");
  assert.equal(consultarLista([], criterios, inicioLista("lista"), "en").texto, "0 of 0");
  assert.equal(inicioLista("lista").filtros.size, 0);
});

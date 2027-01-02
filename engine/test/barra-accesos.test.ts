import test from "node:test";
import assert from "node:assert/strict";
import { accesos, ORDEN_INICIAL } from "../apps/plaza/barra-accesos.ts";
import { anclar, girar, leerCintas, mover, nuevaCinta, porDefectoCintas } from "../apps/plaza/barra-cintas.ts";
import { inicial, porDefecto } from "../apps/plaza/barra-huecos.ts";
import { entradaValida } from "../features/inventario/barra.ts";

test("an untouched desktop bar starts with the ten accesses, Interact first; the rest goes to the second row", () => {
  const acts = [{ feature: "gestos", id: "saludar", label: "Wave", run() {} }];
  const h = inicial(acts, 10, false);
  assert.equal(h.length, 20);
  assert.deepEqual(h.slice(0, 10), ORDEN_INICIAL.map((id) => `a:${id}`));
  assert.equal(h[10], "a:saludar");
  assert.ok(h.every(entradaValida), "the server takes every entry");
  assert.deepEqual([...accesos().map((a) => a.id), "movimientos", "frases"].sort(), [...ORDEN_INICIAL].sort());
  assert.deepEqual(inicial(acts, 5, true), porDefecto(acts, 5, true), "a phone keeps its default");
});

test("arranged bars: odd stored text is the default; places are clamped; a bar keeps each access once and turns", () => {
  assert.deepEqual(leerCintas("nonsense"), porDefectoCintas());
  assert.deepEqual(leerCintas(null), porDefectoCintas());
  let c = nuevaCinta(porDefectoCintas(), "Mine");
  c = anclar(anclar(c, 0, "ir-mapa"), 0, "ir-mapa");
  c = girar(mover(c, 0, { x: 4, y: -1 }), 0);
  assert.deepEqual(c.principal, { x: 1, y: 0 });
  assert.deepEqual([c.extras[0].ids, c.extras[0].vertical], [["ir-mapa"], false]);
  assert.deepEqual(leerCintas(JSON.stringify(c)), c);
});

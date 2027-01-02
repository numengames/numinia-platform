// The settings window: its search crosses categories and the key table, and Tab stays inside it
// (apps/plaza/ajustes-busqueda.ts, apps/plaza/ajustes-foco.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { coincide, filtrarAccion, filtrarTeclas, normalizar } from "../apps/plaza/ajustes-busqueda.ts";
import { saltoDeTab } from "../apps/plaza/ajustes-foco.ts";

test("the search ignores accents and case, and wants every word typed", () => {
  assert.equal(normalizar("Gráficos Ñ"), "graficos n");
  assert.ok(coincide("graficos", "Resolución", "Gráficos"), "the category counts as the setting's own words");
  assert.ok(coincide("  VOZ volumen ", "Volumen de la voz"));
  assert.ok(!coincide("voz mapa", "Volumen de la voz"));
  assert.ok(coincide("   ", "anything"), "blank is no search");
  assert.ok(!coincide("x", null, undefined));
});

type Fila = { hidden: boolean; textContent: string; classList: { contains(c: string): boolean } };
const fila = (textContent: string, clase = ""): Fila => ({ hidden: false, textContent, classList: { contains: (c) => c === clase } });

test("the key table: a group heading stays only above a key that matches, the extras go while searching", () => {
  const filas = [fila("Paneles", "lb-grupo"), fila("Mapa M"), fila("Bolsa B"), fila("Moverse", "lb-grupo"), fila("Saltar Espacio")];
  const extras = [fila("Restablecer todo")];
  const tabla = { hidden: false, querySelectorAll: (s: string) => (s === "[data-fila]" ? filas : extras) };
  const el = tabla as unknown as HTMLElement;
  const ocultas = () => filas.map((f) => f.hidden);
  assert.equal(filtrarTeclas(el, "mapa"), 1);
  assert.deepEqual(ocultas(), [false, false, true, true, true]);
  assert.equal(extras[0].hidden, true);
  assert.equal(filtrarTeclas(el, "moverse"), 1, "the group's name finds its keys");
  assert.equal(filtrarTeclas(el, "nada de esto"), 0);
  assert.equal(tabla.hidden, true);
  assert.equal(filtrarTeclas(el, ""), 3);
  assert.deepEqual([...ocultas(), extras[0].hidden, tabla.hidden], [false, false, false, false, false, false, false], "clearing the search brings everything back");
});

test("an action row is found by its words or its category, and never shown when unavailable", () => {
  const row = { hidden: true, textContent: "Editar interfaz Mueve u oculta las barras y ventanas de tu pantalla." };
  for (const q of ["", "editar", "barras", "interfaz"]) assert.equal(filtrarAccion(row, q, true, "Interfaz"), true, q);
  assert.equal(filtrarAccion(row, "volumen", true, "Interfaz"), false);
  assert.equal(row.hidden, true);
  assert.equal(filtrarAccion(row, "editar", false, "Interfaz"), false, "a narrow screen has no frames to move");
});

test("Tab goes round inside the window and is left to the browser in the middle", () => {
  assert.equal(saltoDeTab(5, 4, false), 0);
  assert.equal(saltoDeTab(5, 0, true), 4);
  assert.equal(saltoDeTab(5, 2, false), null);
  assert.equal(saltoDeTab(5, 2, true), null);
  assert.equal(saltoDeTab(5, -1, false), null, "from the title the browser goes to the next control");
  assert.equal(saltoDeTab(5, -1, true), 4);
  assert.equal(saltoDeTab(0, -1, false), null);
});

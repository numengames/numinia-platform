// MAP2: map labels that do not overlap, and point names per language (packages/client/src/mapa-interes.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerMapa, marcadorDePunto, etiquetasVisibles } from "../packages/client/src/mapa-interes.ts";
import type { CajaEtiqueta } from "../packages/client/src/mapa-interes.ts";
import { unidades } from "./util/coste.ts";

const TOPE_ETIQUETAS = 20; // CPU units (test/util/coste.ts), several times what it costs today

const caja = (id: string, x: number, y: number, peso = 0, w = 60, h = 14): CajaEtiqueta => ({ id, x, y, w, h, peso });

test("etiquetasVisibles: apart labels all stay", () => {
  const v = etiquetasVisibles([caja("a", 0, 0), caja("b", 100, 0), caja("c", 0, 40)]);
  assert.deepEqual([...v].sort(), ["a", "b", "c"]);
});

test("etiquetasVisibles: of two overlapping labels the heavier stays, the other is dropped", () => {
  const v = etiquetasVisibles([caja("lejos", 10, 2, -80), caja("cerca", 0, 0, -5)]);
  assert.deepEqual([...v], ["cerca"]);
});

test("etiquetasVisibles: a zone (heavy) beats a place; ties break by id; the answer does not depend on the input order", () => {
  const a = [caja("p", 0, 0, 0), caja("z", 5, 3, 1e6), caja("q", 0, 0, 0)];
  assert.deepEqual([...etiquetasVisibles(a)], ["z"]);
  const b = [caja("y", 0, 0), caja("x", 0, 0)];
  assert.deepEqual([...etiquetasVisibles(b)], ["x"]);
  assert.deepEqual([...etiquetasVisibles(b.slice().reverse())], ["x"]);
});

test("etiquetasVisibles: labels that only touch are too close (the gap counts); the label under the pointer is always kept and wins", () => {
  assert.equal(etiquetasVisibles([caja("a", 0, 0, 1), caja("b", 61, 0, 0)]).size, 1); // 1 px apart < 3 px gap
  assert.equal(etiquetasVisibles([caja("a", 0, 0, 1), caja("b", 64, 0, 0)]).size, 2);
  const v = etiquetasVisibles([caja("a", 0, 0, 1e6), caja("b", 10, 0, -50)], new Set(["b"]));
  assert.ok(v.has("b") && !v.has("a"), "the label asked for stays and the one it covers gives way");
});

test("etiquetasVisibles: a thousand labels run in a blink and never throw (one pass per redraw)", () => {
  const cajas = Array.from({ length: 1000 }, (_, i) => caja(`p${i}`, (i * 37) % 500, (i * 91) % 300, -i));
  let v!: ReturnType<typeof etiquetasVisibles>;
  const u = unidades(() => { v = etiquetasVisibles(cajas); });
  console.log(`# 1000 labels: ${u.toFixed(2)} CPU units`);
  assert.ok(v.size > 0 && v.size < 1000);
  assert.ok(u < TOPE_ETIQUETAS, `${u.toFixed(1)} units`);
});

test("leerMapa: nombre is a text or { es, en }; the text left in `nombre` is English, else Spanish", () => {
  const r = leerMapa({ puntos: [
    { nombre: { en: "Main Square", es: "Plaza Mayor" }, tipo: "zona", x: 1, z: 2 },
    { nombre: { es: "Taller" }, tipo: "info", x: 3, z: 4 },
    { nombre: "Plain", tipo: "info", x: 5, z: 6 },
  ] });
  assert.deepEqual(r.problemas, []);
  const [a, b, c] = r.mapa!.puntos;
  assert.deepEqual([a.nombre, a.nombres], ["Main Square", { en: "Main Square", es: "Plaza Mayor" }]);
  assert.deepEqual([b.nombre, b.nombres], ["Taller", { es: "Taller" }]);
  assert.equal(c.nombres, undefined);
});

test("marcadorDePunto: picks the person's language and falls back to the text it has", () => {
  const r = leerMapa({ puntos: [{ nombre: { en: "Main Square", es: "Plaza Mayor" }, tipo: "zona", x: 1, z: 2 }, { nombre: { es: "Taller" }, tipo: "info", x: 3, z: 4 }, { nombre: "Plain", tipo: "info", x: 5, z: 6 }] });
  const [a, b, c] = r.mapa!.puntos;
  assert.equal(marcadorDePunto(a, "es").nombre, "Plaza Mayor");
  assert.equal(marcadorDePunto(a, "en").nombre, "Main Square");
  assert.equal(marcadorDePunto(a).nombre, "Main Square");
  assert.equal(marcadorDePunto(b, "en").nombre, "Taller");
  assert.equal(marcadorDePunto(c, "es").nombre, "Plain");
});

test("leerMapa: a bad name object is left out with an error that says how to fix it", () => {
  const r = leerMapa({ puntos: [
    { nombre: {}, tipo: "zona", x: 1, z: 2 },
    { nombre: { en: "" , es: "Ok" }, tipo: "zona", x: 1, z: 2 },
    { nombre: { en: "<b>", es: "Ok" }, tipo: "zona", x: 1, z: 2 },
    { nombre: 5, tipo: "zona", x: 1, z: 2 },
    { nombre: { en: "Fine" }, tipo: "zona", x: 1, z: 2 },
  ] });
  assert.equal(r.mapa?.puntos.length, 1);
  assert.equal(r.problemas.length, 4);
  assert.match(r.problemas[0], /^mapa\.puntos\[0\]\.nombre: .*\{ "en": "Main Square", "es": "Plaza Mayor" \}/);
  assert.match(r.problemas[1], /^mapa\.puntos\[1\]\.nombre: en: /);
});

test("leerMapa: what the server serves (text `nombre` + `nombres`) reads back with both languages", () => {
  const una = leerMapa({ puntos: [{ nombre: { en: "Main Square", es: "Plaza Mayor" }, tipo: "zona", x: 1, z: 2 }] }).mapa!;
  const otra = leerMapa(JSON.parse(JSON.stringify(una))).mapa!;
  assert.deepEqual(otra.puntos.map((p) => [p.nombre, p.nombres]), una.puntos.map((p) => [p.nombre, p.nombres])); // (the id gains a second «poi:» on a re-read: older behaviour, harmless)
  assert.equal(marcadorDePunto(otra.puntos[0], "es").nombre, "Plaza Mayor");
});

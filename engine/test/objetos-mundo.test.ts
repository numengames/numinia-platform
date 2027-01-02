// MIS-241: «Objetos del mundo» in the builder — the list, the search, where a press takes you (apps/plaza/objetos-mundo.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
fijarIdioma("es"); // Spanish text asserted below
import { readFileSync } from "node:fs";
import { encuadreDe, filasDeObjetos, firmaDeLista, frase, piezasDe, sitioJunto, yaJunto } from "../apps/plaza/objetos-mundo.ts";
import { colocados } from "../apps/plaza/constructor-listas.ts";
import { consultarLista, inicioLista } from "../apps/plaza/lista-mundo-estado.ts";
import type { ObjetoMundo } from "../apps/plaza/objetos-mundo.ts";
import { codigo } from "./util/fuente.ts";

const o = (id: string, extra: Record<string, unknown> = {}): ObjetoMundo => ({ id, x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1, tipo: "modelo", ...extra });
const mundo = {
  disparadores: [
    { id: "d1", nombre: "Botón de la puerta", tipo: "tocar", x: 10, z: 10, receptores: [{ accion: "muestra", objeto: "Puerta" }] },
    { id: "d2", nombre: "Timbre", tipo: "tocar", x: 3, z: 3, receptores: [{ accion: "suena" }, { accion: "mueve", objeto: "x" }] },
  ],
  cerraduras: [{ nombre: "Candado", metodo: "codigo", abierta: false, x: 3, z: 3 }],
  contadores: [{ nombre: "Visitas", tipo: "contador_simple", valor: 4, x: 3, z: 3 }],
};

test("the rows: named things A→Z without accents, then the unnamed decor; the kind and the state in words", () => {
  const filas = filasDeObjetos([o("c", { nombre: "Árbol" }), o("z"), o("a", { nombre: "Banco", fijado: true }), o("b", { tipo: "sonido", nombre: "Cascada", oculto: true }), o("y", { tipo: "imagen" })]);
  assert.deepEqual(filas.map((f) => f.nombre), ["Árbol", "Banco", "Cascada", "(decorado)", "(decorado)"]);
  assert.deepEqual(filas.slice(3).map((f) => f.id), ["y", "z"], "unnamed: by kind («Imagen» < «Modelo»), then id");
  assert.equal(filas[1].fijado, true); assert.equal(filas[2].oculto, true);
  assert.equal(filas[2].tipo, "Zona de sonido"); assert.equal(filas[3].tipo, "Imagen");
});

test("«lleva pieza»: the cable at it, locks and counters beside it, the cables that show it, and a link", () => {
  assert.deepEqual(piezasDe(o("t", { nombre: "Mesa", x: 3, z: 3 }), mundo), ["1 cable", "cerradura", "contador"]);
  assert.deepEqual(piezasDe(o("p", { nombre: "Puerta", x: 50, z: 50 }), mundo), ["lo activa 1 cable"]);
  assert.deepEqual(piezasDe(o("e", { enlace: "https://numinia.com" }), mundo), ["enlace"]);
  assert.deepEqual(piezasDe(o("n", { x: 50, z: 50 }), mundo), [], "a plain thing carries nothing");
  assert.deepEqual(piezasDe(o("n"), undefined), [], "without the world's wires: nothing, no crash");
  assert.deepEqual(piezasDe(o("c", { x: 3, z: 3 }), { ...mundo, disparadores: [mundo.disparadores[1], { ...mundo.disparadores[1], id: "d3" }] }).slice(0, 1), ["2 cables"]);
});

test("the search: name, kind or id, no accents, no case; «con pieza» keeps only the wired ones", () => {
  const filas = filasDeObjetos([o("a1", { nombre: "Árbol grande" }), o("a2", { nombre: "Banco", x: 3, z: 3 }), o("a3", { tipo: "sonido", nombre: "Cascada" }), o("a4", { enlace: "https://x.es" })], mundo);
  const filtrarObjetos = (datos: typeof filas, buscar: string, pieza = false) => {
    const e = inicioLista(colocados.vistaInicial); e.buscar = buscar;
    if (pieza) e.filtros.set(1, "Con pieza");
    return consultarLista(datos, colocados, e).visibles;
  };
  assert.equal(filtrarObjetos(filas, "").length, 4);
  assert.deepEqual(filtrarObjetos(filas, "ARBOL").map((f) => f.id), ["a1"]);
  assert.deepEqual(filtrarObjetos(filas, "zona de sonido").map((f) => f.id), ["a3"], "by kind");
  assert.deepEqual(filtrarObjetos(filas, "a4").map((f) => f.id), ["a4"], "by id");
  assert.deepEqual(filtrarObjetos(filas, "", true).map((f) => f.id).sort(), ["a2", "a4"]);
  assert.deepEqual(filtrarObjetos(filas, "banco", true).map((f) => f.id), ["a2"]);
  assert.equal(filtrarObjetos(filas, "nada de eso").length, 0);
});

test("a long list scrolls in full; the signature only changes when the rows do", () => {
  const muchos = Array.from({ length: 150 }, (_, i) => o(`m${i}`, { nombre: `Cosa ${String(i).padStart(3, "0")}` }));
  const filas = filasDeObjetos(muchos);
  assert.equal(consultarLista(filas, colocados, inicioLista("lista")).visibles.length, muchos.length);
  const f1 = firmaDeLista(filas);
  assert.equal(firmaDeLista(filasDeObjetos(muchos.map((x) => ({ ...x, x: 7 })))), f1, "moving an object changes nothing the list shows");
  assert.notEqual(firmaDeLista(filasDeObjetos([...muchos, o("nuevo", { nombre: "Nuevo" })])), f1);
  assert.notEqual(firmaDeLista(filasDeObjetos(muchos.map((x, i) => (i === 0 ? { ...x, nombre: "Otro" } : x)))), f1, "a rename shows");
});

test("the shared count includes empty lists and zero matches", () => {
  const e = inicioLista("lista");
  assert.equal(consultarLista([], colocados, e).texto, "0 de 0");
  const filas = filasDeObjetos([o("uno"), o("dos")]);
  e.buscar = "uno"; assert.equal(consultarLista(filas, colocados, e).texto, "1 de 2");
  e.buscar = "zzz"; assert.equal(consultarLista(filas, colocados, e).texto, "0 de 2");
});

test("where a press takes you: beside the object on your side, never inside it; nothing to do when you are already there", () => {
  const mesa = o("m", { x: 20, z: -10, sx: 2, sz: 2 });
  assert.deepEqual(sitioJunto(mesa, { x: 20, z: 10 }), { x: 20, z: -7.5 }, "you are to its south (+z): 2.5 m on that side");
  assert.deepEqual(sitioJunto(mesa, { x: 0, z: -10 }), { x: 17.5, z: -10 }, "you are to the west");
  assert.deepEqual(sitioJunto(mesa, null), { x: 20, z: -7.5 }, "unknown: its south");
  assert.deepEqual(sitioJunto(mesa, { x: 20, z: -10 }), { x: 20, z: -7.5 }, "standing on it: its south, no NaN");
  const torre = o("t", { x: 0, z: 0, sx: 12, sz: 12 }), s = sitioJunto(torre, { x: 100, z: 0 });
  assert.deepEqual(s, { x: 7.5, z: 0 }, "a big one: its half-width (6) plus 1.5 m");
  assert.ok(Math.hypot(s.x, s.z) > 6, "outside its footprint");
  assert.equal(sitioJunto(o("g", { x: 0, z: 0, sx: 80, sz: 80 }), null).z, 11.5, "huge: at most 10 m of half-width + 1.5");
  assert.equal(yaJunto(mesa, { x: 20, z: -6 }), true);
  assert.equal(yaJunto(mesa, { x: 20, z: 10 }), false);
  assert.equal(yaJunto(mesa, null), false);
});

test("the camera frame fits the object; the words after a press", () => {
  assert.deepEqual(encuadreDe(o("a", { x: 5, y: 1, z: -2, sx: 2, sy: 4, sz: 1 })), { centro: { x: 5, y: 3, z: -2 }, radio: 6 });
  assert.equal(encuadreDe(o("b", { sx: 0.2, sy: 0.2, sz: 0.2 })).radio, 1.5, "a tiny thing: at least 1.5 m away");
  assert.match(frase("Mesa", "viaja"), /te llevo junto a él/); assert.match(frase("Mesa", "cerca"), /ya estás junto/);
  assert.match(frase("Mesa", "apagado"), /apagado/); assert.match(frase("Mesa", "sin-viaje"), /seleccionado/);
});

test("wired in: the drawer, the map's «Editar» (only for world objects) and the dock keep to the house rules", () => {
  const ventanas = readFileSync(new URL("../apps/plaza/constructor-ventanas.ts", import.meta.url), "utf8");
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  const mapa = readFileSync(new URL("../apps/plaza/mapa-detalle.ts", import.meta.url), "utf8");
  assert.match(ventanas, /id: "colocados"/, "the dock opens the shared list");
  assert.match(ventanas, /suscribir\(repintar\)\s*\{\s*return c\.escuchar/, "only follows changes while the list is open");
  assert.match(main, /idDeObjeto = \(marca: string\): string => \(marca\.startsWith\("c:objetos:"\)/, "only an objetos card is editable from the map");
  assert.match(main, /puedeEditar: \(donde\) =>/); assert.match(main, /alEditar: \(donde\) => constructorUI\.editar/);
  assert.match(mapa, /h\.puedeEditar\?\.\(e\) && h\.alEditar/, "no hook = no button");
  assert.doesNotMatch(codigo("apps/plaza/constructor.ts") + codigo("apps/plaza/constructor-ventanas.ts"), /innerHTML = [^;]*\bf\.(nombre|tipo)/, "names are set as text, never as HTML");
});

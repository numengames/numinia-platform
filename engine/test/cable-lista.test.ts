import { test } from "node:test";
import assert from "node:assert/strict";
import { criteriosCable, reglasCable } from "../apps/plaza/cable-controles.ts";
import { consultarLista, inicioLista, opciones } from "../apps/plaza/lista-mundo-estado.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import type { Disparador } from "../apps/plaza/cable.ts";

const paso = { accion: "da_paso", mision: "inicio" };
const base: Disparador = { id: "dos", nombre: "Explosión", tipo: "boton", cooldown: 0, unSoloUso: false,
  usos: 0, enEspera: false, agotado: false, receptores: [{ accion: "explota", x: 1, z: 2 }, paso, paso] };
const reglas: Disparador[] = [base,
  { ...base, id: "uno", nombre: "Alarma", tipo: "senal", senal: "aviso", activa: false, receptores: [{ accion: "suena", sonido: "campana" }] },
  { ...base, id: "tres", nombre: "Zona", tipo: "zona", bloqueada: true, receptores: [paso], alSalir: [{ accion: "muestra", objeto: "Cartel" }] }];

test("wire list: broken exit first in the filter, not in the world order; a mixed wire counts only once per family", () => {
  fijarIdioma("es");
  const datos = reglasCable(reglas, { objetos: [] }, "es");
  const estado = inicioLista("lista");
  const consulta = () => consultarLista(datos, criteriosCable, estado);
  assert.deepEqual(consulta().visibles.map(x => x.d.id), ["dos", "uno", "tres"]);
  assert.match(consulta().texto, /^3 de 3 · Aventura 2/);
  const valores = [...new Set(datos.flatMap(x => opciones(criteriosCable.grupos![0], x)))];
  assert.equal(valores[0], "Rotas");
  estado.filtros.set(0, "Aventura");
  assert.equal(consulta().visibles.length, 2);
  estado.filtros.set(0, "Efectos");
  estado.buscar = "AVANZA explosion boton";
  assert.equal(consulta().texto, "1 de 3 · Aventura 1");
  assert.deepEqual(consulta().visibles[0].acciones.map(x => x.verbo), ["Explota", "Avanza", "Avanza"]);
});

test("wire list: intersect all groups; search the signal and target without accents", () => {
  fijarIdioma("es");
  const datos = reglasCable(reglas, { objetos: [] }, "es");
  const e = inicioLista("lista");
  const ids = () => consultarLista(datos, criteriosCable, e).visibles.map(x => x.d.id);
  assert.deepEqual(criteriosCable.grupos?.map(g => g.nombre), ["Familia", "Origen", "Estado", "Protección"]);
  e.buscar = "senal aviso";
  e.filtros = new Map([[0, "Efectos"], [1, "Señal"], [2, "Apagada"], [3, "Sin candado"]]);
  assert.deepEqual(ids(), ["uno"]);
  e.filtros.set(2, "Encendida"); assert.deepEqual(ids(), []);
  e.buscar = "cartel";
  e.filtros = new Map([[0, "Rotas"], [3, "Con candado"]]); assert.deepEqual(ids(), ["tres"]);
});

test("wire list: sort by name or number of actions including exits; both directions and both languages", () => {
  fijarIdioma("en");
  const datos = reglasCable(reglas, {}, "en");
  const e = inicioLista("lista");
  const ids = () => consultarLista(datos, criteriosCable, e, "en").visibles.map(x => x.d.id);
  assert.deepEqual(criteriosCable.ordenes.map(o => o.nombre), ["Order", "Name", "Actions"]);
  e.orden = 1; assert.deepEqual(ids(), ["uno", "dos", "tres"]);
  e.orden = 2; assert.deepEqual(ids(), ["uno", "tres", "dos"]);
  e.inverso = true; assert.deepEqual(ids(), ["dos", "tres", "uno"]);
  e.orden = 0; assert.deepEqual(ids(), ["tres", "uno", "dos"]);
  e.filtros.set(1, "Zone"); assert.equal(consultarLista(datos, criteriosCable, e, "en").texto, "1 of 3 · Adventure 1");
});

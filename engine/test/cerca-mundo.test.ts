// A08-M6: «what is around me» in words. The pure list against what an AI's `mirar` perceives from the same spot: same things, same
// names, same distances; a direction relative to where you look; both languages. No model anywhere.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cambiarIdioma } from "../packages/feature/src/idioma.ts";
import { ALCANCE_M } from "../packages/agent/src/obra.ts";
import type { CardView } from "../packages/feature/src/index.ts";
import { CERCA_VISTA_M, alrededorDe, cosasCerca, metrosDichos, rumboDicho, type Alrededor } from "../apps/plaza/cerca-mundo.ts";
import { percepcionDe } from "../apps/plaza/ver-ia-logica.ts";

const cosas = [
  { feature: "misiones", key: "regadera", role: "objeto de misión", name: "Regadera", at: { x: 10, z: 30 } },
  { feature: "pnj", key: "alma", role: "persona", name: "Alma", at: { x: 11.26, z: 1 } },
  { feature: "pnj", key: "lejos", role: "persona", name: "Muy lejos", at: { x: 10, z: 200 } },
  { feature: "ia", key: "7", role: "persona", name: "Sin sitio" },
] as unknown as CardView[];
const aqui: Alrededor = { x: 10, z: 0, yaw: Math.PI, cosas, figuras: [], alcanzables: [{ feature: "pnj", key: "alma", prompt: "hablar con Alma" }] };

test("«what is around»: every placed thing within `mirar`'s reach, with its names and distances, nearest first", () => {
  assert.equal(CERCA_VISTA_M, ALCANCE_M);
  cambiarIdioma("es");
  const lista = cosasCerca(aqui);
  const { mirar } = percepcionDe({
    mundo: "m", ficha: null, yo: { id: 1, x: 10, y: 0, z: 0 }, figuras: [{ id: 2, x: 10, y: 0, z: 0 }], nombre: () => null, ia: (q) => (q === 2 ? { estado: "activa", puede: { construir: false }, atenta: false, tamano: "pequeno" } : null),
    cosas, alcanzables: () => aqui.alcanzables as never, objetos: new Map(), idModelo: () => "",
  }, 2, [])!;
  const deMirar = (mirar.datos.cosas as { clave: string; nombre: string; distancia: number }[]).map((c) => [c.clave, c.nombre, c.distancia]);
  assert.deepEqual(lista.map((c) => [c.clave, c.nombre, Number(c.metros.toFixed(1))]), deMirar);
  assert.deepEqual(lista.map((c) => [c.nombre, c.accion]), [["Alma", "hablar con Alma"], ["Regadera", null]]);
  assert.equal(metrosDichos(lista[0]!.metros), "1,6 m");
});

test("nothing around you before you are in, or while you still read the rules", () => {
  const s = { entity: 1, selfPosition: () => ({ x: 10, y: 0, z: 0 }), remotePositions: () => [], features: { cards: () => cosas, reachable: () => [] } };
  assert.equal(alrededorDe({ ...s, entity: -1 }, false, 0), null);
  assert.equal(alrededorDe(s, true, 0), null);
  assert.equal(alrededorDe(s, false, 0)!.cosas, cosas);
});

test("the direction is relative to where you look, in Spanish and English", () => {
  cambiarIdioma("es");
  assert.equal(rumboDicho(aqui, 10, 5), "delante"); // yaw = π looks to +z
  assert.equal(rumboDicho(aqui, 5, 0), "a la derecha");
  assert.equal(rumboDicho(aqui, 15, 0), "a la izquierda");
  assert.equal(rumboDicho(aqui, 10, -5), "detrás");
  assert.equal(rumboDicho({ x: 0, z: 0, yaw: 0 }, 0, -5), "delante");
  assert.equal(rumboDicho(aqui, 10, 0), "aquí mismo");
  cambiarIdioma("en");
  assert.equal(rumboDicho(aqui, 5, 5), "ahead to the right");
  assert.equal(metrosDichos(1.26), "1.3 m");
});

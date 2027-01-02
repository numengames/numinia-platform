// The rounded heights of generated terrains, pinned: they are computed in floating point (docs/DETERMINISM.md, the exception).
// Node only; tools/e2e-piernas/terreno-huella.mjs compares the same numbers with a browser page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { triangulosDeTerreno, type TerrenoMundo } from "../packages/sim/src/terreno-malla.ts";

/** FNV-1a 32 over the integers of the collision mesh (1/64 m): grid, rounded heights and border wall. */
function huella(tris: Int32Array): string {
  let h = 0x811c9dc5;
  for (const v of tris) for (let k = 0; k < 32; k += 8) h = Math.imul(h ^ ((v >>> k) & 255), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

const base = (semilla: number): TerrenoMundo => ({ semilla, tamano: 400, plaza: 12, estanque: false, base: true });
const nat = (semilla: number, tamano: number, plaza: number, estanque: boolean): TerrenoMundo => ({ semilla, tamano, plaza, estanque });
const FIJADAS: [string, TerrenoMundo, string][] = [
  ["base space, default seed", base(42), "d057bff5"],
  ["base space, seed 7", base(7), "e4de3d5d"],
  ["base space, seed 2147483647", base(2147483647), "1f8b9d1d"],
  ["nature with pond", nat(1234, 200, 12, true), "902b0bf5"],
  ["nature, large, no pond", nat(99, 400, 20, false), "47fbb861"],
  ["nature, small", nat(5, 100, 4, true), "5c2d5501"],
];

test("terrain: the rounded heights of each pinned world keep their fingerprint", () => {
  const sale = FIJADAS.map(([nombre, m]) => [nombre, huella(triangulosDeTerreno(m).tris)]);
  assert.deepEqual(sale, FIJADAS.map(([nombre, , h]) => [nombre, h]), "the walkable ground moved: if on purpose, pin the new values and say so in the change; if not, see docs/DETERMINISM.md");
});

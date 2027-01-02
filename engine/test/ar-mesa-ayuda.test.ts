// AR4 — the table help: what a capsule is and where it goes, said once per change (packages/render/src/piezas/mesa/ar-mesa-ayuda.ts).
// No DOM: the panel is only drawn when a document exists, the logic is plain strings and calls to `anunciar`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearAyudaMesa, fraseMesa } from "../packages/render/src/piezas/mesa/ar-mesa-ayuda.ts";

test("fraseMesa: name and destination, ES and EN, empty when nothing", () => {
  assert.equal(fraseMesa("estanque", false, false), "Pesca");
  assert.equal(fraseMesa("diana", false, false), "Dardos");
  assert.equal(fraseMesa("estanque", true, false), "Pesca. Lánzala al suelo");
  assert.equal(fraseMesa("diana", true, false), "Dardos. Lánzala a la pared");
  assert.equal(fraseMesa("estanque", true, true), "Fishing. Throw it at the floor");
  assert.equal(fraseMesa("diana", true, true), "Darts. Throw it at the wall");
  assert.equal(fraseMesa("diana", false, true), "Darts");
  assert.equal(fraseMesa(null, false, false), "");
  assert.equal(fraseMesa(null, true, true), "");
});

test("foco announces on change only, never per frame", () => {
  const dicho: string[] = [];
  const a = crearAyudaMesa(false, (s) => dicho.push(s));
  a.foco("estanque", false); a.foco("estanque", false); a.foco("estanque", false);
  assert.deepEqual(dicho, ["Pesca"]);
  a.foco("diana", false);
  assert.deepEqual(dicho, ["Pesca", "Dardos"]);
  a.foco(null, false); a.foco(null, false);
  assert.equal(dicho.length, 2);
  a.fin();
});

test("grabbing directly without pointing first says name and destination once", () => {
  const dicho: string[] = [];
  const a = crearAyudaMesa(false, (s) => dicho.push(s));
  a.foco("diana", true); a.foco("diana", true);
  assert.deepEqual(dicho, ["Dardos. Lánzala a la pared"]);
  a.fin();
});

test("pointing then grabbing repeats once with the destination", () => {
  const dicho: string[] = [];
  const a = crearAyudaMesa(true, (s) => dicho.push(s));
  a.foco("estanque", false); a.foco("estanque", true); a.foco("estanque", true);
  assert.deepEqual(dicho, ["Fishing", "Fishing. Throw it at the floor"]);
  a.foco("estanque", false); // released: the name again is a change
  assert.equal(dicho.length, 3);
  a.fin();
});

test("mensaje shows and announces free text once; same text is not repeated", () => {
  const dicho: string[] = [];
  const a = crearAyudaMesa(false, (s) => dicho.push(s));
  a.mensaje("Sin datos"); a.mensaje("Sin datos");
  assert.deepEqual(dicho, ["Sin datos"]);
  a.fin();
});

test("works without a DOM, fin is idempotent and stops announcing", () => {
  const dicho: string[] = [];
  const a = crearAyudaMesa(false, (s) => dicho.push(s));
  assert.ok(a.root);
  a.fin(); a.fin();
  a.foco("diana", false); a.mensaje("x");
  assert.equal(dicho.length, 0);
});

test("fraseMesa: the world capsule goes on a table or the floor", () => {
  assert.equal(fraseMesa("mundo", false, false), "Mundo");
  assert.equal(fraseMesa("mundo", true, false), "Mundo. Lánzala a una mesa o al suelo");
  assert.equal(fraseMesa("mundo", true, true), "World. Throw it at a table or the floor");
});

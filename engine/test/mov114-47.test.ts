// mov114 · 47: the surroundings answer the local player (rings on water and glowing paths, grass that springs back), bounded per
// tier and costing nothing at rest, on tier D or with «reduce motion». Real three.js objects in Node; no GPU, so nothing here
// says how it looks or how many milliseconds a device pays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { crearReactivo, ONDA, PASO_ONDA_M, TOPE_ONDAS } from "../packages/render/src/reactivo.ts";
import type { HReactivo } from "../packages/render/src/reactivo.ts";
import { crearEstelaHierba, HUELLAS_HIERBA, PASO_HUELLA_M, RADIO_HUELLA_M, VIDA_HUELLA_S } from "../packages/render/src/naturaleza/estela-hierba.ts";
import { crearCaminos } from "../packages/render/src/caminos.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";

const DT = 1 / 60, NIVELES: Nivel[] = ["A", "B", "C", "D"];

function escena(mas: Partial<HReactivo> = {}) {
  const padre = new THREE.Group(), yo = { x: 0, y: 0, z: 0 }, s = { nivel: "A" as Nivel, quieto: false, preguntas: 0 };
  const r = crearReactivo({
    padre, nivel: () => s.nivel, quieto: () => s.quieto, yo: () => yo,
    sim: () => { s.preguntas++; return undefined; },
    naturaleza: { estanque: null }, elementos: { aguaEn: () => undefined }, caminos: { sobre: () => null },
    ...mas,
  });
  const andar = (pasos: number, m = PASO_ONDA_M) => { for (let i = 0; i < pasos; i++) { yo.x += m; r.actualizar(DT); } };
  return { r, padre, yo, s, andar };
}

test("walking in water leaves rings in one instanced call, capped per tier, gone after their life", () => {
  for (const nivel of ["A", "B", "C"] as const) {
    const e = escena({ sim: () => 0.5 });
    e.s.nivel = nivel;
    e.andar(40);
    assert.deepEqual(e.r.estado(), { vivas: TOPE_ONDAS[nivel], dibujos: 1, tope: TOPE_ONDAS[nivel] }, nivel);
    assert.equal(e.padre.children.length, 1);
    assert.equal(e.r.ocupado(), true);
    for (let t = 0; t < ONDA.agua.vida + 0.1; t += 0.1) e.r.actualizar(0.1);
    assert.equal(e.r.ocupado(), false, "no frames asked for once they die");
    assert.equal(e.padre.children[0].visible, false, "and nothing drawn");
  }
});

test("standing still asks nothing and writes nothing; dry ground never makes the mesh", () => {
  const e = escena();
  e.andar(5);
  assert.equal(e.padre.children.length, 0, "no surface, no mesh");
  const antes = e.s.preguntas;
  for (let i = 0; i < 600; i++) e.r.actualizar(DT);
  assert.equal(e.s.preguntas, antes, "the surface is asked per step, not per frame");
  const w = escena({ sim: () => 0 });
  w.andar(3);
  for (let i = 0; i < 100; i++) w.r.actualizar(DT);
  const m = w.padre.children[0] as THREE.InstancedMesh, v = m.instanceMatrix.version;
  for (let i = 0; i < 100; i++) w.r.actualizar(DT);
  assert.equal(m.instanceMatrix.version, v, "no GPU upload at rest");
});

test("tier D, «reduce motion» and teleports leave nothing", () => {
  const d = escena({ sim: () => 0 });
  d.s.nivel = "D";
  d.andar(10);
  assert.equal(d.padre.children.length, 0);
  assert.equal(d.s.preguntas, 0);
  const q = escena({ sim: () => 0 });
  q.andar(4);
  q.s.quieto = true;
  q.andar(4);
  assert.deepEqual([q.r.estado().vivas, q.r.ocupado(), q.padre.children[0].visible], [0, false, false]);
  const t = escena({ sim: () => 0 });
  t.andar(4, 10);
  assert.equal(t.r.estado().vivas, 0);
});

test("energy rings take the path's colour, only with the feet at floor height; water wins over a path", () => {
  const e = escena({ caminos: { sobre: () => 0x7fe8ff } });
  e.yo.y = 3;
  e.andar(5);
  assert.equal(e.r.estado().vivas, 0, "upstairs: the paint is below");
  e.yo.y = 0;
  e.andar(2);
  assert.ok(e.r.estado().vivas > 0);
  const pond = escena({ naturaleza: { estanque: { x: 0, z: 0, radio: 50, nivel: 0.4 } }, caminos: { sobre: () => 0xff0000 } });
  pond.andar(2);
  const m = pond.padre.children[0] as THREE.InstancedMesh, p = new THREE.Matrix4();
  m.getMatrixAt(0, p);
  assert.ok(Math.abs(p.elements[13] - 0.43) < 1e-5, "on the pond's surface");
});

test("the painted paths answer only on the strip", () => {
  const c = crearCaminos({ padre: new THREE.Group(), nivel: () => "C", yo: () => null });
  assert.equal(c.sobre(5, 0), null, "no paths");
  c.aplicar({ caminos: "0,0,30,0", caminosColor: 0x7fe8ff });
  assert.equal(c.sobre(5, 0), 0x7fe8ff);
  assert.equal(c.sobre(5, 3), null);
});

test("grass: footprints shrink, spring back, stay within the 4 mover slots and are off on tier D or with no motion", () => {
  for (const nivel of NIVELES) {
    const e = crearEstelaHierba(), yo = { x: 0, y: 0, z: 0 };
    let n = 0;
    for (let i = 0; i < 40; i++) { yo.x += PASO_HUELLA_M; n = e.movers(yo, DT, nivel).length; }
    assert.equal(n, 1 + HUELLAS_HIERBA[nivel], nivel);
    assert.ok(n <= 4);
    const m = e.movers(yo, DT, nivel);
    assert.equal(m[0], yo, "the player first");
    for (const h of m.slice(1)) assert.ok(h.r! > 0 && h.r! < RADIO_HUELLA_M);
    assert.equal(e.ocupado(), nivel !== "D");
    for (let t = 0; t < VIDA_HUELLA_S + 0.1; t += 0.1) e.movers(yo, 0.1, nivel);
    assert.equal(e.ocupado(), false, "at rest: only the player");
    for (let i = 0; i < 5; i++) { yo.x += PASO_HUELLA_M; e.movers(yo, DT, nivel); }
    assert.equal(e.movers(yo, 0, nivel).length, 1, "«reduce motion»");
  }
});

test("limits.json publishes the two caps", () => {
  const limits = JSON.parse(readFileSync("limits.json", "utf8")).limits as { scope: string; key: string; value: number }[];
  for (const n of NIVELES) {
    assert.equal(limits.find((l) => l.key === "reactive_rings" && l.scope === n)?.value, TOPE_ONDAS[n], n);
    assert.equal(limits.find((l) => l.key === "reactive_grass_footprints" && l.scope === n)?.value, HUELLAS_HIERBA[n], n);
  }
});

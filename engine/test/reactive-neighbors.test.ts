import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearReactivoPerezoso } from "../packages/render/src/reactivo-cargador.ts";
import * as rings from "../packages/render/src/reactivo.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";
import { crearPersonas } from "../packages/render/src/vista/personas.ts";

type Feet = { id: number; x: number; z: number; y?: number; sinDatos?: boolean };
function scene(paths = true) {
  const parent = new THREE.Group(), me = { x: 0, z: 0 };
  const state = { tier: "A" as Nivel, reduced: false, on: true, loads: 0, probes: 0 };
  const effect = crearReactivoPerezoso({ padre: parent, activo: () => state.on, nivel: () => state.tier,
    quieto: () => state.reduced, yo: () => me, naturaleza: { estanque: null },
    elementos: { hayAgua: () => false, aguaEn: () => undefined },
    caminos: { hay: () => paths, sobre: () => paths ? 0xff0000 : null },
    sim: x => { state.probes++; return x > 0 ? 0.3 : undefined; },
  }, async () => { state.loads++; return rings; });
  const people = crearPersonas({ world: new THREE.Group(), camera: new THREE.PerspectiveCamera(), yo: () => me,
    cosas: () => [], cuerpoPropio: () => undefined, vrm: () => {},
    lienzo: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }) } });
  const frame = (list: Feet[], expected?: boolean) => {
    const changed = people.colocar(me, list, true);
    if (expected !== undefined) assert.equal(changed, expected);
    effect.sync(list, changed); effect.actualizar(1 / 60);
  };
  const mesh = () => parent.children[0] as THREE.InstancedMesh;
  return { state, effect, frame, mesh, me, parent };
}

test("two remote steps share one mesh at water and path height while the observer stands still", async () => {
  const e = scene(), a = { id: 1, x: 2, z: 0 }, b = { id: 2, x: -2, z: 0 };
  e.frame([a, b]); await Promise.resolve(); e.frame([a, b], false);
  a.z++; b.z++; e.frame([b, a]);
  assert.equal(e.mesh()?.count ?? 0, 2);
  assert.equal(e.parent.children.length, 1);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (let i = 0; i < 2; i++) {
    e.mesh().getMatrixAt(i, matrix); e.mesh().getColorAt(i, color);
    const water = matrix.elements[12] > 0;
    assert.ok(Math.abs(matrix.elements[13] - (water ? 0.33 : 0.08)) < 1e-5);
    assert.equal(matrix.elements[14], 1);
    assert.equal(color.b > 0, water);
  }
  e.effect.actualizar(2);
  const version = e.mesh().instanceMatrix.version, probes = e.state.probes;
  for (let i = 0; i < 600; i++) e.frame([a, b], false);
  assert.deepEqual([e.effect.ocupado(), e.mesh().visible, e.mesh().instanceMatrix.version - version, e.state.probes - probes], [false, false, 0, 0]);
});

test("a remote can wake the lazy water module from a dry observer; distant players cannot", async () => {
  const e = scene(false), a = { id: 1, x: 30, z: 0 };
  e.frame([a]); a.x--; e.frame([a]); assert.equal(e.state.loads, 0);
  a.x = 2; e.frame([a]); await Promise.resolve(); e.frame([a], false);
  a.x++; e.frame([a]); assert.equal(e.state.loads, 1); assert.ok(e.effect.ocupado());
});

test("the closest feet and the observer share the tier budget regardless of input order", async () => {
  for (const tier of ["A", "B", "C", "D"] as const) {
    const e = scene(), list = Array.from({ length: 20 }, (_, i) => ({ id: i, x: (i + 1) / 2, z: 0 }));
    e.state.tier = tier;
    e.frame(list.reverse()); await Promise.resolve(); e.frame(list, false);
    for (const p of list) p.z++;
    e.me.z++; e.frame(list.reverse(), true);
    const cap = rings.TOPE_ONDAS[tier];
    assert.equal(e.mesh()?.count ?? 0, cap);
    assert.equal(e.state.probes, cap);
    if (!cap) { assert.equal(e.state.loads, 0); continue; }
    const xs = [], m = new THREE.Matrix4();
    for (let i = 0; i < cap; i++) { e.mesh().getMatrixAt(i, m); xs.push(m.elements[12]); }
    assert.deepEqual(xs.sort((a, b) => a - b), Array.from({ length: cap }, (_, i) => i / 2));
    e.effect.actualizar(0.01); assert.equal(e.state.probes, cap, "no replay between placements");
  }
});

test("snapshot gaps, lost neighbors, teleports and suspension break step continuity", async () => {
  const e = scene(), p: Feet = { id: 1, x: 1, z: 0 };
  e.frame([p]); await Promise.resolve(); e.frame([p]);
  p.sinDatos = true; e.frame([p], true); p.x++; p.sinDatos = false; e.frame([p]);
  e.frame([]); p.x++; e.frame([p]);
  p.x += 4; e.frame([p]); p.id++; p.x++; e.frame([p]);
  p.y = 16; e.frame([p]); p.x++; e.frame([p]); p.y = 0; e.frame([p]);
  e.state.reduced = true; p.x++; e.frame([p]); e.state.reduced = false; e.frame([p]);
  assert.equal(e.state.probes, 0); assert.equal(e.effect.ocupado(), false);
  p.x += 0.4; e.frame([p]); assert.equal(e.state.probes, 0);
  p.x += 0.5; e.frame([p]); assert.equal(e.mesh().count, 1);
  e.state.on = false; e.frame([p]); assert.equal(e.parent.children.length, 0);
  e.state.on = true; p.x++; e.frame([p]); assert.equal(e.effect.ocupado(), false);
});

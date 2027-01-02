// AR6: where a thrown capsule lands. First contact of the arc with a bounded plane; one result per throw; no data → null.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { impactoMesa, puntoVuelo, cabeDisco, GRAVEDAD, TIEMPO_MAX } from "../packages/render/src/piezas/mesa/ar-mesa-vuelo.ts";
import type { PlanoAR, V3 } from "../packages/render/src/ar-planos.ts";

// Horizontal plane (normal +y) with a polygon given in (x,z) around `o`.
const horiz = (id: string, o: V3, poli: [number, number][]): PlanoAR => ({
  id, clase: "horizontal", certeza: "ninguna", confirmado: false, origen: o, normal: [0, 1, 0], altura: o[1],
  ancho: 1, largo: 1, area: 1, poligono: poli.map(([x, z]): V3 => [o[0] + x, o[1], o[2] + z]), ejes: { x: [1, 0, 0], z: [0, 0, 1] },
});
// Vertical wall at z = zw facing +z, from x∈[-2,2], height 0..2 (axes: x, and "z" axis = world y flipped to keep it simple).
const pared = (zw: number): PlanoAR => ({
  id: "pared", clase: "pared", certeza: "inferida", confirmado: false, origen: [0, 1, zw], normal: [0, 0, 1], altura: 1,
  ancho: 4, largo: 2, area: 8,
  poligono: [[-2, 0, zw], [2, 0, zw], [2, 2, zw], [-2, 2, zw]], ejes: { x: [1, 0, 0], z: [0, 1, 0] },
});
const cuad = (l: number): [number, number][] => [[-l, -l], [l, -l], [l, l], [-l, l]];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

test("puntoVuelo is a ballistic arc and clamps time to 2 s", () => {
  const p = puntoVuelo(v(0, 1, 0), v(1, 2, 0), 0.5);
  assert.ok(Math.abs(p.x - 0.5) < 1e-9);
  assert.ok(Math.abs(p.y - (1 + 1 - 0.5 * GRAVEDAD * 0.25)) < 1e-9);
  const tarde = puntoVuelo(v(0, 1, 0), v(1, 0, 0), 99);
  assert.ok(Math.abs(tarde.x - TIEMPO_MAX) < 1e-9);
});

test("a drop onto a table lands on the table, at the exact time", () => {
  const mesa = horiz("mesa", [0, 0.7, -1], cuad(0.5));
  const r = impactoMesa(v(0, 1.2, -1), v(0, 0, 0), [mesa]);
  assert.ok(r);
  assert.equal(r.plano.id, "mesa");
  assert.ok(Math.abs(r.tiempo - Math.sqrt((2 * 0.5) / GRAVEDAD)) < 1e-9);
  assert.ok(Math.abs(r.punto.y - 0.7) < 1e-9);
});

test("a wall met before the floor wins (first contact, not the last)", () => {
  const suelo = horiz("suelo", [0, 0, -2], cuad(5));
  const r = impactoMesa(v(0, 1.2, 0), v(0, 0.5, -4), [suelo, pared(-1)]);
  assert.ok(r);
  assert.equal(r.plano.id, "pared");
  assert.ok(Math.abs(r.punto.z + 1) < 1e-9);
  assert.ok(Math.abs(r.tiempo - 0.25) < 1e-9);
});

test("the plane's edge: just outside the polygon misses, falls on to the floor", () => {
  const mesa = horiz("mesa", [0, 0.7, -1], cuad(0.5));
  const suelo = horiz("suelo", [0, 0, -1], cuad(5));
  assert.equal(impactoMesa(v(0.52, 1.2, -1), v(0, 0, 0), [mesa])?.plano.id, undefined);
  assert.equal(impactoMesa(v(0.52, 1.2, -1), v(0, 0, 0), [mesa, suelo])?.plano.id, "suelo");
  assert.equal(impactoMesa(v(0.48, 1.2, -1), v(0, 0, 0), [mesa, suelo])?.plano.id, "mesa");
});

test("no data, an empty list, a manual mark, bad numbers or an arc that never arrives → null", () => {
  assert.equal(impactoMesa(v(0, 1, 0), v(0, 0, -1), []), null);
  const marca: PlanoAR = { ...horiz("m", [0, 0, 0], []), certeza: "manual" };
  assert.equal(impactoMesa(v(0, 1, 0), v(0, 0, 0), [marca]), null);
  assert.equal(impactoMesa(v(NaN, 1, 0), v(0, 0, 0), [horiz("s", [0, 0, 0], cuad(5))]), null);
  // floor 50 m below: not reached within 2 s
  assert.equal(impactoMesa(v(0, 1, 0), v(0, 0, 0), [horiz("s", [0, -50, 0], cuad(5))]), null);
  // going up and away from a plane behind
  assert.equal(impactoMesa(v(0, 1, 0), v(0, 0, 1), [pared(-1)]), null);
});

test("the result is a single, stable one per throw and does not read the inputs' later changes", () => {
  const suelo = horiz("suelo", [0, 0, 0], cuad(5));
  const p = v(0, 1, 0), s = v(1, 0, 0);
  const a = impactoMesa(p, s, [suelo]);
  p.set(9, 9, 9);
  const b = impactoMesa(v(0, 1, 0), v(1, 0, 0), [suelo]);
  assert.ok(a && b);
  assert.deepEqual(a.punto.toArray(), b.punto.toArray());
  assert.equal(a.tiempo, b.tiempo);
});

test("cabeDisco: centre, edge margin and concavity", () => {
  const mesa = horiz("mesa", [0, 0, 0], cuad(0.5));
  assert.equal(cabeDisco(v(0, 0, 0), mesa, 0.3), true);
  assert.equal(cabeDisco(v(0.3, 0, 0), mesa, 0.3), false); // 0.2 m from the edge
  assert.equal(cabeDisco(v(0.2, 0, 0), mesa, 0.3), true);  // exactly 0.3 m from the edge
  assert.equal(cabeDisco(v(0.7, 0, 0), mesa, 0.1), false); // outside
  assert.equal(cabeDisco(v(0, 0.2, 0), mesa, 0.1), false); // off the plane
  // L-shaped floor: a point near the inner corner has room of 0.5 only if the notch is far enough
  const ele = horiz("ele", [0, 0, 0], [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]]);
  assert.equal(cabeDisco(v(0.5, 0, 0.5), ele, 0.45), true);
  assert.equal(cabeDisco(v(0.8, 0, 0.8), ele, 0.3), false); // the notch corner (1,1) is 0.28 away
  assert.equal(cabeDisco(v(1.5, 0, 1.5), ele, 0.1), false); // inside the notch, off the polygon
  // a manual mark has no extent: nothing fits
  assert.equal(cabeDisco(v(0, 0, 0), { ...mesa, poligono: [], certeza: "manual" }, 0.05), false);
});

// AR5 — grabbing the table's capsules with a hand or a controller (packages/render/src/piezas/mesa/ar-mesa-manos.ts).
// No browser: simulated ManoAR. The point: one capsule at a time, never two holders, a release on the table is «devolver» and only a
// real flick is «lanzar», losing the hand never throws, a hand that was already closed never grabs, the other hand takes over cleanly.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { crearAgarreMesa } from "../packages/render/src/piezas/mesa/ar-mesa-manos.ts";
import type { ManoAR } from "../packages/render/src/ar.ts";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const piezas = (): Map<"estanque" | "diana", THREE.Vector3> => new Map([["estanque", V(0, 1, -0.5)], ["diana", V(0.3, 1, -0.5)]]);
/** a tracked hand: pinch point at p, palm 4 cm behind it. */
const mano = (lado: string, p: THREE.Vector3, cerrada: boolean): ManoAR => ({
  lado, mano: true, cerrada, grip: new THREE.Matrix4().makeTranslation(p.x, p.y, p.z + 0.08), pinza: p.clone(), palma: V(p.x, p.y, p.z + 0.04),
});
const mando = (lado: string, p: THREE.Vector3, cerrada: boolean): ManoAR => ({ lado, mano: false, cerrada, grip: new THREE.Matrix4().makeTranslation(p.x, p.y, p.z) });
const acciones = (e: { accion: string }[]) => e.map((x) => x.accion);

test("a pinch close to a capsule picks it; moving follows the hand; opening slowly on the table returns it", () => {
  const a = crearAgarreMesa(), p = piezas();
  assert.deepEqual(a.paso([mano("right", V(0, 1, -0.5), false)], 0, p), []);
  const c = a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  assert.deepEqual(acciones(c), ["coger"]);
  assert.equal(c[0].tipo, "estanque"); assert.equal(c[0].lado, "right");
  const m = a.paso([mano("right", V(0.01, 1, -0.5), true)], 32, p);
  assert.deepEqual(acciones(m), ["mover"]);
  assert.ok(Math.abs(m[0].pos.x - 0.01) < 1e-9);
  const d = a.paso([mano("right", V(0.01, 1, -0.5), false)], 48, p);
  assert.deepEqual(acciones(d), ["devolver"]);
  assert.ok(d[0].vel.length() < 0.5);
  assert.deepEqual(a.paso([mano("right", V(0.01, 1, -0.5), false)], 64, p), [], "nothing held, nothing said");
});

test("a pinch far from every capsule picks nothing; the nearest of two is the one", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("left", V(0, 1.5, -0.5), false)], 0, p);
  assert.deepEqual(a.paso([mano("left", V(0, 1.5, -0.5), true)], 16, p), []);
  const b = crearAgarreMesa();
  b.paso([mano("left", V(0.27, 1, -0.5), false)], 0, p);
  const c = b.paso([mano("left", V(0.27, 1, -0.5), true)], 16, p);
  assert.equal(c[0].tipo, "diana");
});

test("a hand that arrives already closed (a fist passing by) never grabs until it opens and closes again", () => {
  const a = crearAgarreMesa(), p = piezas();
  assert.deepEqual(a.paso([mano("right", V(0, 1, -0.5), true)], 0, p), []);
  assert.deepEqual(a.paso([mano("right", V(0, 1, -0.5), true)], 16, p), []);
  a.paso([mano("right", V(0, 1, -0.5), false)], 32, p);
  assert.deepEqual(acciones(a.paso([mano("right", V(0, 1, -0.5), true)], 48, p)), ["coger"]);
});

test("a controller grabs with its grip button, the same way", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mando("left", V(0.02, 1, -0.5), false)], 0, p);
  assert.deepEqual(acciones(a.paso([mando("left", V(0.02, 1, -0.5), true)], 16, p)), ["coger"]);
  assert.deepEqual(acciones(a.paso([mando("left", V(0.02, 1, -0.5), false)], 32, p)), ["devolver"]);
});

test("a flick on release is «lanzar» with the hand's velocity in m/s; a slow release is not", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  // 3 m/s toward -z, 16 ms per frame
  let z = -0.5, t = 16;
  for (let i = 0; i < 6; i++) { z -= 0.048; t += 16; a.paso([mano("right", V(0, 1, z), true)], t, p); }
  const e = a.paso([mano("right", V(0, 1, z - 0.048), false)], t + 16, p);
  assert.deepEqual(acciones(e), ["lanzar"]);
  assert.ok(e[0].vel.z < -2.5 && e[0].vel.z > -3.5, `vel.z ${e[0].vel.z}`);
  assert.ok(Math.abs(e[0].vel.x) < 1e-6);
});

test("the hand stops before opening: the old speed does not count (put down, not thrown)", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  let z = -0.5, t = 16;
  for (let i = 0; i < 4; i++) { z -= 0.048; t += 16; a.paso([mano("right", V(0, 1, z), true)], t, p); }
  for (let i = 0; i < 10; i++) { t += 16; a.paso([mano("right", V(0, 1, z), true)], t, p); }
  const e = a.paso([mano("right", V(0, 1, z), false)], t + 16, p);
  assert.deepEqual(acciones(e), ["devolver"]);
});

test("losing the hand never throws: after a short gap it returns the capsule where it was, with zero speed", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  let z = -0.5, t = 16;
  for (let i = 0; i < 6; i++) { z -= 0.048; t += 16; a.paso([mano("right", V(0, 1, z), true)], t, p); } // moving fast
  assert.deepEqual(a.paso([], t + 16, p), [], "a one-frame dropout is held");
  const e = a.paso([], t + 500, p);
  assert.deepEqual(acciones(e), ["devolver"]);
  assert.equal(e[0].vel.length(), 0);
  assert.ok(Math.abs(e[0].pos.z - z) < 1e-9);
  assert.deepEqual(a.paso([], t + 600, p), []);
});

test("the hand comes back inside the grace gap: still held, no event of loss", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  a.paso([], 32, p);
  assert.deepEqual(acciones(a.paso([mano("right", V(0, 1, -0.5), true)], 48, p)), ["mover"]);
});

test("handoff: the other hand closes on the held capsule → it is the holder now; the first hand opening is silent; never two", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false), mano("left", V(0.03, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true), mano("left", V(0.03, 1, -0.5), false)], 16, p);
  const t1 = a.paso([mano("right", V(0, 1, -0.5), true), mano("left", V(0.03, 1, -0.5), true)], 32, p);
  assert.deepEqual(acciones(t1), ["mover"]);
  assert.equal(t1[0].lado, "left");
  const t2 = a.paso([mano("right", V(0, 1, -0.5), false), mano("left", V(0.03, 1, -0.5), true)], 48, p);
  assert.deepEqual(acciones(t2), ["mover"]);
  assert.equal(t2[0].lado, "left");
  assert.deepEqual(acciones(a.paso([mano("right", V(0, 1, -0.5), false), mano("left", V(0.03, 1, -0.5), false)], 64, p)), ["devolver"]);
});

test("while one capsule is held the other hand cannot grab a second one", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false), mano("left", V(0.3, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true), mano("left", V(0.3, 1, -0.5), false)], 16, p);
  const e = a.paso([mano("right", V(0, 1, -0.5), true), mano("left", V(0.3, 1, -0.5), true)], 32, p);
  assert.deepEqual(acciones(e), ["mover"]);
  assert.equal(e[0].tipo, "estanque"); assert.equal(e[0].lado, "right");
});

test("cancelar() forgets everything without events; a closed hand must open before it grabs again", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  a.cancelar();
  assert.deepEqual(a.paso([mano("right", V(0, 1, -0.5), true)], 32, p), []);
  assert.deepEqual(a.paso([mano("right", V(0, 1, -0.5), false)], 48, p), [], "no ghost release");
});

test("the capsule disappearing from the map drops the grab silently; a clock that goes back resets the speed", () => {
  const a = crearAgarreMesa(), p = piezas();
  a.paso([mano("right", V(0, 1, -0.5), false)], 0, p);
  a.paso([mano("right", V(0, 1, -0.5), true)], 16, p);
  p.delete("estanque");
  assert.deepEqual(a.paso([mano("right", V(0, 1, -0.5), true)], 32, p), []);
  const b = crearAgarreMesa(), q = piezas();
  b.paso([mano("right", V(0, 1, -0.5), false)], 1000, q);
  b.paso([mano("right", V(0, 1, -0.5), true)], 1016, q);
  b.paso([mano("right", V(0, 1, -0.6), true)], 5, q);
  const e = b.paso([mano("right", V(0, 1, -0.6), false)], 21, q);
  assert.deepEqual(acciones(e), ["devolver"]);
});

test("a hand with no `cerrada` flag never grabs; events never share vectors with the caller's hand", () => {
  const a = crearAgarreMesa(), p = piezas();
  const h = mano("right", V(0, 1, -0.5), false); delete h.cerrada;
  a.paso([h], 0, p); a.paso([h], 16, p);
  const h2 = mano("right", V(0, 1, -0.5), true);
  a.paso([mano("right", V(0, 1, -0.5), false)], 32, p);
  const c = a.paso([h2], 48, p);
  h2.pinza!.set(9, 9, 9);
  assert.ok(c[0].pos.x < 1);
});

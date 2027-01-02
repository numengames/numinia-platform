// Pushes and pads never carry a body through a wall: however many add up in one tick, the speed saturates at VEL_MAX
// and a long step is walked in pieces no longer than FLY_SWEEP_M.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { buildBvh } from "../packages/sim/src/bvh.ts";
import {
  createSim, spawnAvatar, step, setSolids, setMesh, setPads, padsFrom, dentroDeSolido,
  ORDER_EMPUJAR, ORDER_VOLAR, BTN_RUN, VEL_MAX, IMPULSO_MAX, BODY_RADIUS, type SimState,
} from "../packages/sim/src/index.ts";

const box = (x0: number, z0: number, x1: number, z1: number): number[] => [fx(x0), 0, fx(z0), fx(x1), fx(50), fx(z1)];
/** A closed room, 10 × 10 m inside, walls 0.1 m thick. */
const ROOM = new Int32Array([...box(5, -5.1, 5.1, 5.1), ...box(-5.1, -5.1, -5, 5.1), ...box(-5.1, 5, 5.1, 5.1), ...box(-5.1, -5.1, 5.1, -5)]);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

const room = (): { s: SimState; e: number } => {
  const s = createSim(1, 1); const e = spawnAvatar(s, 0); setSolids(s, ROOM);
  s.tf.cols.x[e] = 0; s.tf.cols.z[e] = 0;
  return { s, e };
};
const pushes = (e: number, n: number, dx: number, dz: number): Int32Array =>
  new Int32Array(Array.from({ length: n }, () => [e, ORDER_EMPUJAR, dx * IMPULSO_MAX, 0, dz * IMPULSO_MAX, 0]).flat());
const inside = (s: SimState, e: number, limit: number): void => {
  const x = fxToFloat(s.tf.cols.x[e]), z = fxToFloat(s.tf.cols.z[e]);
  assert.ok(Math.abs(x) < limit && Math.abs(z) < limit, `crossed the wall: x ${x}, z ${z}`);
  assert.ok(!dentroDeSolido(s, e), `ended inside the wall: x ${x}, z ${z}`);
};
const LIMIT = 5 - fxToFloat(BODY_RADIUS) + 0.001;

test("many pushes in one tick never cross a 0.1 m wall, from any distance to it", () => {
  for (const n of [1, 2, 3, 10, 100]) for (const [dx, dz] of DIRS) for (let start = 0; start <= 4.6; start += 0.2) {
    const { s, e } = room();
    s.tf.cols.x[e] = fx(dx * start); s.tf.cols.z[e] = fx(dz * start);
    step(s, new Int32Array([e, 0, 0, 0]), pushes(e, n, dx, dz));
    inside(s, e, LIMIT);
    for (let i = 0; i < 40; i++) { step(s, new Int32Array([e, dx * 127, dz * 127, BTN_RUN]), pushes(e, n, dx, dz)); inside(s, e, LIMIT); }
    assert.ok(!s.liberados.length);
  }
});

test("pads with a huge sideways boost, plus pushes, never cross the wall", () => {
  for (const [dx, dz] of DIRS) for (const n of [0, 5]) {
    const { s, e } = room();
    s.tf.cols.x[e] = fx(dx * 4); s.tf.cols.z[e] = fx(dz * 4);
    setPads(s, padsFrom([["trampolin:a", { x: dx * 4, z: dz * 4, radio: 1, altura: 1, empuje: 500, dx, dz }]])!.pads);
    step(s, new Int32Array([e, 0, 0, 0]), pushes(e, n, dx, dz));
    assert.equal(s.lanzamientos.length, 2, "the pad threw the body");
    inside(s, e, LIMIT);
    for (let i = 0; i < 40; i++) { step(s, new Int32Array([e, 0, 0, 0])); inside(s, e, LIMIT); }
  }
});

test("piled pushes saturate at VEL_MAX per axis", () => {
  const s = createSim(1, 1); const e = spawnAvatar(s, 0);
  const x0 = s.tf.cols.x[e], z0 = s.tf.cols.z[e];
  step(s, new Int32Array([e, 127, 0, BTN_RUN]), pushes(e, 200, 1, -1));
  assert.equal(s.tf.cols.x[e] - x0, VEL_MAX);
  assert.equal(s.tf.cols.z[e] - z0, -VEL_MAX);
  assert.ok(Math.abs(s.mo.cols.ix[e]) <= VEL_MAX && Math.abs(s.mo.cols.iz[e]) <= VEL_MAX);
});

test("pushes against a mesh wall, on foot and flying, stay on this side", () => {
  const U = 64, x = 2 * U, h = 40 * U, w = 10 * U;
  const tris = [-w, 0, -w, w, 0, -w, w, 0, w, -w, 0, -w, w, 0, w, -w, 0, w, x, 0, -w, x, h, -w, x, h, w, x, 0, -w, x, h, w, x, 0, w];
  for (const flying of [false, true]) for (const n of [1, 3, 20]) {
    const s = createSim(1, 1); const e = spawnAvatar(s, 0); setMesh(s, buildBvh(new Int32Array(tris)));
    s.tf.cols.x[e] = 0; s.tf.cols.z[e] = 0;
    if (flying) step(s, new Int32Array(0), new Int32Array([e, ORDER_VOLAR, 1, 0, 0, 0]));
    for (let i = 0; i < 10; i++) {
      step(s, new Int32Array([e, 0, 0, 0]), pushes(e, n, 1, 0));
      assert.ok(fxToFloat(s.tf.cols.x[e]) < 2, `crossed: x ${fxToFloat(s.tf.cols.x[e])}`);
    }
  }
});

test("a long step that meets a wall at an angle still slides its whole length along it", () => {
  const s = createSim(1, 1); const e = spawnAvatar(s, 0); setSolids(s, new Int32Array(box(5, -40, 5.1, 40)));
  s.tf.cols.x[e] = fx(4.5); s.tf.cols.z[e] = 0;
  step(s, new Int32Array([e, 0, 0, 0]), pushes(e, 1, 1, 1));
  const x = fxToFloat(s.tf.cols.x[e]), z = fxToFloat(s.tf.cols.z[e]);
  assert.ok(x <= LIMIT && x > 4.4, `x ${x}`);
  assert.ok(z > 0.69, `the slide lost length: z ${z}`); // 20 m/s split on the diagonal = 0.707 m in the tick
});

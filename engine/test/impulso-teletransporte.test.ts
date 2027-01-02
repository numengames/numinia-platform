// impulso-teletransporte (sim 10): the dash is a 6 m teleport along the ground, decided by the simulation: it sweeps the path, stops before
// a wall, never ends in the air or inside a solid, never falls at an edge, and cools down for 2 s of applied inputs. Headless: the
// sim alone (the page's prediction and the server run this same function).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import {
  createSim, spawnAvatar, step, setBody, getBody, setSolids, setDisco, onFloor, replay, stateHash, packMov, unpackMov,
  BTN_IMPULSO, BTN_JUMP, ORDER_IMPULSO, ORDER_QUIETO, IMPULSO_DIST, IMPULSO_ENFRIA_TICKS, BODY_RADIUS,
} from "../packages/sim/src/index.ts";
import type { SimState, Recording } from "../packages/sim/src/index.ts";
import { IMPULSO_M, ENFRIAMIENTO_S } from "../features/impulso/feature.ts";

/** One avatar standing at (x, z) on the flat floor (or at y). */
function uno(x = 0, z = 0, y = 0) {
  const s = createSim(4, 3); const e = spawnAvatar(s, 0);
  setBody(s, e, { ...getBody(s, e), x: fx(x), z: fx(z), y: fx(y), vy: 0, air: 0, buf: 0 });
  return { s, e };
}
const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => [x0, y0, z0, x1, y1, z1].map(fx);
const tick = (s: SimState, e: number, mx = 0, mz = 0, botones = 0) => step(s, new Int32Array([e, mx, mz, botones]));
const m = (s: SimState, e: number) => { const b = getBody(s, e); return { x: fxToFloat(b.x), y: fxToFloat(b.y), z: fxToFloat(b.z) }; };

test("the constants say what the dash is: 6 m, 2 s", () => {
  assert.equal(fxToFloat(IMPULSO_DIST), 6); assert.equal(IMPULSO_ENFRIA_TICKS, 40);
  assert.equal(IMPULSO_M, 6); assert.equal(ENFRIAMIENTO_S, 2); // the declaration (features cannot import the sim) says the same
});

test("dash on flat ground: 6 m in ONE tick, standing, whichever the heading", () => {
  for (const [dx, dz, ex, ez] of [[127, 0, 6, 0], [-127, 0, -6, 0], [0, 127, 0, 6], [0, -1, 0, -6], [90, 90, 6 * Math.SQRT1_2, 6 * Math.SQRT1_2]]) {
    const { s, e } = uno(10, -4);
    tick(s, e, dx, dz, BTN_IMPULSO);
    const p = m(s, e);
    assert.ok(Math.abs(p.x - (10 + ex)) < 0.01 && Math.abs(p.z - (-4 + ez)) < 0.01, `(${dx}, ${dz}) → ${p.x}, ${p.z}`);
    assert.equal(p.y, 0); assert.ok(onFloor(s, e));
    for (let i = 0; i < 40; i++) tick(s, e);
    assert.deepEqual(m(s, e), p, "it stays where it landed: no slide, no fall");
  }
});

test("a heading too small to point anywhere, or none at all, is no dash and costs no cooldown", () => {
  const { s, e } = uno();
  tick(s, e, 0, 0, BTN_IMPULSO);
  assert.equal(m(s, e).x, 0); assert.equal(getBody(s, e).imp, 0);
  tick(s, e, 127, 0, BTN_IMPULSO); assert.ok(m(s, e).x > 5.9, "the next one is not held back");
});

test("the dash tick does not also walk: the stick is only the heading", () => {
  const { s, e } = uno();
  tick(s, e, 0, 127, BTN_IMPULSO | 2 /* RUN */);
  assert.ok(Math.abs(m(s, e).z - 6) < 0.01, `z ${m(s, e).z}`);
  assert.equal(getBody(s, e).vx, 0); assert.equal(getBody(s, e).vz, 0);
});

test("dash into a wall stops before it, with the body's radius clear", () => {
  const { s, e } = uno(0, 0);
  setSolids(s, Int32Array.from(caja(3, 0, -2, 4, 3, 2))); // a wall whose face is at x = 3
  tick(s, e, 127, 0, BTN_IMPULSO);
  const x = m(s, e).x, libre = 3 - fxToFloat(BODY_RADIUS);
  assert.ok(x <= libre + 1e-6, `inside the wall's clearance: ${x}`);
  assert.ok(x > libre - 0.05, `and close to it: ${x} vs ${libre}`);
  assert.equal(m(s, e).y, 0);
});

test("a wall right in front: no dash, no cooldown, nothing moved", () => {
  const { s, e } = uno(0, 0);
  setSolids(s, Int32Array.from(caja(0.6, 0, -2, 2, 3, 2))); // 0.25 m of room in front of the body
  tick(s, e, 127, 0, BTN_IMPULSO);
  assert.ok(m(s, e).x < 0.1, `only the walk of one tick: ${m(s, e).x}`); assert.equal(getBody(s, e).imp, 0);
});

test("a thin wall is not skipped", () => {
  const { s, e } = uno(0, 0);
  setSolids(s, Int32Array.from(caja(2, 0, -5, 2.02, 3, 5)));
  tick(s, e, 127, 0, BTN_IMPULSO);
  assert.ok(m(s, e).x < 2 - 0.3, `x ${m(s, e).x}`);
});

test("ledges: a low step is climbed (ends on top), a high one is a wall", () => {
  const baja = uno(0, 0); setSolids(baja.s, Int32Array.from(caja(2, 0, -3, 12, 0.3, 3)));
  tick(baja.s, baja.e, 127, 0, BTN_IMPULSO);
  assert.ok(Math.abs(m(baja.s, baja.e).x - 6) < 0.01 && Math.abs(m(baja.s, baja.e).y - 0.3) < 1e-4, JSON.stringify(m(baja.s, baja.e)));
  const alta = uno(0, 0); setSolids(alta.s, Int32Array.from(caja(2, 0, -3, 12, 1.2, 3)));
  tick(alta.s, alta.e, 127, 0, BTN_IMPULSO);
  assert.ok(m(alta.s, alta.e).x < 2 - 0.3 && m(alta.s, alta.e).y === 0);
});

test("an edge: a dash off a platform stops at the last ground, standing, and stays there (the old push walked off and fell)", () => {
  const { s, e } = uno(0, 0, 2);
  setSolids(s, Int32Array.from(caja(-4, 0, -4, 2, 2, 4))); // a 2 m platform whose edge is at x = 2
  tick(s, e, 127, 0, BTN_IMPULSO);
  const p = m(s, e);
  assert.ok(p.x > 1.5 && p.x <= 2.36, `x ${p.x}`); // walking too stands while any of the body's width is over the platform
  assert.equal(p.y, 2); assert.ok(onFloor(s, e));
  for (let i = 0; i < 60; i++) tick(s, e);
  assert.deepEqual(m(s, e), p, "no fall");
});

test("the end of a disc world is an edge too: the dash ends on the ground inside it", () => {
  const { s, e } = uno(66, 0); setDisco(s, 70);
  tick(s, e, 127, 0, BTN_IMPULSO);
  const p = m(s, e);
  assert.ok(p.x > 66.5 && p.x <= 70.01, `x ${p.x}`); assert.equal(p.y, 0); assert.ok(onFloor(s, e));
  for (let i = 0; i < 60; i++) tick(s, e);
  assert.equal(m(s, e).y, 0, "never fell off the world");
});

test("a dash down a short drop (a step) lands on the lower floor; a long drop is an edge", () => {
  const paso = uno(0, 0, 0.4); setSolids(paso.s, Int32Array.from(caja(-4, 0, -4, 2, 0.4, 4)));
  tick(paso.s, paso.e, 127, 0, BTN_IMPULSO);
  assert.ok(Math.abs(m(paso.s, paso.e).x - 6) < 0.01 && m(paso.s, paso.e).y === 0 && onFloor(paso.s, paso.e), JSON.stringify(m(paso.s, paso.e)));
  const largo = uno(0, 0, 1.5); setSolids(largo.s, Int32Array.from(caja(-4, 0, -4, 2, 1.5, 4)));
  tick(largo.s, largo.e, 127, 0, BTN_IMPULSO);
  assert.ok(m(largo.s, largo.e).x <= 2.36 && m(largo.s, largo.e).y === 1.5 && onFloor(largo.s, largo.e));
});

test("cooldown 2 s: pressing again does nothing for 40 applied inputs, then it works", () => {
  const { s, e } = uno();
  tick(s, e, 127, 0, BTN_IMPULSO);
  const x1 = m(s, e).x; assert.ok(x1 > 5.9);
  const control = uno(); tick(control.s, control.e, 127, 0, BTN_IMPULSO); // the same walk with no button pressed in the cooldown
  for (let i = 1; i < IMPULSO_ENFRIA_TICKS; i++) {
    tick(s, e, 127, 0, BTN_IMPULSO); tick(control.s, control.e, 127, 0, 0);
    assert.equal(m(s, e).x, m(control.s, control.e).x, `input ${i} after the dash: the press did nothing`);
  }
  assert.equal(getBody(s, e).imp, 1, "one input left");
  const antes = m(s, e).x;
  tick(s, e, 127, 0, BTN_IMPULSO);
  assert.ok(m(s, e).x - antes > 5.9, `ready after 40 inputs: ${m(s, e).x - antes}`);
});

test("in the air there is no dash (no arc, no hop): the jump goes on and the cooldown is not spent", () => {
  const { s, e } = uno();
  tick(s, e, 0, 0, BTN_JUMP); tick(s, e);
  assert.ok(m(s, e).y > 0.1);
  const x = m(s, e).x; tick(s, e, 127, 0, BTN_IMPULSO);
  assert.ok(m(s, e).x - x < 0.3, `only the walk of one tick: ${m(s, e).x - x}`); assert.equal(getBody(s, e).imp, 0);
});

test("a frozen body does not dash", () => {
  const { s, e } = uno();
  step(s, new Int32Array([e, 0, 0, 0]), new Int32Array([e, ORDER_QUIETO, 20, 0, 0, 0]));
  tick(s, e, 127, 0, BTN_IMPULSO);
  assert.equal(m(s, e).x, 0, "frozen: it does not even walk");
});

test("the order (agents, the intent) is the same dash, same rules", () => {
  const { s, e } = uno();
  step(s, new Int32Array([e, 0, 0, 0]), new Int32Array([e, ORDER_IMPULSO, 0, -50, 0, 0]));
  assert.ok(Math.abs(m(s, e).z + 6) < 0.01, `z ${m(s, e).z}`);
  step(s, new Int32Array([e, 0, 0, 0]), new Int32Array([e, ORDER_IMPULSO, 0, -50, 0, 0]));
  assert.ok(Math.abs(m(s, e).z + 6) < 0.01, "second one: cooldown");
});

test("the step reports each dash for the instance: entity, from, to (Q16.16)", () => {
  const { s, e } = uno(1, 2);
  tick(s, e, 127, 0, BTN_IMPULSO);
  assert.equal(s.impulsos.length, 7); assert.equal(s.impulsos[0], e);
  assert.equal(s.impulsos[1], fx(1)); assert.equal(s.impulsos[3], fx(2)); assert.ok(Math.abs(fxToFloat(s.impulsos[4]) - 7) < 0.01);
  tick(s, e); assert.equal(s.impulsos.length, 0, "cleared by the next step");
});

test("the cooldown rides in the movement word of the snapshot, and the low bits are the old ones", () => {
  const { s, e } = uno();
  assert.equal(packMov(s, e), 0);
  tick(s, e, 127, 0, BTN_IMPULSO);
  const w = packMov(s, e);
  assert.deepEqual(unpackMov(w), { cy: getBody(s, e).cy, imp: 40 });
  assert.equal(w & 3, getBody(s, e).cy, "an older page reads these two bits as before");
});

test("determinism: a run with dashes replays to the same hashes", () => {
  const rec = (): Recording => {
    const ticks: Int32Array[] = [];
    for (let t = 0; t < 300; t++) ticks.push(new Int32Array([0, (t * 7) % 255 - 127, (t * 13) % 255 - 127, (t % 25 === 0 ? BTN_IMPULSO : 0) | (t % 31 === 0 ? BTN_JUMP : 0)]));
    return { seed: 5, capacity: 2, spawns: [0], ticks };
  };
  assert.deepEqual(replay(rec()), replay(rec()));
  const a = createSim(2, 5), b = createSim(2, 5); spawnAvatar(a, 0); spawnAvatar(b, 0);
  tick(a, 0, 127, 0, BTN_IMPULSO); tick(b, 0, 127, 0, 0);
  assert.notEqual(stateHash(a), stateHash(b), "the cooldown is part of the state");
});

// Huge numbers in a movement order never throw anybody anywhere: the simulation clamps each component before it
// multiplies, and `ordenar` refuses out of range values (checked on the raw numbers, before they become fixed point).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import {
  createSim, spawnAvatar, step, setPads, padsFrom, stateHash,
  ORDER_PONER, ORDER_EMPUJAR, ORDER_SENTAR, BOUND, Y_BOUND, VEL_MAX, IMPULSO_MAX, TICK_HZ,
} from "../packages/sim/src/index.ts";

const HUGE = [182, 1000, 1e9, -1e9];
/** What the int32 order table can hold for `m` metres per second. */
const raw = (m: number): number => Math.max(-0x80000000, Math.min(0x7fffffff, m * 65536));
const ONE_METRE = fx(1);
const still = (e: number): Int32Array => new Int32Array([e, 0, 0, 0]);

const world = () => { const s = createSim(1, 1); const e = spawnAvatar(s, 0); s.tf.cols.x[e] = 0; s.tf.cols.z[e] = 0; return { s, e }; };

test("a push of 182, 1000, 1e9 or -1e9 m/s on any component moves at most 1 m in a tick, in the asked direction", () => {
  for (const v of HUGE) for (const axes of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1]]) {
    const { s, e } = world();
    const [vx, vy, vz] = axes.map((a) => a * raw(v));
    step(s, still(e), new Int32Array([e, ORDER_EMPUJAR, vx, vy, vz, 0]));
    const got = [s.tf.cols.x[e], s.tf.cols.y[e], s.tf.cols.z[e]];
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(got[i]) <= ONE_METRE, `v ${v}, axes ${axes}: moved ${fxToFloat(got[i])} m on axis ${i}`);
      if (axes[i] && (i !== 1 || v > 0)) assert.equal(Math.sign(got[i]), Math.sign(v), `v ${v}, axes ${axes}: wrong direction on axis ${i}`);
    }
    assert.ok(Math.abs(s.mo.cols.ix[e]) <= ONE_METRE && Math.abs(s.mo.cols.iz[e]) <= ONE_METRE);
    assert.ok(Math.abs(s.mo.cols.vy[e]) <= ONE_METRE);
  }
});

test("a push within range steps exactly as before", () => {
  const { s, e } = world();
  step(s, still(e), new Int32Array([e, ORDER_EMPUJAR, fx(12), fx(9), fx(-12), 0]));
  assert.equal(stateHash(s).toString(16), PINNED_IN_RANGE);
});

test("piled upward pushes and pads saturate the vertical speed at VEL_MAX", () => {
  const { s, e } = world();
  step(s, still(e), new Int32Array(Array.from({ length: 100 }, () => [e, ORDER_EMPUJAR, 0, fx(20), 0, 0]).flat()));
  assert.ok(s.tf.cols.y[e] > 0 && s.tf.cols.y[e] <= VEL_MAX, `y ${fxToFloat(s.tf.cols.y[e])}`);
  assert.ok(s.mo.cols.vy[e] <= VEL_MAX);
});

test("a pad with an absurd height or boost is capped like a push", () => {
  for (const huge of [182, 1000, 1e9, 1e308, Infinity]) {
    const t = padsFrom([["trampolin:a", { x: 0, y: 0, z: 0, radio: 1, altura: huge, empuje: huge, dx: 1e9, dz: 0 }]])!.pads;
    assert.equal(t[5], Math.trunc(IMPULSO_MAX / TICK_HZ), `empuje ${huge}`);
    assert.ok(t[4] > 0 && t[4] <= VEL_MAX, `altura ${huge}: vy ${fxToFloat(t[4])}`);
    const { s, e } = world();
    setPads(s, t);
    step(s, still(e));
    assert.ok(s.tf.cols.x[e] > 0 && s.tf.cols.x[e] <= ONE_METRE, `empuje ${huge}: x ${fxToFloat(s.tf.cols.x[e])}`);
    assert.ok(s.tf.cols.y[e] > 0 && s.tf.cols.y[e] <= VEL_MAX);
  }
});

test("PONER and SENTAR at the int32 extremes stay inside the world", () => {
  for (const tipo of [ORDER_PONER, ORDER_SENTAR]) for (const v of [0x7fffffff, -0x80000000]) {
    const { s, e } = world();
    step(s, still(e), new Int32Array([e, tipo, v, v, v, 0]));
    assert.ok(Math.abs(s.tf.cols.x[e]) <= BOUND && Math.abs(s.tf.cols.z[e]) <= BOUND && Math.abs(s.tf.cols.y[e]) <= Y_BOUND);
  }
});

const instance = () => {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, log: (l: string) => log.push(l) } as any);
  const e = inst.connect({ onMessage() {}, send() {} } as any);
  const pos = () => [inst.sim.tf.cols.x[e], inst.sim.tf.cols.y[e], inst.sim.tf.cols.z[e]];
  return { inst, e, log, pos };
};

test("ordenar refuses an out of range movement order, says why, and nothing moves", () => {
  const { inst, e, log, pos } = instance();
  const before = pos();
  const bad: [string, object][] = [];
  for (const v of [...HUGE, 20.01, Infinity, NaN]) bad.push(
    ["empujar", { empujar: { vx: v, vy: 0, vz: 0 } }], ["empujar", { empujar: { vx: 0, vy: v, vz: 0 } }], ["empujar", { empujar: { vx: 0, vy: 0, vz: v } }]);
  for (const v of [2000.01, -2001, 40000, 65537, 1e9, -1e9, NaN]) bad.push(
    ["poner", { poner: { x: v, y: 0, z: 0 } }], ["poner", { poner: { x: 0, y: 0, z: v } }], ["sentar", { sentar: { x: v, y: 0, z: 0 } }],
    ["cerca", { cerca: { x: v, y: 0, z: 0 } }]);
  for (const v of [500.01, -501, 65537]) bad.push(["poner", { poner: { x: 0, y: v, z: 0 } }], ["sentar", { sentar: { x: 0, y: v, z: 0 } }], ["cerca", { cerca: { x: 0, y: v, z: 0 } }]);
  bad.push(["cerca", { cerca: { x: 0, y: 0, z: 0 }, radios: [65537] }], ["cerca", { cerca: { x: 0, y: 0, z: 0 }, caida: 1e9 }]);
  for (const [verb, order] of bad) {
    let why = "";
    assert.equal(inst.ordenar(e, order as any, (r) => { why = r; }), false, JSON.stringify(order));
    assert.match(why, new RegExp(`^${verb}: .*(out of range|not a number)`), JSON.stringify(order));
    inst.tick();
    assert.deepEqual(pos(), before, JSON.stringify(order));
  }
  assert.equal(log.filter((l) => l.startsWith("[ordenes]")).length, 4, "logged once per verb, not on every call");
  assert.equal(inst.teletransportar(e, { x: 65537, y: 0, z: 0 }), null);
  assert.deepEqual(pos(), before);
});

test("a push with a missing component is refused and nothing moves", () => {
  const { inst, e, pos } = instance();
  const before = pos();
  for (const push of [{ vx: 1, vz: 0 }, { vy: 0, vz: 1 }, { vx: 1, vy: 0 }, {}]) {
    let why = "";
    assert.equal(inst.ordenar(e, { empujar: push } as any, (r) => { why = r; }), false, JSON.stringify(push));
    assert.match(why, /^empujar: v[xyz] is not a number/, JSON.stringify(push));
    inst.tick();
    assert.deepEqual(pos(), before);
  }
});

test("ordenar accepts the extremes of the range", () => {
  const { inst, e, pos } = instance();
  for (const v of [20, -20, 20.000000000000004]) assert.equal(inst.ordenar(e, { empujar: { vx: v, vy: v, vz: v } }), true, String(v));
  for (const s of [1, -1]) {
    assert.equal(inst.ordenar(e, { poner: { x: 2000 * s, y: 500 * s, z: -2000 * s } }), true);
    assert.equal(inst.ordenar(e, { sentar: { x: 2000 * s, y: 500 * s, z: -2000 * s, rumbo: 1e12 } }), true);
  }
  assert.equal(inst.ordenar(e, { cerca: { x: 0, y: 0, z: 0 } }), true);
  inst.tick();
  assert.ok(pos().every((p) => Math.abs(p) <= BOUND));
});

/** The state after one in-range push (12, 9, -12 m/s), taken from the base of this change. */
const PINNED_IN_RANGE = "176ca6d5";

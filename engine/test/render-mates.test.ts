// The shared drawing maths: each helper gives the very same number as the expression it replaced.
import { test } from "node:test";
import assert from "node:assert/strict";
import { acotar, envolverGrados, escalon, suave } from "../packages/render/src/mates.ts";

const MUESTRAS = [-Infinity, -541, -180, -1, -0, 0, 1e-9, 0.1, 1 / 3, 0.5, 0.7, 1, 1.5, 180, 539.9, Infinity, NaN];

test("suave is t*t*(3-2t), unclamped", () => {
  for (const t of MUESTRAS) assert.ok(Object.is(suave(t), t * t * (3 - 2 * t)), String(t));
});

test("escalon is the clamped smoothstep between two edges, also reversed", () => {
  for (const [a, b] of [[0, 1], [-6, 12], [0.4, 1], [8, 2]] as const) for (const x of MUESTRAS) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    assert.ok(Object.is(escalon(a, b, x), t * t * (3 - 2 * t)), `${a} ${b} ${x}`);
  }
  assert.equal(escalon(2, 4, 3), 0.5);
});

test("acotar keeps a value within its bounds and lets NaN through", () => {
  assert.deepEqual([acotar(-2, -1, 1), acotar(0.25, -1, 1), acotar(2, -1, 1)], [-1, 0.25, 1]);
  assert.ok(Object.is(acotar(-0, 0, 1), -0));
  assert.ok(Number.isNaN(acotar(NaN, 0, 1)));
});

test("envolverGrados brings an angle to -180…180", () => {
  assert.deepEqual([0, 180, -180, 181, -181, 540, 725].map(envolverGrados), [0, -180, -180, -179, 179, -180, 5]);
});

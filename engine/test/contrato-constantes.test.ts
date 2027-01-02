// The contract constants live once (core) and the two small rules built on them: the one-second window and the order by key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TICK_HZ, byKey, rollWindow } from "../packages/core/src/index.ts";
import { TICK_HZ as SIM_TICK_HZ } from "../packages/sim/src/index.ts";

test("contract: the simulation re-exports the tick rate core declares", () => {
  assert.equal(TICK_HZ, 20);
  assert.equal(SIM_TICK_HZ, TICK_HZ);
});

test("contract: a window keeps its count for one second of ticks, then starts again", () => {
  const w = { desde: 100, n: 3 };
  assert.equal(rollWindow(w, 100 + TICK_HZ - 1), w, "the same object, counted by the caller");
  assert.deepEqual(w, { desde: 100, n: 3 });
  rollWindow(w, 100 + TICK_HZ);
  assert.deepEqual(w, { desde: 100 + TICK_HZ, n: 0 });
});

test("contract: entries sort by key in code unit order", () => {
  const list: [string, number][] = [["b", 1], ["a10", 2], ["a2", 3], ["Z", 4], ["a10", 5]];
  assert.deepEqual(list.sort(byKey).map(([k, v]) => `${k}${v}`), ["Z4", "a102", "a105", "a23", "b1"]);
});

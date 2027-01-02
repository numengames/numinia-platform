// A downloaded piece is asked for at most three times; a failure is never remembered as the answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boundedLoad } from "../apps/plaza/bounded-load.ts";

test("a failed load is tried again and the success is kept", async () => {
  let calls = 0;
  const load = boundedLoad(async () => { if (++calls === 1) throw new Error("network"); return calls; });
  await assert.rejects(load.get(), /network/);
  assert.equal(await load.get(), 2);
  assert.equal(await load.get(), 2);
  assert.deepEqual([calls, load.exhausted()], [2, false]);
});

test("three failures are the limit and callers that overlap share one attempt", async () => {
  let calls = 0;
  const load = boundedLoad(async () => { calls++; throw new Error("network"); });
  for (let i = 0; i < 3; i++) {
    const both = await Promise.allSettled([load.get(), load.get()]);
    assert.deepEqual(both.map((r) => r.status), ["rejected", "rejected"]);
  }
  assert.deepEqual([calls, load.exhausted()], [3, true]);
  await assert.rejects(load.get(), /network/);
  assert.equal(calls, 3);
});

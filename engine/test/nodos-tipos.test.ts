// The casting helpers of nodos-tipos.ts only change the type: they must hand back the very object they are given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comoF, comoV2, comoV3, comoV4, comoPartes, interior } from "../packages/render/src/nodos-tipos.ts";

test("the node casts and the renderer access return what they are given", () => {
  const thing = {};
  for (const f of [comoF, comoV2, comoV3, comoV4, comoPartes]) assert.equal(f(thing), thing);
  assert.equal(interior(thing as Parameters<typeof interior>[0]), thing);
});

// M22b-2 part 2: the reticle's point and the long press's grace radius (apps/plaza/pulsacion-centro.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { centroDe, sigueQuieto, LARGA_MS, QUIETO_PX } from "../apps/plaza/pulsacion-centro.ts";

test("the reticle points at the middle of the view box", () => {
  assert.deepEqual(centroDe({ left: 0, top: 0, width: 420, height: 800 }), { x: 210, y: 400 });
  assert.deepEqual(centroDe({ left: 10, top: 20, width: 100, height: 50 }), { x: 60, y: 45 });
});

test("an empty or broken box has no centre (never NaN)", () => {
  assert.equal(centroDe({ left: 0, top: 0, width: 0, height: 800 }), null);
  assert.equal(centroDe({ left: 0, top: 0, width: 420, height: -1 }), null);
  assert.equal(centroDe({ left: NaN, top: 0, width: 420, height: 800 }), null);
});

test("long press: 500 ms and a 12 px grace radius", () => {
  assert.equal(LARGA_MS, 500);
  assert.equal(QUIETO_PX, 12);
  assert.equal(sigueQuieto(100, 100, 100, 100), true);
  assert.equal(sigueQuieto(100, 100, 107, 109), true); // 11.4 px
  assert.equal(sigueQuieto(100, 100, 112, 100), true); // exactly the radius
  assert.equal(sigueQuieto(100, 100, 113, 100), false);
  assert.equal(sigueQuieto(100, 100, NaN, 100), false);
});

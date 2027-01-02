// The parts `step` hands work to (packages/sim/src/estado.ts, pads.ts, ordenes.ts): each on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim, spawnAvatar, setPads, padsFrom, MODO_PIE, MODO_VOLANDO, ORDER_VOLAR, PAD_ENFRIA_TICKS, PAD_VUELO } from "../packages/sim/src/index.ts";
import { columnas } from "../packages/sim/src/estado.ts";
import { lanzarPad } from "../packages/sim/src/pads.ts";
import { aplicarOrdenes } from "../packages/sim/src/ordenes.ts";

test("sim parts: the columns handed to the parts of a step are the state's own arrays", () => {
  const s = createSim(4, 1), c = columnas(s);
  assert.equal(c.X, s.tf.cols.x);
  assert.equal(c.MODO, s.mo.cols.modo);
  assert.equal(c.PAD, s.mo.cols.pad);
});

test("sim parts: a pad throws a body standing on it once, then only its cooldown runs", () => {
  const s = createSim(4, 1), e = spawnAvatar(s, 0, { x: 0, z: 0, radio: 1 }), c = columnas(s);
  setPads(s, padsFrom([["trampolin:a", { x: 0, y: 0, z: 0, radio: 5, altura: 2 }]])!.pads);
  lanzarPad(s, c, e, MODO_PIE);
  assert.ok(c.VY[e] > 0, "thrown up");
  assert.equal(c.PAD[e], PAD_ENFRIA_TICKS | PAD_VUELO);
  assert.deepEqual(s.lanzamientos, [e, 0]);
  lanzarPad(s, c, e, MODO_PIE);
  assert.equal(c.PAD[e], (PAD_ENFRIA_TICKS - 1) | PAD_VUELO);
  assert.deepEqual(s.lanzamientos, [e, 0]);
});

test("sim parts: orders change the mode of a live avatar and skip an entity that is not there", () => {
  const s = createSim(4, 1), e = spawnAvatar(s, 0), c = columnas(s);
  aplicarOrdenes(s, c, Int32Array.from([3, ORDER_VOLAR, 1, 0, 0, 0, e, ORDER_VOLAR, 1, 0, 0, 0]));
  assert.equal(c.MODO[e], MODO_VOLANDO);
  assert.equal(c.MODO[3], 0);
});

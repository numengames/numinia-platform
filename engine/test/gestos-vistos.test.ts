// GES1 · a gesture done near you is seen, and the «speaking» tag never hides it (live QA, 2026-12-09: «¿me ves saludar? … me dices habla»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { reemplaza } from "../packages/render/src/etiqueta.ts";

test("etiqueta: the soft «speaking» tag does not replace a wave's label that is still up", () => {
  const ola = { until: 2000, suave: false };
  assert.equal(reemplaza(ola, true, 700), false, "a voice frame 0.7 s into the wave leaves «¡Hola!» alone");
  assert.equal(reemplaza(ola, true, 1999), false);
});

test("etiqueta: once the wave label has expired, or when nothing is up, the tag shows; any other label replaces", () => {
  assert.equal(reemplaza({ until: 2000, suave: false }, true, 2000), true);
  assert.equal(reemplaza(undefined, true, 0), true);
  assert.equal(reemplaza({ until: 2000, suave: true }, true, 100), true, "a tag replaces a tag (it only restarts the clock)");
  assert.equal(reemplaza({ until: 2000, suave: true }, false, 100), true, "a wave replaces the tag");
  assert.equal(reemplaza({ until: 2000, suave: false }, false, 100), true, "a new gesture replaces the old one");
});

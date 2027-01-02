import { test } from "node:test";
import assert from "node:assert/strict";
import { baseDelMundo } from "../features/entorno/server.ts";
import { profile } from "./util/perfil-luz.ts";

test("only the initial house profile redirects fill; presets and cues do not inherit it", () => {
  const p = profile();
  assert.deepEqual(p.read(), { ...baseDelMundo(undefined), ambiente: 0.62, ambienteSinHdr: 1.18, ambienteRelieve: 0.5, fisica: "" });
  p.preset();
  assert.equal(p.read().ambienteRelieve, 0);
  assert.equal(p.read().ambienteSinHdr, 0);
  assert.equal(p.read().ambiente, 0.9);
  p.restore();
  assert.equal(p.read().ambienteRelieve, 0.5);
  p.cue();
  assert.equal(p.read().ambiente, 0);
  assert.equal(p.read().ambienteSinHdr, 0);
  assert.equal(p.read().ambienteRelieve, 0);
});

test("saved zero, rules and authored environments keep their lighting on load", () => {
  assert.equal(profile(undefined, baseDelMundo(undefined)).read().ambienteRelieve, 0);
  assert.equal(profile(undefined, undefined, {}).read().ambienteRelieve, 0);
  for (const luz of [{ ambiente: 0 }, { relieve: 0 }, { relieve: 0.8 }]) {
    const file = { luz, tono: { exposicion: 0.75 } };
    const p = profile(file);
    p.restore();
    assert.equal(p.read().ambienteRelieve, luz.relieve ?? 0);
    assert.equal(p.read().exposicion, 0.75);
    assert.equal(p.read().ambiente, luz.ambiente ?? 0.9);
  }
});

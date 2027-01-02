import { test } from "node:test";
import assert from "node:assert/strict";
import { crearControlEntrada } from "../apps/plaza/control-entrada.ts";

const w = { code: "KeyW", repeat: false };
const nuevo = (cerrada: () => boolean = () => false) => crearControlEntrada({ cerrada, descartar() {}, elegir: (fin) => fin() });

test("the first W after the world is ready moves, even before the next tick", () => {
  const c = nuevo();
  c.dibujar(); c.destapar(); assert.ok(c.puede());
  c.keys.pulsar(w);
  assert.ok(c.keys.has("KeyW"), "a key pressed after arrival is held for the tick");
  c.keys.finTick(); assert.ok(c.keys.has("KeyW"), "and stays while down");
  c.keys.soltar(w); assert.ok(!c.keys.has("KeyW"));
});

test("a W already down under the cover moves from the moment control is handed over, never before", () => {
  const c = nuevo();
  c.keys.pulsar(w); c.dibujar();
  assert.ok(!c.keys.has("KeyW"), "nothing moves while the cover is opaque");
  c.destapar();
  assert.ok(c.keys.has("KeyW"), "the same W, still down at the handover, is the first step: no second press");
  c.keys.soltar(w); assert.ok(!c.keys.has("KeyW"));
});

test("a W pressed and released under the cover never moves, and a blur forgets a held one", () => {
  const c = nuevo();
  c.keys.pulsar(w); c.keys.soltar(w); c.dibujar(); c.destapar();
  assert.ok(!c.keys.has("KeyW"));
  c.keys.pulsar(w); c.keys.olvidar();
  assert.ok(!c.keys.has("KeyW"));
  c.keys.pulsar(w); assert.ok(c.keys.has("KeyW"), "a new press after the blur works");
});

test("only the first handover adopts held keys; a later gate does not restore them", () => {
  let out = false;
  const c = nuevo(() => out);
  c.dibujar(); c.destapar(); c.keys.pulsar(w);
  out = true; c.revisar(); assert.ok(!c.keys.has("KeyW"));
  out = false; c.revisar(); assert.ok(!c.keys.has("KeyW"), "rule kept: after a gate, a key must be released and pressed again");
  c.keys.soltar(w); c.keys.pulsar(w); assert.ok(c.keys.has("KeyW"));
});

test("a stick or grip already pushed when control is first handed over moves at once; after a later gate it must return to neutral", () => {
  let out = false;
  const c = nuevo(() => out);
  const pad = [0, -1] as [number, number];
  assert.equal(c.ejes("vr", pad), null, "under the cover nothing moves");
  assert.equal(c.sostenido("agarre", true), false);
  c.dibujar(); c.destapar();
  assert.deepEqual(c.ejes("vr", pad), pad, "the push that arrived just before the handover is the first step");
  assert.equal(c.sostenido("agarre", true), true);
  out = true; c.revisar(); assert.equal(c.ejes("vr", pad), null);
  out = false; c.revisar(); assert.equal(c.ejes("vr", pad), null, "rule kept after a later gate");
  c.ejes("vr", [0, 0]); assert.deepEqual(c.ejes("vr", pad), pad);
});

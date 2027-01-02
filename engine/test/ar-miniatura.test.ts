// AR1 — createAR().miniatura(hit, cam): the world's miniature as a JuegoAR (no new session, no 2D). It draws the real world at the
// hit, and fin() clears it while the old entry (enter → place) keeps working. No browser: a fake renderer.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
const { createAR } = await import("../packages/render/src/ar.ts");

const cam = new THREE.PerspectiveCamera();
const crear = () => {
  const scene = new THREE.Scene();
  const hito = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
  hito.position.set(3, 0, 4);
  const maqueta = {
    yo: () => ({ x: 1, z: 2 }),
    otros: () => [{ x: 5, z: 5 }, { x: -5, z: 5 }],
    hitos: () => [hito],
    cosas: () => [["a", { x: 1, y: 0, z: 1 }], ["~prev", { x: 0, y: 0, z: 0 }]] as [string, { x: number; y: number; z: number }][],
  };
  const ar = createAR({ renderer: { xr: { enabled: false, setReferenceSpaceType() {}, async setSession() {} } } as never, scene, world: new THREE.Group(), maqueta });
  return { ar, scene };
};
const hit = new THREE.Matrix4().makeTranslation(0.5, 1, -2);

test("miniatura draws the existing world at the hit, without a session", () => {
  const { ar } = crear();
  const j = ar.miniatura(hit, cam);
  assert.equal(ar.enSesion, false);
  j.update(0.016, cam);
  const m = ar.maqueta();
  assert.equal(m.pilares, 1); assert.equal(m.gente, 2); assert.equal(m.yo, true); assert.equal(m.cosas, 1);
  assert.equal(ar.placed, true);
  const b = j.root.children[0] as THREE.Group;
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(b.matrix).toArray(), [0.5, 1, -2]);
  assert.ok(j.root.children.length > 0);
});

test("fin() puts the miniature away and a second call starts clean", () => {
  const { ar } = crear();
  const j = ar.miniatura(hit, cam);
  j.update(0.016, cam);
  j.fin();
  assert.equal(ar.placed, false);
  assert.equal(j.root.children.length, 0);
  const k = ar.miniatura(new THREE.Matrix4().makeTranslation(1, 0, 0), cam);
  k.update(0.016, cam);
  assert.equal(ar.placed, true); assert.equal(ar.maqueta().pilares, 1);
  k.fin(); assert.equal(ar.placed, false);
});

test("the old entry is untouched: no miniature until placed, state off", () => {
  const { ar } = crear();
  assert.equal(ar.placed, false); assert.equal(ar.state, "off"); assert.equal(ar.jugando, false);
  assert.equal(typeof ar.enter, "function"); assert.equal(typeof ar.jugar, "function");
});

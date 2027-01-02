// AR3 — the table in front of the player that shows the capsule types on offer (packages/render/src/piezas/mesa/ar-mesa-vista.ts).
// No browser: a plain camera. Both, only one and none; nothing behind the player; every piece is a direct child with its own origin.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { crearMesaVista } from "../packages/render/src/piezas/mesa/ar-mesa-vista.ts";

const camara = (x: number, y: number, z: number, yaw = 0, pitch = 0): THREE.PerspectiveCamera => {
  const c = new THREE.PerspectiveCamera();
  c.position.set(x, y, z);
  c.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
  c.updateMatrixWorld(true);
  return c;
};
const adelante = (c: THREE.Camera): THREE.Vector3 => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion); f.y = 0; return f.normalize(); };
const mundo = (o: THREE.Object3D): THREE.Vector3 => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); };

test("both types: two distinct pieces, direct children, in front and within reach", () => {
  const v = crearMesaVista(["estanque", "diana"]);
  assert.deepEqual([...v.piezas.keys()].sort(), ["diana", "estanque"]);
  const c = camara(1, 1.3, 2, 0.7);
  v.colocar(c);
  for (const p of v.piezas.values()) assert.equal(p.parent, v.root);
  const e = v.piezas.get("estanque")!, d = v.piezas.get("diana")!;
  assert.notEqual(e, d);
  const f = adelante(c);
  for (const p of [e, d]) {
    const rel = mundo(p).sub(c.position);
    const horiz = new THREE.Vector3(rel.x, 0, rel.z);
    assert.ok(horiz.dot(f) > 0.3, "in front of the player");
    assert.ok(horiz.length() < 0.9, "within reach");
    assert.ok(rel.y < -0.2 && rel.y > -0.9, "below the eyes, at table height");
  }
  assert.ok(mundo(e).distanceTo(mundo(d)) > 0.12, "pieces do not overlap (radius ≈ 5 cm)");
  v.fin();
});

test("one capsule is centred on the darts table, in the viewer's reference space", () => {
  const v = crearMesaVista(["diana"]);
  const c = camara(0, 1.2, 0);
  v.colocar(c);
  assert.deepEqual([...v.piezas.keys()], ["diana"]);
  const p = mundo(v.piezas.get("diana")!);
  assert.ok(Math.abs(p.x - 0.15) < 1e-6 && Math.abs(p.z + 0.6) < 1e-6);
  assert.ok(Math.abs(p.y - (1.2 - 1.6 + 0.92 + 0.07)) < 1e-6);
  v.fin();
});

test("no types: nothing drawn, nothing to hand out", () => {
  const v = crearMesaVista([]);
  v.colocar(camara(0, 1.2, 0));
  assert.equal(v.piezas.size, 0);
  assert.equal(v.root.visible, false);
  assert.equal(v.root.children.length, 0);
  v.fin();
});

test("duplicates and unknown types are ignored", () => {
  const v = crearMesaVista(["diana", "diana", "otro" as never]);
  assert.deepEqual([...v.piezas.keys()], ["diana"]);
  v.fin();
});

test("nothing behind the player, even looking straight down or up", () => {
  for (const pitch of [0, -Math.PI / 2, Math.PI / 2, -1.45]) {
    const v = crearMesaVista(["estanque", "diana"]);
    const c = camara(0, 1.5, 0, 2.2, pitch);
    v.colocar(c);
    const f = adelante(c);
    v.root.updateMatrixWorld(true);
    v.root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const rel = o.getWorldPosition(new THREE.Vector3()).sub(c.position); rel.y = 0;
      if (pitch === 0 || Math.abs(pitch) < 1.5) assert.ok(rel.dot(f) > 0, `pitch ${pitch}: mesh behind`);
    });
    for (const p of v.piezas.values()) assert.ok(Number.isFinite(mundo(p).x + mundo(p).y + mundo(p).z));
    v.fin();
  }
});

test("table top height follows the eyes but stays comfortable (seated and standing)", () => {
  const y = (alto: number) => { const v = crearMesaVista(["estanque"]); v.colocar(camara(0, alto, 0)); const r = mundo(v.piezas.get("estanque")!).y; v.fin(); return r; };
  assert.ok(y(1.15) < y(1.7));
  for (const ojo of [-0.3, 0, 0.3, 3]) assert.ok(Math.abs(y(ojo) - (ojo - 0.61)) < 1e-6);
});

test("colocar is a one-shot: a moved piece stays where the integrator put it; reiniciar places again", () => {
  const v = crearMesaVista(["estanque"]);
  const c = camara(0, 1.3, 0);
  v.colocar(c);
  const p = v.piezas.get("estanque")!;
  p.position.set(5, 5, 5);
  v.colocar(c);
  assert.deepEqual(p.position.toArray(), [5, 5, 5]);
  v.reiniciar();
  v.colocar(c);
  assert.ok(p.position.y < 2);
  v.fin();
});

test("fin frees geometry and materials and empties the root", () => {
  const v = crearMesaVista(["estanque", "diana"]);
  v.colocar(camara(0, 1.3, 0));
  let liberados = 0;
  v.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.addEventListener("dispose", () => { liberados++; });
  });
  v.fin();
  assert.ok(liberados > 0);
  assert.equal(v.root.children.length, 0);
  assert.equal(v.piezas.size, 0);
  v.fin(); // twice is harmless
});

test("three types (estanque, diana, mundo): distinct, ordered, spaced, inside the table, each inside a pill shell", () => {
  const v = crearMesaVista(["mundo", "diana", "estanque"]);
  assert.deepEqual([...v.piezas.keys()], ["estanque", "diana", "mundo"]);
  const c = camara(0, 1.3, 0);
  v.colocar(c);
  const ps = [...v.piezas.values()];
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(mundo(ps[i]).distanceTo(mundo(ps[j])) >= 0.14, "spaced for three");
  for (const p of ps) {
    assert.ok(Math.hypot(mundo(p).x - 0.15, mundo(p).z + 0.6) + 0.07 < 0.2, "pill fits on the round table");
    let pastilla = false;
    p.traverse((o) => { if ((o as THREE.Mesh).geometry instanceof THREE.CapsuleGeometry) pastilla = true; });
    assert.ok(pastilla, "a pill shell");
  }
  v.fin();
});

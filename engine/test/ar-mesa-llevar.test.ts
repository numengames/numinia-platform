// The capsule table can be carried with both hands, exactly like the darts table (shared maths in mesa-flotante.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { enBordeDeMesa, giroDeManos, mesaLlevada, BORDE_MAX_M } from "../packages/render/src/piezas/mesa/mesa-flotante.ts";
import { crearMesaAR } from "../packages/render/src/piezas/mesa/ar-mesa.ts";
import type { ManoAR } from "../packages/render/src/ar.ts";

const cerca = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

test("rim: between 13 and 30 cm from the centre and near the top's height; the middle and far away are not the rim", () => {
  const m = { x: 1, y: 1, z: -1 };
  assert.equal(enBordeDeMesa({ x: 1.2, y: 1.02, z: -1 }, m), true);
  assert.equal(enBordeDeMesa({ x: 1.05, y: 1, z: -1 }, m), false, "over the capsules");
  assert.equal(enBordeDeMesa({ x: 1 + BORDE_MAX_M + 0.01, y: 1, z: -1 }, m), false);
  assert.equal(enBordeDeMesa({ x: 1.2, y: 1.3, z: -1 }, m), false, "too high");
});

test("carrying: translating the hands translates the table, turning them turns it about the hands' midpoint", () => {
  const desde = { pos: { x: 0, y: 1, z: 0 }, yaw: 0.5, centro: { x: 0, y: 1, z: 0.2 }, giro: 0 };
  const t = mesaLlevada(desde, { centro: { x: 0.3, y: 1.1, z: 0.2 }, giro: 0 });
  assert.ok(cerca(t.x, 0.3) && cerca(t.y, 1.1) && cerca(t.z, 0) && cerca(t.yaw, 0.5));
  const q = mesaLlevada(desde, { centro: desde.centro, giro: Math.PI / 2 });
  assert.ok(cerca(q.yaw, 0.5 + Math.PI / 2));
  // the table was 0.2 m «behind» the midpoint along z; a quarter turn about y leaves it 0.2 m along -x (three.js applyAxisAngle)
  const v = new THREE.Vector3(0, 0, -0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  assert.ok(cerca(q.x, v.x) && cerca(q.z, 0.2 + v.z));
  assert.ok(cerca(giroDeManos({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), Math.PI / 2));
});

// — the conductor —
const mano = (p: THREE.Vector3, cerrada: boolean, lado: string): ManoAR => ({ lado, grip: new THREE.Matrix4().setPosition(p), mano: true, pinza: p.clone(), cerrada });
function montar() {
  const dichas: string[] = [];
  const mesa = crearMesaAR({ tipos: ["estanque", "diana", "mundo"], ingles: true, anunciar: (s) => dichas.push(s), abrir: async () => true });
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld(true);
  mesa.update(0.016, cam);
  const top = mesa.root.getObjectByName("ar-mesa-vista")!.children.find((o) => !o.name.startsWith("pieza-"))!;
  const pieza = (t: string) => mesa.root.getObjectByName(`pieza-${t}`)!.position.clone();
  return { mesa, cam, dichas, top, pieza };
}
const rim = (c: THREE.Vector3, dx: number) => c.clone().add(new THREE.Vector3(dx, 0.01, 0.0));

test("both hands closed on the rim carry the table and its capsules; letting go leaves them there; the capsules are not taken", () => {
  const { mesa, top, pieza } = montar();
  top.updateMatrixWorld(true);
  const c0 = top.position.clone(), antes = pieza("estanque"), y0 = antes.clone().sub(c0);
  const L = rim(c0, -0.2), R = rim(c0, 0.2); // the rim at its sides, away from the capsules
  mesa.mandos!([mano(L, false, "left"), mano(R, false, "right")], 0);
  mesa.mandos!([mano(L, true, "left"), mano(R, true, "right")], 16);
  const paso = new THREE.Vector3(0.4, 0.1, -0.3);
  for (let i = 1; i <= 5; i++) mesa.mandos!([mano(L.clone().addScaledVector(paso, i / 5), true, "left"), mano(R.clone().addScaledVector(paso, i / 5), true, "right")], 16 + i * 16);
  assert.ok(top.position.distanceTo(c0.clone().add(paso)) < 1e-6, "the table went with the hands");
  assert.ok(pieza("estanque").sub(top.position).distanceTo(y0) < 1e-6, "the capsule stayed in its place on the top");
  // one hand opens: the table stays where it is
  mesa.mandos!([mano(L.clone().add(paso), false, "left"), mano(R.clone().add(paso), true, "right")], 200);
  mesa.mandos!([mano(L.clone().add(paso).add(new THREE.Vector3(1, 0, 0)), false, "left"), mano(R.clone().add(paso).add(new THREE.Vector3(1, 0, 0)), true, "right")], 216);
  assert.ok(top.position.distanceTo(c0.clone().add(paso)) < 1e-6, "left alone");
});

test("a capsule still goes into the hand that closes ON it, and one hand on the rim carries nothing (it says «other hand too»)", () => {
  const { mesa, top, pieza, dichas } = montar();
  const c0 = top.position.clone(), p = pieza("estanque");
  mesa.mandos!([mano(p, false, "right")], 0); mesa.mandos!([mano(p, true, "right")], 16);
  mesa.mandos!([mano(p.clone().add(new THREE.Vector3(0.05, 0, 0)), true, "right")], 32);
  assert.ok(pieza("estanque").x > p.x + 0.04, "the capsule followed the hand");
  mesa.mandos!([mano(p, false, "right")], 48); // put down
  const L = rim(c0, -0.2);
  mesa.mandos!([mano(L, false, "left")], 100); mesa.mandos!([mano(L, true, "left")], 116);
  mesa.mandos!([mano(L.clone().add(new THREE.Vector3(0.5, 0, 0)), true, "left")], 132);
  assert.ok(top.position.distanceTo(c0) < 1e-9, "one hand alone does not move the table");
  assert.ok(dichas.includes("Other hand too"), JSON.stringify(dichas));
});

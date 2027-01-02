// dorso (CAR1, A11-M1): a plane with writing reads right from both sides: FrontSide, two faces in ONE mesh (one draw call).
// Checked with real rays (no GPU): the texture's U must run left→right for a viewer on EITHER side.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { conDorso } from "../packages/render/src/dorso.ts";
import { hojaViva, plano as planoMedio } from "../packages/render/src/medios.ts";

const planoPrueba = (ancho = 2) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.scale.set(ancho, 1, 1); m.name = "cartel";
  return m;
};
/** The uv.x a viewer at `desde` looking at `hacia` sees where the ray meets the sign (null = nothing drawn there). */
const uvX = (raiz: THREE.Object3D, desde: THREE.Vector3, hacia: THREE.Vector3): { x: number; nombre: string } | null => {
  raiz.updateMatrixWorld(true);
  const r = new THREE.Raycaster(desde, hacia.clone().sub(desde).normalize());
  const h = r.intersectObject(raiz, true)[0];
  return h && h.uv ? { x: h.uv.x, nombre: h.object.name } : null; // the nearest face answering, front side only
};

test("conDorso: the plane is FrontSide and both faces are one mesh (one draw call)", () => {
  const m = planoPrueba();
  assert.equal(conDorso(m), m);
  assert.equal((m.material as THREE.Material).side, THREE.FrontSide);
  assert.equal(m.children.length, 0);
  assert.equal(m.geometry.index!.count, 12);
  assert.equal((m.geometry as THREE.PlaneGeometry).parameters.width, 1);
});

test("conDorso: from the front and from behind the text runs left to right (never mirrored)", () => {
  const m = conDorso(planoPrueba(2)); m.position.set(5, 1, 3); m.rotation.y = 0.6;
  const g = new THREE.Group(); g.add(m); g.updateMatrixWorld(true);
  const cara = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);       // where the front looks
  const lado = new THREE.Vector3(1, 0, 0).applyQuaternion(m.quaternion);       // the sign's own +x (its right, seen from the front)
  const centro = m.position.clone();
  // a viewer in front: the point on the sign's own right (+0.4 of a 2 m plane) is on HIS right, uv.x > .5
  const delante = centro.clone().addScaledVector(cara, 4), punto = centro.clone().addScaledVector(lado, 0.8);
  const f = uvX(g, delante, punto)!;
  assert.equal(f.nombre, "cartel"); assert.ok(Math.abs(f.x - 0.9) < 1e-6, `front uv.x ${f.x}`);
  // a viewer behind: the same point is on HIS left, so uv.x must be small (.1): text starts at his left edge
  const detras = centro.clone().addScaledVector(cara, -4);
  const b = uvX(g, detras, punto)!;
  assert.equal(b.nombre, "cartel"); assert.ok(Math.abs(b.x - 0.1) < 1e-6, `back uv.x ${b.x}`);
  // and the point on the sign's own LEFT is on his right: uv.x large
  const izq = uvX(g, detras, centro.clone().addScaledVector(lado, -0.8))!;
  assert.ok(Math.abs(izq.x - 0.9) < 1e-6, `back uv.x on his right ${izq.x}`);
});

test("conDorso: only ONE face answers from each side (no doubled draw, no overlap of two faces)", () => {
  const m = conDorso(planoPrueba()); const g = new THREE.Group(); g.add(m); g.updateMatrixWorld(true);
  const dev = (z: number) => new THREE.Raycaster(new THREE.Vector3(0.3, 0.1, z), new THREE.Vector3(0, 0, -Math.sign(z))).intersectObject(g, true);
  assert.equal(dev(3).length, 1); assert.equal(dev(-3).length, 1);
});

test("conDorso: `separacion` puts the back behind a board the front is stuck on", () => {
  const m = conDorso(planoPrueba(), 0.07);
  m.geometry.computeBoundingBox();
  assert.ok(Math.abs(m.geometry.boundingBox!.min.z + 0.07) < 1e-6 && Math.abs(m.geometry.boundingBox!.max.z) < 1e-6);
});

test("a picture or a screen of the world (medios.plano) has a readable back and keeps its proportion", () => {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const m = planoMedio(tex, 3);
  assert.equal(m.scale.x, 3); assert.equal(m.children.length, 0);
  assert.equal((m.material as THREE.MeshBasicMaterial).side, THREE.FrontSide);
  assert.equal((m.material as THREE.MeshBasicMaterial).map, tex);
  const g = new THREE.Group(); g.add(m); g.updateMatrixWorld(true);
  const detras = uvX(g, new THREE.Vector3(0, 0, -4), new THREE.Vector3(1.2, 0, 0))!;   // 1.2 m to the sign's +x of a 3 m wide plane
  assert.ok(Math.abs(detras.x - 0.1) < 1e-6, `back uv.x ${detras.x}`);
});

test("a live picture on a video screen: one face answers from each side, never the mirrored one", () => {
  const hoja = hojaViva(planoMedio(new THREE.Texture(), 1).geometry, new THREE.Texture()); hoja.updateMatrixWorld(true);
  for (const lado of [1, -1]) { // a viewer in front and one behind: what is on his right is the picture's right
    const r = new THREE.Raycaster(new THREE.Vector3(0.3 * lado, 0, 3 * lado), new THREE.Vector3(0, 0, -lado)).intersectObject(hoja);
    assert.equal(r.length, 1); assert.ok(Math.abs(r[0].uv!.x - 0.8) < 1e-6, `uv.x ${r[0].uv!.x}`);
  }
});

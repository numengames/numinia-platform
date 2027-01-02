// avatares-fundido (DSH3): the body's opacity is a transparent twin of each material, swapped in only while below 1 and never touching the file's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { limpiar, ponerOpacidad, preparar } from "../packages/render/src/avatares-fundido.ts";

function cuerpo() {
  const m1 = new THREE.MeshLambertMaterial({ color: 0xff0000, name: "piel" }), m2 = new THREE.MeshLambertMaterial({ color: 0x00ff00, name: "ropa" });
  const g = new THREE.BoxGeometry(1, 1, 1);
  const raiz = new THREE.Group(), a = new THREE.Mesh(g, m1), b = new THREE.Mesh(g, [m1, m2]);
  raiz.add(a, b);
  return { raiz, a, b, m1, m2 };
}

test("cuerpo: opacity below 1 swaps in transparent twins; 1 puts the file's own materials back", () => {
  const { raiz, a, b, m1, m2 } = cuerpo();
  ponerOpacidad(raiz, 0.5);
  const ga = a.material as THREE.Material, gb = b.material as THREE.Material[];
  assert.notEqual(ga, m1); assert.equal(ga.transparent, true); assert.equal(ga.opacity, 0.5);
  assert.equal(gb[0], ga, "one twin per material, shared inside the copy"); assert.notEqual(gb[1], m2);
  assert.equal(m1.transparent, false); assert.equal(m1.opacity, 1); assert.equal(m2.opacity, 1, "the file's own are never touched");
  ponerOpacidad(raiz, 0.2); assert.equal(a.material, ga, "the same twin: no new material per frame"); assert.equal(ga.opacity, 0.2);
  ponerOpacidad(raiz, 1);
  assert.equal(a.material, m1); assert.deepEqual(b.material, [m1, m2]);
});

test("cuerpo: `preparar` makes the twins without leaving them on the body; `limpiar` frees them", () => {
  const { raiz, a, m1 } = cuerpo();
  const mats = preparar(raiz);
  assert.equal(mats.length, 2); assert.equal(a.material, m1);
  ponerOpacidad(raiz, 0.5); const g = a.material as THREE.Material; let libre = 0; g.addEventListener("dispose", () => libre++);
  limpiar(raiz, true);
  assert.equal(a.material, m1); assert.equal(libre, 1);
  ponerOpacidad(raiz, 0.5); assert.notEqual(a.material, g, "rebuilt after being freed");
  (raiz.userData.fundidoLimpiar as (l: boolean) => void)(false); assert.equal(a.material, m1, "the hook the avatar code calls when a copy is pooled");
});

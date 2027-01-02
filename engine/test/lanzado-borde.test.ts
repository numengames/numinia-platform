// CPH1: every flying capsule carries a light back-face rim (reads over water) and keeps its own colour.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearLanzados } from "../packages/render/src/lanzado.ts";

test("lanzado: each flight mesh has one shared white back-face rim child, colour untouched", () => {
  const mundo = new THREE.Group();
  const l = crearLanzados({ world: mundo });
  const mallas = mundo.children as THREE.Mesh[];
  assert.ok(mallas.length > 0);
  const bordes = mallas.map((m) => m.children);
  for (const b of bordes) assert.equal(b.length, 1);
  const mat = (bordes[0][0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
  assert.equal(mat.side, THREE.BackSide);
  assert.equal(mat.color.getHex(), 0xffffff);
  assert.ok(bordes[0][0].scale.x > 1);
  for (const b of bordes) assert.equal((b[0] as THREE.Mesh).material, mat, "one material for all rims");
  l.poner({ x0: 0, y0: 1.5, z0: 0, x1: 6, y1: 0.2, z1: 0, ms: 400, color: 0x2aa198 }, 0);
  l.actualizar(100);
  const viva = mallas.find((m) => m.visible)!;
  assert.equal((viva.material as THREE.MeshBasicMaterial).color.getHex(), 0x2aa198, "capsule colour is the kind's, not the rim's");
  l.actualizar(5000);
  assert.equal(mallas.some((m) => m.visible), false, "rim hides with the capsule when the flight ends");
});

// The floating darts table: built without a document, placed like the AR darts place it.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearMesaFlotante, colocarMesaFlotante, ALTO_MESA, OJOS_M, MESA_DELANTE_M, MESA_DERECHA_M } from "../packages/render/src/piezas/mesa/mesa-flotante.ts";
import * as dardos from "../packages/render/src/piezas/dardos/dardos.ts";

test("builds in Node, visible, with its neon and floor light", () => {
  const { mesa, neonMesa, luzSuelo } = crearMesaFlotante();
  assert.equal(mesa.visible, true);
  assert.equal(luzSuelo.visible, false);
  assert.equal(neonMesa.parent, mesa);
  assert.equal(mesa.children.length, 6); // top, underside, gold ring, neon, glow, cone
  assert.equal(mesa.children.filter((c) => (c as THREE.Mesh).isMesh).length, 6);
});

test("constants are re-exported by dardos", () => {
  assert.equal(dardos.ALTO_MESA, ALTO_MESA);
  assert.equal(dardos.OJOS_M, OJOS_M);
  assert.equal(dardos.MESA_DELANTE_M, MESA_DELANTE_M);
  assert.equal(dardos.MESA_DERECHA_M, MESA_DERECHA_M);
});

test("placed ahead and to the right, at the table height, facing back at you", () => {
  const { mesa } = crearMesaFlotante();
  const ojo = new THREE.Vector3(1, 1.7, 2);
  colocarMesaFlotante(mesa, ojo, new THREE.Vector3(0, 0, -1));
  assert.ok(Math.abs(mesa.position.x - (1 + MESA_DERECHA_M)) < 1e-9);
  assert.ok(Math.abs(mesa.position.z - (2 - MESA_DELANTE_M)) < 1e-9);
  assert.ok(Math.abs(mesa.position.y - (1.7 - OJOS_M + ALTO_MESA)) < 1e-9);
  assert.ok(Math.abs(mesa.rotation.y) < 1e-9); // N = +z in the darts: atan2(0, 1) = 0
});

test("left-hander leans left; a near board pulls the table in; matches the darts' formula", () => {
  const { mesa } = crearMesaFlotante();
  const ojo = new THREE.Vector3(0, 1.6, 0);
  colocarMesaFlotante(mesa, ojo, new THREE.Vector3(0, 0, -1), true);
  assert.ok(mesa.position.x < 0);
  colocarMesaFlotante(mesa, ojo, new THREE.Vector3(0, 0, -1), false, 0.9); // 0.9 - 0.5 = 0.4 ahead
  assert.ok(Math.abs(mesa.position.z + 0.4) < 1e-9);
  colocarMesaFlotante(mesa, ojo, new THREE.Vector3(0, 0, -1), false, 0.1); // never under 0.3
  assert.ok(Math.abs(mesa.position.z + 0.3) < 1e-9);
  // oblique board normal N, the old inline maths
  const N = new THREE.Vector3(0.6, 0, 0.8), V = new THREE.Vector3(-2, 1.5, -3);
  const derecha = new THREE.Vector3(-N.z, 0, N.x).negate();
  const delante = Math.min(MESA_DELANTE_M, Math.max(0.3, Math.hypot(ojo.x - V.x, ojo.z - V.z) - 0.5));
  colocarMesaFlotante(mesa, ojo, new THREE.Vector3(-N.x, 0, -N.z), false, Math.hypot(ojo.x - V.x, ojo.z - V.z));
  assert.ok(Math.abs(mesa.position.x - (-N.x * delante + derecha.x * MESA_DERECHA_M)) < 1e-9);
  assert.ok(Math.abs(mesa.position.z - (-N.z * delante + derecha.z * MESA_DERECHA_M)) < 1e-9);
  assert.ok(Math.abs(mesa.rotation.y - Math.atan2(N.x, N.z)) < 1e-9);
});

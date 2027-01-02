// Contact shadows: the rules (contacto-politica.ts) and the instanced patch over a tiny scene (contacto.ts), without a GPU.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { ALTO_MAX_M, COLA_MAX_M, colaDe, contactoDe, porDistancia } from "../packages/render/src/contacto-politica.ts";
import { crearContacto } from "../packages/render/src/contacto.ts";
import type { Slot } from "../packages/render/src/vista/ranura.ts";

test("contact fades with height and is lighter where the shadow map draws", () => {
  assert.ok(contactoDe(0, false).fuerza > contactoDe(0, true).fuerza);
  assert.ok(contactoDe(0.5, false).fuerza < contactoDe(0, false).fuerza);
  assert.equal(contactoDe(ALTO_MAX_M, false).fuerza, 0);
  assert.equal(porDistancia(25, 25), 0); assert.equal(porDistancia(1, 25), 1);
});
test("the projection follows the light: none overhead or in the dark, capped when low", () => {
  assert.equal(colaDe(1.7, 1, 3).fuerza, 0);
  assert.equal(colaDe(1.7, 0.7, 0).fuerza, 0);
  assert.equal(colaDe(1.7, 0.05, 3).largo, COLA_MAX_M);
});

function escena() {
  const world = new THREE.Group(), sol = new THREE.DirectionalLight(0xffffff, 3), yo = new THREE.Mesh();
  yo.position.set(0, 0.85, 0);
  const grupo = (g: THREE.BufferGeometry, x: number, y: number): Slot => {
    const group = new THREE.Group(); group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial())); group.position.set(x, y, 0); world.add(group);
    return { group, want: {}, model: "m", loaded: true, failed: false } as unknown as Slot;
  };
  const caja = grupo(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), 3, 0);
  const things = new Map([["caja", caja], ["suelo", grupo(new THREE.BoxGeometry(20, 1, 20), 0, 0)], ["alta", grupo(new THREE.BoxGeometry(1, 1, 1), 5, 9)]]);
  const estado = { plano: true };
  const c = crearContacto({ world, camara: () => new THREE.PerspectiveCamera(), nivel: () => "C", things, others: new Map(), yo: () => yo, ausente: () => false,
    suelo: () => 0, asentar: () => 0, cajas: () => null, terreno: () => null, plano: () => estado.plano, sol, luzDir: new THREE.Vector3(0.6, 0.8, 0) });
  return { c, sol, yo, caja, estado, things, grupo };
}
test("one patch per grounded body, plus its projection only without live shadows; floors and flying things leave none", () => {
  const { c, sol, estado } = escena();
  c.actualizar(); assert.equal(c.estado().manchas, 4); // you and the box, two each
  sol.castShadow = true; c.actualizar(); assert.equal(c.estado().manchas, 2);
  estado.plano = false; c.actualizar(); assert.equal(c.estado().manchas, 0); // a world without floor: no shadow on the void
});
test("nothing is uploaded while nothing moves", () => {
  const { c, yo } = escena();
  c.actualizar(); const n = c.estado().escrituras;
  c.actualizar(); c.actualizar(); assert.equal(c.estado().escrituras, n);
  yo.position.x = 1; c.actualizar(); assert.equal(c.estado().escrituras, n + 1);
});
test("a skinned model far from the origin leaves its patch under itself, and breathing neither measures nor uploads", () => {
  const { c, caja } = escena();
  const g = new THREE.BoxGeometry(0.6, 1, 0.6).translate(0, 0.5, 0), k = g.attributes.position.count, hueso = new THREE.Bone();
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(k * 4), 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: k * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); m.add(hueso); m.bind(new THREE.Skeleton([hueso]));
  caja.group.clear(); caja.group.add(m); caja.group.position.set(9, 0, 4);
  c.actualizar();
  const a = c.malla.instanceMatrix.array, xs = Array.from({ length: c.estado().manchas }, (_, i) => [a[i * 16 + 12], a[i * 16 + 14]]);
  assert.ok(xs.some(([x, z]) => Math.hypot(x - 9, z - 4) < 0.01), JSON.stringify(xs));
  const n = c.estado().escrituras; caja.group.scale.y = 1.012; c.actualizar(); assert.equal(c.estado().escrituras, n);
});
test("past the cap the near things keep their contact, whatever order they came in", () => {
  const { c, things, grupo } = escena(), geo = new THREE.BoxGeometry(0.5, 0.5, 0.5).translate(0, 0.25, 0);
  things.clear();
  for (let i = 0; i < 60; i++) things.set(`lejos${i}`, grupo(geo, 18, 0));
  things.set("cerca", grupo(geo, 2, 0)); c.actualizar();
  const a = c.malla.instanceMatrix.array;
  assert.equal(c.estado().manchas, 64);
  assert.ok(Array.from({ length: 64 }, (_, i) => a[i * 16 + 12]).some((x) => Math.abs(x - 2) < 0.01));
});

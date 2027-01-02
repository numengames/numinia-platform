import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearReactivoPerezoso } from "../packages/render/src/reactivo-cargador.ts";
import * as rings from "../packages/render/src/reactivo.ts";
import { crearEstelaHierba } from "../packages/render/src/naturaleza/estela-hierba.ts";
import { vestirFlujo } from "../packages/render/src/flujo.ts";
import { crearTelas } from "../packages/render/src/telas.ts";
import { liberarCopia } from "../packages/render/src/modelos-cache.ts";

const env = { nivel: () => "D" as const, reducido: () => false };
const surface = { naturaleza: { estanque: null }, elementos: { hayAgua: () => false, aguaEn: () => undefined }, caminos: { hay: () => false, sobre: () => null } };

test("the lazy loader does not poll dry land while idle and detects water after moving", async () => {
  const yo = { x: 0, z: 0 };
  let probes = 0, loads = 0;
  const r = crearReactivoPerezoso({ ...surface, padre: new THREE.Group(), activo: () => true, nivel: () => "C", quieto: () => false, yo: () => yo,
    sim: x => { probes++; return x >= 1 ? 0 : undefined; } }, async () => { loads++; return rings; });
  r.actualizar(1 / 60);
  const initial = probes;
  for (let i = 0; i < 600; i++) r.actualizar(1 / 60);
  assert.equal(probes - initial, 0);
  yo.x = 1; r.actualizar(1 / 60); await Promise.resolve();
  assert.equal(loads, 1);
  r.actualizar(1 / 60); yo.x = 2; r.actualizar(1 / 60);
  assert.equal(r.ocupado(), true);
});

test("a new player sample cannot complete a previous player's water step", () => {
  let feet: { x: number; z: number } | null = { x: 0, z: 0 };
  const r = rings.crearReactivo({ ...surface, padre: new THREE.Group(), nivel: () => "A", quieto: () => false, yo: () => feet, sim: () => 0 });
  r.actualizar(0.01); feet = null; r.actualizar(0.01); feet = { x: 1, z: 0 }; r.actualizar(0.01);
  assert.equal(r.estado().vivas, 0);
  feet.x++; r.actualizar(0.01); assert.equal(r.estado().vivas, 1);
  r.dispose();
});

test("grass immediately drops excess slots on downgrade and clears a disconnected trail", () => {
  const wake = crearEstelaHierba(), feet = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 4; i++) { feet.x++; wake.movers(feet, 0.01, "A"); }
  assert.equal(wake.movers(feet, 0.01, "B").length, 3);
  feet.x += 8;
  assert.equal(wake.movers(feet, 0.01, "B").length, 1);
  assert.equal(wake.ocupado(), false);
});

test("zero emission does not displace a visible flow from the low tier budget", () => {
  const materials = [0, 1, 1].map(intensidad => {
    const m = new THREE.MeshStandardMaterial(); m.userData.flujo = { tipo: "datos", intensidad }; return m;
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), materials);
  vestirFlujo(mesh, env);
  assert.deepEqual(mesh.material.map((m, i) => m !== materials[i]), [false, true, true]);
});

const fabric = { color: "linen.webp", normal: "", metros: 1, rugosidad: 0.9, brillo: 0 };
const wardrobe = () => crearTelas({ nivel: env.nivel, catalogo: async () => ({ linen: fabric }), url: f => f });
test("cloth preserves separate flow and plain groups, sharing and releasing the map", async t => {
  const texture = new THREE.Texture();
  t.mock.method(THREE.TextureLoader.prototype, "loadAsync", async () => texture);
  const marked = new THREE.MeshStandardMaterial(), plain = new THREE.MeshStandardMaterial();
  marked.userData.flujo = "electricidad";
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), [marked, plain, marked, plain, marked, plain]);
  vestirFlujo(mesh, env); mesh.userData.propio = mesh.material;
  const w = wardrobe();
  await w.poner(mesh, "linen", mesh, [1, 1, 1], "key");
  assert.ok(Array.isArray(mesh.material));
  const [a, b, c] = mesh.material;
  assert.equal(a, c); assert.notEqual(a, b);
  assert.equal(a.map, texture); assert.equal(b.map, texture);
  assert.equal(a.userData.flujo, "electricidad"); assert.equal(b.userData.flujo, undefined);
  let freed = 0;
  for (const resource of [a, b, texture]) resource.addEventListener("dispose", () => freed++);
  let geometryReleases = 0;
  mesh.geometry.addEventListener("dispose", () => geometryReleases++);
  liberarCopia(mesh, w.quitar);
  assert.equal(freed, 3); assert.equal(geometryReleases, 1);
  assert.equal(mesh.material, mesh.userData.propio);
});

test("cancelling the last pending fabric request leaves no texture behind", async t => {
  let freed = 0;
  const texture = new THREE.Texture(); texture.addEventListener("dispose", () => freed++);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry()), w = wardrobe();
  t.mock.method(THREE.TextureLoader.prototype, "loadAsync", async () => { w.quitar(mesh); return texture; });
  await w.poner(mesh, "linen", mesh, [1, 1, 1], "key");
  assert.equal(w.estado().texturas, 0); assert.equal(freed, 1);
});

test("a cancelled request cannot release a fabric another mesh is still loading", async t => {
  const first = new THREE.Mesh(new THREE.BoxGeometry()), second = new THREE.Mesh(new THREE.BoxGeometry());
  const texture = new THREE.Texture(), w = wardrobe();
  let freed = 0;
  texture.addEventListener("dispose", () => freed++);
  t.mock.method(THREE.TextureLoader.prototype, "loadAsync", async () => { await Promise.resolve(); w.quitar(first); return texture; });
  await Promise.all([first, second].map(m => w.poner(m, "linen", m, [1, 1, 1], "key")));
  assert.equal(w.estado().mallas, 1); assert.equal(freed, 0);
  w.quitar(second); assert.equal(freed, 1);
});

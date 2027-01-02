import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { leerFlujo, PERIODO_S, HZ_MAX } from "../packages/render/src/flujo-politica.ts";
import { vestirSiMarcado } from "../packages/render/src/flujo-marca.ts";
import { materialAvatar } from "../packages/render/src/avatar-material.ts";
import { crearRelojFlujo } from "../packages/render/src/flujo.ts";
import { crearHerramientas } from "../packages/render/src/vista/herramientas-modelos.ts";

test("both effects reverse without exceeding the pulse cap, and pause independently of brightness", () => {
  for (const tipo of ["datos", "electricidad"]) {
    const config = { tipo, sentido: -1, intensidad: 0.4, velocidad: 4, paso: 0.1 };
    const reverse = leerFlujo(JSON.stringify(config))!;
    const paused = leerFlujo({ ...config, pausa: true })!;
    assert.deepEqual([reverse.hz, paused.hz, paused.intensidad], [-HZ_MAX, 0, 0.4]);
    assert.equal(leerFlujo({ ...config, sentido: 0, pausa: "true" })!.hz, HZ_MAX);
    assert.equal(leerFlujo({ ...config, velocidad: 0 })!.hz, 0);
    const cycles = leerFlujo({ ...config, velocidad: 0.77, paso: 1.3 })!.hz * PERIODO_S;
    assert.ok(cycles < 0 && Math.abs(cycles - Math.round(cycles)) < 1e-9);
  }
});

test("switching tier or motion preference freezes the last phase without catching up on resume", () => {
  let reduced = false, tier: "B" | "D" = "B";
  const clock = crearRelojFlujo({ nivel: () => tier, reducido: () => reduced });
  assert.equal(clock(19500), 19.5);
  reduced = true;
  assert.equal(clock(19600), 19.5);
  tier = "D"; reduced = false;
  assert.equal(clock(42000), 19.5);
  tier = "B";
  assert.equal(clock(43000), 19.5);
  assert.equal(clock(44000), 0.5);
});

const count = (root: THREE.Object3D) => {
  let n = 0;
  root.traverse(o => { if ((o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>).material?.emissiveNode) n++; });
  return n;
};

test("two model loaders apply their own budgets to the same glTF bytes", async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [0, 1, 2].map(material => ({ attributes: { POSITION: 0 }, material })) }],
    materials: [0, 1, 2].map(i => ({ extras: { flujo: { tipo: "datos", sentido: -1, pausa: i === 1 } } })),
    accessors: [{ componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0, 0, 0] }],
  })).buffer;
  const load = async (tier: "A" | "D") => {
    const loader = await crearHerramientas({ nivel: () => tier, leer: async () => bytes })();
    return count((await loader.load("/a/local.glb")).scene);
  };
  assert.deepEqual(await Promise.all([load("D"), load("A")]), [2, 3]);
});

test("avatar clothing uses the view budget and keeps the paused declaration on the fabric twin", async () => {
  const config = { tipo: "electricidad", pausa: true, sentido: -1, intensidad: 0.7 };
  const source = new THREE.MeshStandardMaterial(); source.userData.flujo = config;
  const group = new THREE.Group().add(...[1, 2, 3].map(() => new THREE.Mesh(new THREE.BoxGeometry(), materialAvatar(source))));
  await vestirSiMarcado(group, { nivel: () => "D", reducido: () => false });
  assert.equal(count(group), 2);
  const clothed = (group.children[0] as THREE.Mesh).material as import("../packages/render/src/flujo.ts").Fluyente;
  const base = new THREE.MeshStandardMaterial();
  const twin = clothed.sobre!(base);
  assert.deepEqual(twin.userData.flujo, config);
  assert.equal(base.userData.flujo, undefined);
  assert.equal(clothed.sobre!(base), twin);
  let released = 0; twin.addEventListener("dispose", () => released++);
  clothed.dispose(); base.dispose(); assert.equal(released, 1);
});

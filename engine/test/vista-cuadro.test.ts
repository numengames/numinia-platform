// What a drawn frame of the 3D view leaves out or instances (packages/render/src/vista/ahorro-cuadro.ts and lotes.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearInstancias } from "../packages/render/src/vista/lotes.ts";
import { crearAhorroCuadro, type ContextoAhorro } from "../packages/render/src/vista/ahorro-cuadro.ts";

test("fog hides and capsules are instanced only while the frame is drawn", () => {
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  scene.add(world); scene.fog = new THREE.Fog(0xffffff, 10, 50);
  const geo = new THREE.BoxGeometry(1, 1.7, 1), mat = new THREE.MeshStandardMaterial();
  const persona = (x: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, 0.85, 0); world.add(m); return m; };
  const others = new Map([1, 2, 3, 4].map((id) => [id, persona(id)])), lejana = persona(500);
  others.set(9, lejana);
  const things: ContextoAhorro["things"] = new Map();
  const instancias = crearInstancias({
    world, things, hitos: [], pillarGeo: geo, bodyGeo: geo, otherMat: mat, others, multitud: false, movil: false, enXR: () => false,
    getTools: (() => Promise.reject(new Error("not needed"))), assetUrl: (m) => m, enVuelo: () => 0, enEdicion: () => null,
  });
  const ahorro = crearAhorroCuadro({
    scene, world, mira: () => camera, things, selfMesh: persona(0), others, instancias,
    avs: { raices: () => [], raiz: () => undefined } as unknown as ContextoAhorro["avs"],
    letreros: { tags: new Map() } as unknown as ContextoAhorro["letreros"],
    tele: { paraCada: () => {} } as unknown as ContextoAhorro["tele"], vigilarGrupo: () => {},
  });
  ahorro.antes();
  assert.deepEqual(ahorro.ultimo(), { lejos: 50, niebla: 1, instanciadas: 4, lotes: 1 });
  assert.deepEqual([...others.values()].map((m) => m.visible), [false, false, false, false, false]);
  assert.deepEqual(instancias.raices().map((r) => r.visible), [true, true]);
  ahorro.despues();
  assert.deepEqual([...others.values()].map((m) => m.visible), [true, true, true, true, true]);
  assert.deepEqual(instancias.raices().map((r) => r.visible), [false, false]);
  assert.equal(instancias.multitud().estado, "dormida");
});

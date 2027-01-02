// The sun's shadow box: stable in whole texels, leaning into the view, biased by texel size, untouched without shadows.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearEntorno } from "../packages/render/src/entorno.ts";
import { SOMBRA_PX } from "../packages/render/src/calidad.ts";
import { SOMBRA_ADELANTO, SOMBRA_LADO_M, centroSombra, sesgoNormal } from "../packages/render/src/entorno-sombra.ts";

/** Coordinates of a point on the two axes of the shadow map, in texels, exactly as three's light camera sees them. */
function enTexels(p: THREE.Vector3, luz: THREE.Vector3, lado: number, px: number): number[] {
  const m = new THREE.Matrix4().lookAt(luz, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const x = new THREE.Vector3(), y = new THREE.Vector3();
  m.extractBasis(x, y, new THREE.Vector3());
  return [p.dot(x), p.dot(y)].map((v) => v / ((2 * lado) / px));
}
const entero = (v: number) => Math.abs(v - Math.round(v)) < 1e-6;

test("the box centre stays on the shadow map's texel grid, for any light, and near the focus", () => {
  const luces = [new THREE.Vector3(0.5, 0.8, 0.3), new THREE.Vector3(-0.9, 0.06, 0.4), new THREE.Vector3(0, 1, 0)].map((v) => v.normalize());
  for (const luz of luces) for (let i = 0; i < 20; i++) {
    const foco = { x: 12.3 + i * 0.017, z: -7.1 + i * 0.031 }, c = centroSombra(foco, { x: 0, z: 0 }, luz, 30, 1024);
    assert.ok(enTexels(c, luz, 30, 1024).every(entero), `off the grid: ${enTexels(c, luz, 30, 1024)}`);
    assert.ok(Math.hypot(c.x - foco.x, c.y, c.z - foco.z) <= (60 / 1024) * Math.SQRT1_2 + 1e-9);
  }
});

test("the box leans towards the view and not at all when looking straight down", () => {
  const luz = new THREE.Vector3(0.5, 0.8, 0.3).normalize(), foco = { x: 0, z: 0 };
  const delante = centroSombra(foco, { x: 0, z: -1 }, luz, 30, 1024);
  assert.ok(Math.abs(delante.z + 30 * SOMBRA_ADELANTO) < 0.1);
  assert.ok(centroSombra(foco, { x: 0, z: 0 }, luz, 30, 1024).length() < 1e-9);
});

test("the normal bias grows with the texel and keeps the middle quality at about what it was", () => {
  const b = (["baja", "media", "alta"] as const).map((q) => sesgoNormal(SOMBRA_LADO_M[q], SOMBRA_PX[q]));
  assert.ok(b[0]! > b[1]! && b[1]! > b[2]!);
  assert.ok(Math.abs(b[1]! - 0.03) < 0.002);
});

function banco(mobile: boolean) {
  const renderer = { shadowMap: { enabled: false }, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1, xr: { isPresenting: false } };
  const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
  const sun = new THREE.DirectionalLight(), camera = new THREE.PerspectiveCamera(); // looks towards −z
  const e = crearEntorno({ renderer: renderer as never, scene, world, camera, hemi: new THREE.HemisphereLight(), sun,
    ground: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial()), grid: new THREE.Object3D(), hitos: [], aparato: { mobile }, fichero: (x) => x, foco: () => ({ x: 5, z: 5 }) });
  e.aplicar({ solAltura: 45, solRumbo: 30 });
  e.actualizar();
  return { e, sun };
}

test("without shadows the sun sits exactly on the focus, as before", () => {
  const { e, sun } = banco(true);
  assert.equal(sun.castShadow, false);
  assert.deepEqual(sun.target.position.toArray(), [5, 0, 5]);
  assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(e.luzDir.clone().multiplyScalar(80)) < 1e-9);
});

test("with shadows the box follows each quality and the light keeps its direction", () => {
  const { e, sun } = banco(false);
  for (const q of ["media", "alta", "baja"] as const) {
    e.calidad({ sombras: q }); e.actualizar();
    const c = sun.shadow.camera as THREE.OrthographicCamera;
    assert.equal(c.right, SOMBRA_LADO_M[q]);
    assert.equal(sun.shadow.mapSize.x, SOMBRA_PX[q]);
    assert.equal(sun.shadow.normalBias, sesgoNormal(SOMBRA_LADO_M[q], SOMBRA_PX[q]));
    assert.ok(sun.target.position.z < 5 - SOMBRA_LADO_M[q] * SOMBRA_ADELANTO + 0.2);
    assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(e.luzDir.clone().multiplyScalar(80)) < 1e-9);
  }
  e.calidad({ sombras: "no" }); e.actualizar();
  assert.deepEqual(sun.target.position.toArray(), [5, 0, 5]);
});

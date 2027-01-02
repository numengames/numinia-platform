// `luz.ambienteSinHdr`: the fill of the tiers drawn without HDR light, apart from `ambiente`. Absent or 0 = as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearEntorno } from "../packages/render/src/entorno.ts";
import { validarEntorno, aFichero, porDefecto } from "../features/entorno/esquema.ts";

function banco() {
  const renderer = { shadowMap: { enabled: false }, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1, xr: { isPresenting: false } };
  const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
  const hemi = new THREE.HemisphereLight();
  const e = crearEntorno({ renderer: renderer as never, scene, world, camera: new THREE.PerspectiveCamera(), hemi, sun: new THREE.DirectionalLight(),
    ground: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial()), grid: new THREE.Object3D(), hitos: [], aparato: { mobile: false }, fichero: (x) => x, foco: () => null });
  return { e, scene, hemi };
}
const luces = (datos: Record<string, unknown>, nivel: "A" | "B" | "C" | "D") => {
  const { e, scene, hemi } = banco();
  e.aplicar(datos);
  e.simularNivel(nivel);
  return [Number(hemi.intensity.toFixed(4)), Number(scene.environmentIntensity.toFixed(4))];
};

test("without the key (or with 0) every tier keeps the fill and the environment strength it had", () => {
  for (const extra of [{}, { ambienteSinHdr: 0 }]) {
    assert.deepEqual(luces({ ambiente: 2.5, ...extra }, "A"), [0.75, 1]);
    for (const n of ["B", "C", "D"] as const) assert.deepEqual(luces({ ambiente: 2.5, ...extra }, n), [2.25, 1]);
  }
});

test("with the key only the tiers without HDR light change", () => {
  const d = { ambiente: 2.5, ambienteSinHdr: 4 };
  assert.deepEqual(luces(d, "A"), [0.75, 1]);
  for (const n of ["B", "C", "D"] as const) assert.deepEqual(luces(d, n), [3.6, 1]);
});

test("the file says it as luz.ambienteSinHdr, checks its range, and a file without it is written back without it", () => {
  const r = validarEntorno({ luz: { ambienteSinHdr: 4 } });
  assert.ok(r.ok && r.value.ambienteSinHdr === 4);
  assert.equal((aFichero(r.value).luz as Record<string, unknown>).ambienteSinHdr, 4);
  assert.equal("ambienteSinHdr" in (aFichero(porDefecto()).luz as object), false);
  const mal = validarEntorno({ luz: { ambienteSinHdr: 11 } });
  assert.ok(!mal.ok && mal.issues[0]!.path === "entorno.luz.ambienteSinHdr");
});

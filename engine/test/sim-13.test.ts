// `luz.relieve`: the hemisphere fill leans towards the light so shaded faces differ by heading. Off unless a world asks.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearEntorno } from "../packages/render/src/entorno.ts";
import { validarEntorno, aFichero, porDefecto } from "../features/entorno/esquema.ts";
import { CAMPOS } from "../features/entorno/feature.ts";

function banco(mobile = false) {
  const renderer = { shadowMap: { enabled: false }, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1, xr: { isPresenting: false } };
  const scene = new THREE.Scene(), world = new THREE.Group(), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  scene.add(world);
  const e = crearEntorno({ renderer: renderer as never, scene, world, camera: new THREE.PerspectiveCamera(), hemi, sun,
    ground: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial()), grid: new THREE.Object3D(), hitos: [], aparato: { mobile }, fichero: (x) => x, foco: () => null });
  return { e, scene, hemi, sun };
}
/** The sky share three's HemisphereLightNode gives a face with this normal: dot(n, axis) * 0.5 + 0.5. */
const cieloEn = (hemi: THREE.HemisphereLight, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).dot(hemi.position.clone().normalize()) * 0.5 + 0.5;
// the QA range's hour: sun 48° high, bearing 150°
const HORA = { solAltura: 48, solRumbo: 150, ambiente: 0.65, ambienteSinHdr: 0.9 };

test("without the key the fill stays straight from above and nothing else changes", () => {
  for (const mobile of [false, true]) {
    const a = banco(mobile), b = banco(mobile);
    a.e.aplicar(HORA);
    b.e.aplicar({ ...HORA, ambienteRelieve: 1 });
    assert.deepEqual(a.hemi.position.toArray(), [0, 1, 0]);
    assert.equal(a.hemi.intensity, b.hemi.intensity);
    assert.equal(a.scene.environmentIntensity, b.scene.environmentIntensity);
    assert.equal(a.sun.intensity, b.sun.intensity);
    assert.equal(a.sun.castShadow, b.sun.castShadow);
  }
});

test("with it the four walls get different fill, and turning it off restores the vertical axis", () => {
  const { e, hemi } = banco(true);
  const caras = () => [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => cieloEn(hemi, x!, y!, z!));
  e.aplicar(HORA);
  assert.deepEqual(caras(), [0.5, 0.5, 0.5, 0.5]);
  e.aplicar({ ...HORA, ambienteRelieve: 1 });
  assert.equal(new Set(caras().map((v) => v.toFixed(3))).size, 4);
  assert.ok(caras()[2]! > caras()[3]!, "the face towards the sun (+z) gets more sky");
  assert.ok(Math.abs(cieloEn(hemi, 0, 1, 0) - (Math.SQRT1_2 * 0.5 + 0.5)) < 1e-9, "45° at most");
  e.aplicar({ ...HORA, ambienteRelieve: 0 });
  assert.deepEqual(hemi.position.toArray(), [0, 1, 0]);
});

test("an overhead sun keeps a finite axis and out of range values are clamped", () => {
  const { e, hemi } = banco();
  e.aplicar({ solAltura: 90, solRumbo: 90, ambienteRelieve: 7 });
  assert.deepEqual(hemi.position.toArray().map((v) => Number(v.toFixed(6)) + 0), [1, 1, 0]);
});

test("the file says it as luz.relieve, checks its range, and a file without it is written back without it", () => {
  const r = validarEntorno({ luz: { relieve: 0.6 } });
  assert.ok(r.ok && r.value.ambienteRelieve === 0.6);
  assert.equal((aFichero(r.value).luz as Record<string, unknown>).relieve, 0.6);
  assert.equal("relieve" in (aFichero(porDefecto()).luz as object), false);
  const mal = validarEntorno({ luz: { relieve: 2 } });
  assert.ok(!mal.ok && mal.issues[0]!.path === "entorno.luz.relieve");
});

test('ambient fallback lasts until the sky map is ready and returns on a tier change', (t) => {
  const {e,scene,hemi} = banco();
  const target = new THREE.RenderTarget(1,1);
  t.after(() => target.dispose());
  const bake = t.mock.method(THREE.PMREMGenerator.prototype, 'fromScene', () => target);
  e.simularNivel('A');
  const sky = {...HORA, cielo:'color', ambienteRelieve:0.7};
  e.aplicar(sky);
  assert.equal(scene.environment,null);
  assert.equal(hemi.intensity,HORA.ambienteSinHdr * 0.9);
  e.actualizar();
  assert.equal(scene.environment,target.texture);
  assert.equal(hemi.intensity,HORA.ambiente * 0.3);
  e.aplicar({...sky,ambiente:0.5});
  assert.equal(hemi.intensity,0.15);
  assert.equal(bake.mock.callCount(),1);
  e.simularNivel('B');
  assert.equal(scene.environment,null);
  assert.equal(hemi.intensity,HORA.ambienteSinHdr * 0.9);
});

test('without a light map the fallback respects night, explicit tint and zero ambient', () => {
  const {e,hemi} = banco();
  e.simularNivel('A');
  const sky = {...HORA,cielo:'degradado',ambienteCielo:0x224466};
  e.aplicar(sky);
  assert.equal(hemi.color.getHex(),0x224466);
  e.aplicar({...sky,solHora:true,solAltura:-20});
  assert.equal(hemi.intensity,HORA.ambienteSinHdr * 0.28 * 0.9);
  e.aplicar({...sky,ambienteSinHdr:0,ambiente:0});
  assert.equal(hemi.intensity,0);
});

test("the new state field is the last one: additive on the wire", () => {
  assert.equal(Object.keys(CAMPOS).at(-1), "ambienteRelieve");
});

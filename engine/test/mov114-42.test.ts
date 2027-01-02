// MIS-042: the play camera follows the head down when crouching or crawling, keeping distance and angles.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import * as posture from "../packages/render/src/avatares-postura.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { crearOrbita, CAMARA, type Pose } from "../packages/render/src/camara-orbita.ts";

const feet = { x: 0, y: 0, z: 0 };
const pose = (): Pose => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, dentro: false });
const run = (o: ReturnType<typeof crearOrbita>, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) o.paso(1 / 60); };

test("crawl: progressive descent and recovery, same distance and angles", () => {
  const o = crearOrbita(), before = o.pose(feet, pose());
  o.agachar(1.05);
  let last = o.pivote(feet).y;
  for (let i = 0; i < 60; i++) {
    o.paso(1 / 60);
    const y = o.pivote(feet).y;
    assert.ok(y <= last && last - y < 0.12, "no step and no bounce on the way down");
    last = y;
  }
  run(o, 2);
  const low = o.pose(feet, pose());
  assert.ok(Math.abs(o.pivote(feet).y - (CAMARA.ojo - 1.05)) < 1e-9);
  assert.ok(Math.abs(before.y - low.y - 1.05) < 1e-9);
  assert.deepEqual([low.x, low.z, low.fx, low.fy, low.fz], [before.x, before.z, before.fx, before.fy, before.fz]);
  assert.ok(o.quieta(), "a still low camera costs nothing");
  o.agachar(0);
  o.paso(1 / 60);
  assert.ok(o.pivote(feet).y < 0.7, "recovery is not a jump");
  run(o, 2);
  assert.equal(o.pivote(feet).y, CAMARA.ojo);
  assert.ok(o.quieta());
});

test("a bobbing head does not move the view, and the drop is bounded", () => {
  const o = crearOrbita();
  o.agachar(0.6); run(o, 3);
  const y = o.pivote(feet).y;
  for (let i = 0; i < 120; i++) { o.agachar(0.6 + 0.05 * Math.sin(i / 5)); o.paso(1 / 60); assert.equal(o.pivote(feet).y, y); }
  o.agachar(9); run(o, 3);
  assert.ok(Math.abs(o.pivote(feet).y - CAMARA.bajada.minimo) < 1e-9);
  for (const bad of [-1, NaN]) { o.agachar(bad); run(o, 3); assert.equal(o.pivote(feet).y, CAMARA.ojo); }
});

test("first person goes down too", () => {
  const o = crearOrbita(); o.acercar(0.01); o.acercar(0.01); run(o, 2);
  o.agachar(1.05); run(o, 2);
  assert.ok(Math.abs(o.pose(feet, pose()).y - (CAMARA.ojo - 1.05)) < 1e-9);
});

test("the avatars tell the drop: crawl from the posture's numbers, crouch from the head bone or the clip's hips", async () => {
  const root = new THREE.Group(), head = new THREE.Object3D();
  head.position.y = 1.45; root.add(head);
  const action = { setLoop() {}, reset() {}, setEffectiveWeight() {}, setEffectiveTimeScale() {}, getEffectiveTimeScale: () => 1, play() {}, stop() {}, crossFadeFrom() {}, fadeOut() {} };
  const m = {
    ...posture, quitarApoyos() {}, COSTURA_S: 0.25, coser() {}, descoser() {}, olvidarCostura() {}, ponerCostura() { return false; }, pasadoElBorde() { return false; },
    copiar: () => ({ raiz: root, humanoid: { getNormalizedBoneNode: () => null, getRawBoneNode: () => head, update() {} }, boca: [], plantilla: { vrm: { meta: { metaVersion: "1" } } }, mixer: { clipAction: () => action, update() {}, stopAllAction() {} } }),
    clipDe: () => null, soltar() {}, soltarPlantilla() {}, decidirAuto: () => null, nuevoAjuste: () => ({ marcha: 0, suela: 0, cuerpo: 0, caida: 0, inclinar: 0, ladear: 0, manos: 0, vAntes: 0, rumboAntes: 0, listo: true }),
    ajustarMarcha() {}, manosRelajadas() {}, suelaMasBaja: () => null, puntoMasBajo: () => null, pieMasBajo: () => null,
  };
  let mode = 0;
  const avs = createAvatares({
    world: new THREE.Group(), mobile: false, xr: () => false, modo: () => mode,
    catalogo: { modelos: [{ nombre: "m", url: "0" }], animaciones: { quieto: { url: "q", pasoPorCadera: 0 }, agachado: { url: "a", pasoPorCadera: 0 } } },
    herramientas: async () => ({ m, carga: { modelo: async () => ({ cadera: 0.9, cabeza: 1.45, caderaMin: new Map([["agachado", 0.5]]) }), animacion: async () => ({}) } }) as never,
  });
  assert.equal(avs.bajada("yo"), 0);
  mode = posture.POSTURA_REPTANDO;
  assert.equal(avs.bajada("yo"), 1.05, "a capsule still crawls in the simulation");
  mode = 0;
  const me = new THREE.Object3D(); me.position.y = 0.85;
  let t = 0;
  for (let i = 0; i < 20; i++) { avs.sync(me, new Map(), false, (t += 50)); await new Promise((r) => setImmediate(r)); }
  mode = posture.POSTURA_REPTANDO;
  const crawl = avs.bajada("yo");
  assert.ok(crawl > 0.9 && crawl < 1.2, `crawl drop ${crawl}`);
  mode = 0;
  assert.equal(avs.bajada("yo"), 0);
  assert.ok(avs.movimiento("yo", { id: "agacharse", clips: ["agachado"], modo: "bucle", hastaS: 60, viva: false } as never));
  head.position.y = 0.85; root.updateMatrixWorld(true);
  assert.ok(Math.abs(avs.bajada("yo") - 0.6) < 1e-9);
  root.visible = false; // first person: the bones are not posed
  assert.ok(Math.abs(avs.bajada("yo") - 0.4) < 1e-9);
});

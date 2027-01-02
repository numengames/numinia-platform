import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { catalogoDe } from "./util/recorrido-46.ts";
import { movimiento } from "../features/gestos/movimientos.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { CAMARA, crearOrbita } from "../packages/render/src/camara-orbita.ts";
import { cuerpoDibujado, nuevaPostura, seguirPostura } from "../packages/render/src/avatares-postura.ts";

for (const hz of [30, 60, 90]) test(`an interrupted water crossing leaves no residual tilt on land at ${hz} Hz`, () => {
  const state = nuevaPostura();
  const frame = (mode: number) => {
    seguirPostura(state, mode, 1, 1 / hz, false);
    return cuerpoDibujado(state, 0.9, 1.3, false);
  };
  for (let i = 0; i < hz; ++i) frame(5);
  let last = frame(4).inclinar;
  for (let i = 0; i < hz && state.peso > 0; i++) {
    const { inclinar, sube } = frame(0);
    if (!state.peso) {
      assert.equal(Math.abs(sube), 0);
      assert.ok(last < 0.06, `last visible tilt: ${last} rad`);
    }
    last = inclinar;
  }
  assert.equal(state.peso, 0);
  assert.equal(last, 0);
  assert.ok(frame(4).inclinar < 0.06);
});

for (const mobile of [false, true]) test(`stable crouch and crawl after sleep (${mobile ? 'mobile, reduced motion' : 'desktop'})`, async t => {
  const world = new THREE.Group(), anchor = new THREE.Object3D(), camera = crearOrbita();
  const feet = { x: 0, y: 0, z: 0 }, others = new Map<number, THREE.Object3D>();
  world.add(anchor); anchor.position.y = 0.85;
  let mode = 0;
  const avatars = createAvatares({ world, mobile, xr: () => false, catalogo: catalogoDe('nomad'), yo: () => 0, reducido: () => mobile, modo: () => mode });
  const hz = mobile ? 30 : 60;
  let now = performance.now();
  const frame = () => {
    avatars.sync(anchor, others, false, now += 1000 / hz);
    camera.agachar(avatars.bajada('yo')); camera.paso(1 / hz);
    return CAMARA.ojo - camera.pivote(feet).y;
  };
  avatars.precargar(['quieto', 'agachado']);
  for (let i = 0; i < 500 && !(avatars.raiz('yo') && avatars.stats().animaciones.length >= 2); i++) {
    frame(); await new Promise(resolve => setTimeout(resolve, 1));
  }
  assert.ok(avatars.movimiento('yo', movimiento('agacharse')!));
  const first = frame();
  for (let i = 0; i < 2 * hz; i++) frame();
  const held = Array.from({ length: 5 * hz }, frame);
  assert.ok(first < 0.1 && Math.min(...held) > 0.2);
  assert.equal(Math.max(...held) - Math.min(...held), 0);
  avatars.movimiento('yo', null);
  assert.ok(frame() > 0.2);
  for (let i = 0; i < 2 * hz; i++) frame();
  assert.equal(frame(), 0);
  // The first input after an idle scene must not spend the sleep time on a new pose.
  mode = 4; now += 1000; frame();
  const tilt = avatars.raiz('yo')!.rotation.x;
  t.diagnostic(`Initial crawl tilt: ${tilt.toFixed(4)} rad`);
  assert.ok(tilt > 0 && tilt < 0.12, `wake-up tilt: ${tilt} rad`);
  for (let i = 0; i < hz; i++) frame();
  mode = 0; now += 1000; frame();
  assert.ok(avatars.raiz('yo')!.rotation.x > 1.3);
});

test('a sleeping camera starts a new drop or recovery with one visible step', t => {
  const camera = crearOrbita(), feet = { x: 0, y: 0, z: 0 };
  for (const drop of [1.05, 0]) {
    const before = camera.pivote(feet).y;
    camera.agachar(drop); camera.paso(0.1);
    const step = Math.abs(camera.pivote(feet).y - before);
    t.diagnostic(`Initial pivot step: ${(step * 100).toFixed(2)} cm`);
    assert.ok(step > 0 && step < 0.07, `wake-up step: ${step} m`);
    for (let i = 0; i < 60; i++) camera.paso(1 / 30);
    assert.equal(camera.pivote(feet).y, CAMARA.ojo - drop);
    assert.ok(camera.quieta());
  }
});

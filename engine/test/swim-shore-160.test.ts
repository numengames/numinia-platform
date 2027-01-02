import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, Object3D } from "three/webgpu";
import { catalogoDe } from "./util/recorrido-46.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { cuerpoDibujado, miembrosDePostura, nuevaPostura, seguirPostura } from "../packages/render/src/avatares-postura.ts";

for (const reduced of [false, true]) test(`rest on the bed without a trailing kick (reduced: ${reduced})`, t => {
  const pose = nuevaPostura();
  seguirPostura(pose, 5, 1.2, 1, reduced);
  const stroke = cuerpoDibujado(pose, 0.9, 1.05, reduced, 0);
  const kicks: number[] = [];
  for (let i = 0; i < 180; i++) {
    seguirPostura(pose, 5, 0, 1 / 60, reduced);
    cuerpoDibujado(pose, 0.9, 1.05, reduced, 0);
    if (i >= 60) kicks.push(miembrosDePostura(pose).izquierda.muslo[2]);
  }
  const rest = cuerpoDibujado(pose, 0.9, 1.05, reduced, 0);
  const swing = Math.max(...kicks) - Math.min(...kicks);
  t.diagnostic(JSON.stringify({ restRad: rest.inclinar, swing }));
  assert.ok(stroke.inclinar > 1.2 && rest.inclinar < 0.5);
  assert.equal(rest.sube, 0);
  assert.equal(swing, 0);
  for (const bank of [-0.12, 0.12]) {
    assert.ok(Math.abs(cuerpoDibujado(pose, 0.9, 1.05, reduced, 0, bank).sube - bank) < 1e-6);
  }
  assert.ok(cuerpoDibujado(pose, 0.9, 1.2, reduced, -1).sube < -0.1);
});

for (const hz of [30, 60, 90]) test(`walk, swim, pause and leave on a slope at ${hz} Hz`, async t => {
  const world = new Group(), local = new Object3D(), other = new Object3D();
  const others = new Map([[7, other]]), reduced = hz === 30;
  let now = 100000, mode = 0, x = 0;
  const bed = (x: number) => x * 0.15;
  const avatars = createAvatares({ world, mobile: reduced, xr: () => hz === 90, reducido: () => reduced,
    catalogo: catalogoDe('nomad'), yo: () => 0, modo: () => mode, agua: () => 1.2, suelo: bed, asentar: () => 0.12 });
  const frame = (speed = 0) => {
    x += speed / hz;
    other.position.set(x, 0.85 + Math.max(0, bed(x)), 1);
    local.position.copy(other.position); local.position.z = 0;
    avatars.sync(local, others, false, now += 1000 / hz);
  };
  avatars.precargar(['quieto', 'andar', 'brioso', 'trotar', 'correr']);
  for (let i = 0; i < 1500 && !(avatars.raiz(7) && avatars.stats().animaciones.length >= 5); i++) {
    frame(); await new Promise(resolve => setTimeout(resolve, 1));
  }
  const root = avatars.raiz(7)!;
  assert.ok(root);
  x = 1.2;
  for (let i = 0; i < hz; i++) frame(-1.2);
  const before = root.position.y;
  mode = 5; frame(-1.2);
  const entry = Math.abs(root.position.y - before);
  for (let i = 0; i < hz; i++) frame(-1.2);
  const drop = avatars.bajada('yo');
  const angle = root.rotation.x;
  other.userData.sinDatos = true;
  for (let i = 0; i < Math.round(hz * 0.35); i++) frame();
  const drift = Math.abs(root.rotation.x - angle);
  other.userData.sinDatos = false;
  for (let i = 0; i < 2 * hz; i++) frame(1.2);
  for (let i = 0; i < 2 * hz; i++) frame();
  const rest = root.rotation.x;
  now += 1000;
  frame(-1.2);
  assert.ok(root.rotation.x - rest < 0.08, 'the first stroke must not consume the time asleep');
  frame(1.2);
  for (let i = 0; i < hz; i++) frame();
  const held = root.position.y;
  mode = 0; frame(1.2);
  const exit = Math.abs(root.position.y - held);
  for (let i = 0; i < hz; i++) frame(1.2);
  t.diagnostic(JSON.stringify({ entry, drift, rest, exit, drop }));
  assert.ok(entry < 0.04 && exit < 0.04);
  assert.ok(angle > 1.2 && rest < 0.5 && drift < 1e-6);
  assert.ok(hz === 90 ? drop === 0 : drop > 0.1 && drop < 0.4);
  assert.equal(avatars.bajada('yo'), 0);
  assert.equal(root.rotation.x, 0);
  assert.ok(root.position.y >= bed(x) + 0.119);
});

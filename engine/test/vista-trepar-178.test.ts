// MIS-042/046: one sequence across the view: over an edge in third person, first person, and up a second wall.
// A body hidden in first person must not leave the camera (or itself) holding what the last drawn frame said.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import "../tools/medir-poses.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { catalogoDe, HUESOS } from "./util/recorrido-46.ts";

const LABIO = 3, PASO = 1.5 / 60;

async function escena(avatar: string, reducido: boolean, xr = false) {
  const catalogo = catalogoDe(avatar), world = new THREE.Group(), ancla = new THREE.Object3D(), v = new THREE.Vector3();
  let y = 0, ahora = 1e5, pared = true;
  const avs = createAvatares({ world, mobile: false, xr: () => xr, catalogo, yo: () => 0, mando: () => true, reducido: () => reducido, suelo: () => 0,
    trepable: (_x, py) => (pared && py < LABIO ? { sx: 1, sz: 0, falta: LABIO - py < 1 ? LABIO - py : undefined } : null) });
  world.add(ancla);
  const cuadro = async (dy: number, primera: boolean, espera = false) => {
    y += dy; ancla.position.set(0, y + 0.85, 0); ahora += 1000 / 60; avs.sync(ancla, new Map(), primera, ahora);
    if (espera) await new Promise((r) => setTimeout(r, 1));
  };
  const clips = ["quieto", "andar", "brioso", "trotar", "correr", "trepar"];
  avs.precargar(clips);
  for (let f = 0; f < 5000 && !(avs.raiz("yo") && avs.stats().animaciones.length >= clips.length); f++) await cuadro(0, false, true);
  for (let f = 0; f < 90; f++) await cuadro(0, false);
  return {
    avs, cuadro,
    y: () => y,
    sinPared: () => { pared = false; },
    abajo: () => { pared = false; y = 0; },
    conPared: () => { pared = true; },
    huesos: () => { avs.raiz("yo")!.updateWorldMatrix(true, true); return HUESOS.map((n) => { avs.hueso("yo", n)!.getWorldPosition(v); return [v.x, v.y - y, v.z]; }); },
  };
}

for (const reducido of [false, true]) test(`first person after an edge: the next climb does not inherit its camera drop${reducido ? ", reduced motion" : ""}`, async () => {
  const e = await escena("nomad", reducido);
  while (e.y() < LABIO - 0.2) await e.cuadro(PASO, false);
  assert.ok(e.avs.bajada("yo") > 0.1, `third person on the lip: ${e.avs.bajada("yo")}`);
  await e.cuadro(0, true); // V on the lip
  e.abajo(); for (let f = 0; f < 90; f++) await e.cuadro(0, true);
  assert.equal(e.avs.bajada("yo"), 0);
  e.conPared();
  for (let f = 0; f < 40; f++) await e.cuadro(PASO, true);
  assert.ok(e.avs.stats().lista[0].trepando);
  assert.equal(e.avs.bajada("yo"), 0, "a metre up, far under the edge");
});

for (const reducido of [false, true]) test(`first person follows the edge like third person${reducido ? ", reduced motion" : ""}`, async () => {
  const tercera = await escena("nomad", reducido), primera = await escena("nomad", reducido);
  let peor = 0, fondo = 0;
  while (tercera.y() < LABIO - 0.05) {
    await tercera.cuadro(PASO, false); await primera.cuadro(PASO, true);
    peor = Math.max(peor, Math.abs(tercera.avs.bajada("yo") - primera.avs.bajada("yo")));
    fondo = Math.max(fondo, primera.avs.bajada("yo"));
  }
  assert.ok(fondo > 0.1 && peor < 0.02, `drop ${fondo}, difference ${peor}`);
});

test("coming back to third person after a climb in first person: the body stands, it does not replay the wall", async () => {
  const e = await escena("nomad", false);
  const reposo = e.huesos();
  while (e.y() < 1.5) await e.cuadro(PASO, false);
  await e.cuadro(0, true);
  e.abajo(); for (let f = 0; f < 120; f++) await e.cuadro(0, true);
  await e.cuadro(0, false);
  const primero = e.huesos();
  for (let f = 0; f < 60; f++) await e.cuadro(0, false);
  const despues = e.huesos();
  const lejos = (a: number[][], b: number[][]) => Math.max(...a.map((p, i) => Math.hypot(...p.map((x, k) => x - b[i][k]))));
  assert.ok(lejos(primero, despues) < 0.1, `first drawn frame ${lejos(primero, despues)} m from standing (idle before: ${lejos(reposo, despues)} m)`);
});

test("XR: the own climb never moves the view", async () => {
  const e = await escena("nomad", false, true);
  while (e.y() < LABIO - 0.2) { await e.cuadro(PASO, false); assert.equal(e.avs.bajada("yo"), 0); }
});

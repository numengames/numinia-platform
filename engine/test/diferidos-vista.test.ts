// The view's late census and map (packages/render/src/diferidos-vista.ts): what the first question gets.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { censoDiferido, cenitalDiferido } from "../packages/render/src/diferidos-vista.ts";
import { crearPeticionCenso } from "../packages/render/src/medidor-vivo.ts";
import { crearCenital } from "../packages/render/src/cenital.ts";

const llega = () => new Promise((ok) => setImmediate(ok));
function censo() {
  let cargas = 0, tomas = 0, soltar = (): void => {};
  const c = censoDiferido(() => {
    cargas++;
    return new Promise<ReturnType<typeof crearPeticionCenso<number>>>((ok) => { soltar = () => ok(crearPeticionCenso(() => ++tomas)); });
  });
  return { c, soltar: async () => { soltar(); await llega(); }, cargas: () => cargas, tomas: () => tomas };
}

test("census: nothing is fetched before a frame or a question", () => assert.equal(censo().cargas(), 0));

test("census: after the first frame, the very next frame answers the first question", async () => {
  const k = censo();
  k.c.trasCuadro(); await k.soltar();
  k.c.trasCuadro(); assert.equal(k.tomas(), 0, "nobody asked: nothing walked");
  k.c.pedir(); k.c.trasCuadro(); // no await in between
  assert.equal(k.tomas(), 1); assert.equal(k.cargas(), 1);
});

test("census: a question asked while the walker is in flight is kept for the first frame after it lands", async () => {
  const k = censo();
  k.c.pedir(); k.c.trasCuadro(); k.c.trasCuadro();
  assert.equal(k.tomas(), 0);
  await k.soltar(); k.c.trasCuadro(); k.c.trasCuadro();
  assert.equal(k.tomas(), 1); assert.equal(k.cargas(), 1);
});

test("census: a failed fetch is retried by the next question, not by every frame", async (t) => {
  t.mock.method(console, "warn", () => {});
  let cargas = 0;
  const c = censoDiferido(() => { cargas++; return Promise.reject(new Error("offline")); });
  c.trasCuadro(); await llega(); c.trasCuadro(); await llega();
  assert.equal(cargas, 1);
  c.pedir(); await llega();
  assert.equal(cargas, 2);
});

test("map: the first question is empty with version 0, and the next look has the footprints and a new version", async () => {
  const world = new THREE.Group(), cosa = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  cosa.name = "objeto:a"; world.add(cosa);
  let cargas = 0;
  const m = cenitalDiferido(async () => { cargas++; return crearCenital({} as THREE.WebGPURenderer, new THREE.Scene(), world, "WebGL2"); });
  assert.equal(cargas, 0);
  assert.equal(m.version(), 0); assert.deepEqual(m.huellas(), []);
  await llega();
  assert.notEqual(m.version(), 0); assert.equal(m.huellas().length, 1); assert.equal(cargas, 1);
});

test("map: a failed fetch is retried with a growing, capped wait, only when asked, and recovers", async (t) => {
  t.mock.method(console, "warn", () => {});
  let ahora = 0, cargas = 0, falla = true;
  t.mock.method(performance, "now", () => ahora);
  const huella = { x0: 0, z0: 0, x1: 1, z1: 1, y0: 0, y1: 1, color: "#000000" };
  const m = cenitalDiferido(async () => {
    cargas++;
    if (falla) throw new Error("offline");
    return { huellas: () => [huella], version: () => 7 } as unknown as ReturnType<typeof crearCenital>;
  });
  const mirar = async () => { m.version(); m.huellas(); await llega(); };
  const intentos: number[] = [];
  for (; ahora <= 120_000; ahora += 200) { const antes = cargas; await mirar(); if (cargas > antes) intentos.push(ahora); } // the map's clock
  assert.deepEqual(intentos, [0, 1000, 3000, 7000, 15000, 31000, 61000, 91000]);
  ahora = 600_000; await llega();
  assert.equal(cargas, 8, "nobody asked: nothing fetched");
  falla = false;
  await mirar();
  assert.equal(cargas, 9);
  assert.equal(m.version(), 7); assert.deepEqual(m.huellas(), [huella]);
  ahora += 60_000; await mirar();
  assert.equal(cargas, 9);
});

test("map: an explicit picture request does not wait, and shares the load in flight", async (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(performance, "now", () => 0);
  let cargas = 0;
  const m = cenitalDiferido(() => { cargas++; return Promise.reject(new Error("offline")); });
  m.version(); await llega(); m.version(); await llega();
  assert.equal(cargas, 1);
  const a = m.traer(), b = m.traer();
  assert.equal(a, b);
  await assert.rejects(a, /offline/);
  assert.equal(cargas, 2);
});

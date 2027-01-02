// Names, evidence markers and beacons of the 3D view (packages/render/src/vista/rotulos.ts, marcas.ts, balizas.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearRotulos } from "../packages/render/src/vista/rotulos.ts";
import { crearMarcas } from "../packages/render/src/vista/marcas.ts";
import { crearBalizas } from "../packages/render/src/vista/balizas.ts";

/** A canvas that draws nothing: these pieces only need one to exist. */
const pincel: unknown = new Proxy({}, { get: (_o, k) => (k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => pincel }) };
(globalThis as { innerWidth?: number }).innerWidth ??= 800;

const turno = () => new Promise((ok) => setTimeout(ok, 0));
function escena() {
  const world = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  camera.position.set(0, 1.6, 0); camera.updateMatrixWorld();
  return { world, camera };
}
function rotulos() {
  const e = escena(), pasos: string[] = [];
  const r = crearRotulos({
    ...e, renderer: { initTexture: () => {}, domElement: { clientWidth: 800 } }, cosa: () => undefined,
    nombres: { candidatos: () => [], update: () => { pasos.push("nombres"); } },
    compilar: () => Promise.resolve(), mostrarMarcas: () => { pasos.push("marcas"); },
  });
  return { ...e, r, pasos };
}

test("a name is drawn once per text, only moved otherwise, and taken away with null", () => {
  const { world, r } = rotulos();
  r.tag("pnj:a", { text: "Alma", x: 0, y: 3, z: -4 });
  r.tag("pnj:a", { text: "Alma", x: 1, y: 3, z: -4 });
  assert.deepEqual([r.tagDraws(), r.tagCount(), world.children.length, world.children[0].position.x], [1, 1, 1, 1]);
  r.tag("pnj:a", { text: "Alma", sub: "herrera", x: 1, y: 3, z: -4 });
  assert.equal(r.tagDraws(), 2);
  r.tag("pnj:a", null);
  assert.deepEqual([r.tagCount(), world.children.length], [0, 0]);
});

test("a name shows once linked, for who speaks; the markers are switched on after the avatars' names", async () => {
  const { world, r, pasos } = rotulos();
  r.tag("pnj:a", { text: "Alma", x: 0, y: 2, z: -4 });
  assert.equal(r.ocultos().length, 0);
  r.hablando("pnj:a");
  r.actualizar(0);
  assert.deepEqual(pasos, ["nombres", "marcas"]);
  assert.equal(world.children[0].visible, false); // its program is still linking
  assert.equal(r.ocultos().length, 1);
  for (let i = 0; i < 5 && !r.ocupado(); i++) await turno();
  assert.equal(r.ocupado(), true);
  r.actualizar(16);
  assert.equal(world.children[0].visible, true);
  assert.equal(r.ocupado(), false);
  r.verNombres(true);
  assert.equal(r.ocupado(), true);
});

test("a marker clamps its number, moves with the same one and is shown when linked", () => {
  const { world } = escena(), enlazados: number[] = [];
  const m = crearMarcas({ world, enlazar: (r) => { enlazados.push(1); r.listo = 2; } });
  m.marcador("a", { n: 40, x: 0, y: 1, z: 0 });
  m.marcador("a", { n: 16, x: 2, y: 1, z: 0 });
  assert.deepEqual([m.marcadores(), enlazados.length, world.children[0].position.x], [[["a", 16]], 1, 2]);
  assert.equal(world.children[0].visible, false);
  m.mostrar();
  assert.equal(world.children[0].visible, true);
  assert.equal(m.ocultos().length, 1);
  m.marcador("a", null);
  assert.deepEqual([m.marcadores(), world.children.length], [[], 0]);
});

test("a beacon expires on its own; a waypoint stays until dropped and keeps nothing drawing", () => {
  const e = escena();
  const b = crearBalizas({ ...e, yo: () => ({ x: 0, z: 0 }), nivel: () => "D", quieto: () => false, opts: {} });
  b.beacon(1, 2, "here", 1000);
  const id = b.waypoint(3, 4, "there");
  assert.deepEqual([b.beaconCount(), b.ocupado(), e.world.children.length], [2, true, 2]);
  b.actualizar(performance.now() + 5000);
  assert.deepEqual([b.beaconCount(), b.ocupado(), e.world.children.length], [1, false, 1]);
  assert.deepEqual(b.rayos(), [{ especial: false, destello: 0, cerca: 0, motas: 0 }]);
  b.dropWaypoint(id);
  assert.deepEqual([b.beaconCount(), e.world.children.length], [0, 0]);
});

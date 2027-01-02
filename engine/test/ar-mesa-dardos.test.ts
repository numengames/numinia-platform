// AR10 — darts from the AR table: the wall the table's ray hit goes straight to the board's placer (no second tap, no second session).
// No browser: a fake `document` is enough for the board; the plaza bridge is registered by hand with fakes.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearDianaAR, esParedAR } from "../packages/render/src/piezas/dardos/dardos.ts";
import { crearDardosMesa, hayDardosMesa, registrarDardosMesa } from "../apps/plaza/dardos.ts";

const noop = new Proxy(function () {}, { get: () => noop, apply: () => noop }) as never;
const conDocumento = (f: () => void): void => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };
  try { f(); } finally { delete (globalThis as { document?: unknown }).document; }
};
/** A hit matrix like the table's ray gives: position `p`, Y axis = the surface normal `n`. */
const golpe = (p: [number, number, number], n: [number, number, number]): THREE.Matrix4 => {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize());
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1));
};
const camara = (): THREE.PerspectiveCamera => { const c = new THREE.PerspectiveCamera(); c.position.set(0, 1.6, 0); c.updateMatrixWorld(true); return c; };
const r3 = (x: number) => Math.round(x * 1000) / 1000;

test("esParedAR: a vertical surface is a wall, floor and table are not", () => {
  assert.equal(esParedAR(golpe([0, 1, -2], [0, 0.1, 1])), true);
  assert.equal(esParedAR(golpe([0, 0, -2], [0, 1, 0])), false);
  assert.equal(esParedAR(golpe([0, 0.9, -2], [0, 0.8, 0.6])), false);
});

test("colocarEn: oblique hit on a wall → upright board at game height, at the hit's lateral, facing out; second call changes nothing", () => {
  conDocumento(() => {
    const pares: boolean[] = [];
    const j = crearDianaAR({ alLanzar() {}, alColocar: (p) => pares.push(p) });
    const n: [number, number, number] = [-0.5, 0.05, 0.85]; // a wall turned ~30° (and a hair of lean)
    const r = j.colocarEn!(golpe([1.2, 0.4, -2.5], n), camara(), "right");
    assert.deepEqual(r, { ok: true, pared: true });
    const e = j.estado();
    assert.equal(e.fase, "colocada"); assert.equal(e.pared, true);
    assert.equal(e.dianaPos!.x, 1.2, "lateral of the hit kept");
    assert.equal(e.dianaPos!.z, -2.5);
    assert.equal(e.dianaPos!.y, r3(1.6 + (1.73 - 1.6)), "game height, not the hit's height");
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(((j.root.children.find((c) => c.type === "Group")) as THREE.Object3D).rotation);
    assert.ok(Math.abs(dir.y) < 1e-9, "level: never leaning");
    assert.ok(Math.abs(dir.x - -0.5 / Math.hypot(0.5, 0.85)) < 1e-6 && dir.z > 0, "facing out of the wall, toward you");
    // no double placement, no jump
    const antes = JSON.stringify(e.dianaPos);
    assert.deepEqual(j.colocarEn!(golpe([-3, 1, -1], [0, 0, 1]), camara()), { ok: false, why: "ya-colocada" });
    assert.equal(JSON.stringify(j.estado().dianaPos), antes); assert.deepEqual(pares, [true], "alColocar once");
  });
});

test("colocarEn: a floor hit is refused and the board stays unplaced", () => {
  conDocumento(() => {
    const j = crearDianaAR({ alLanzar() {}, alColocar() { assert.fail("must not place"); } });
    assert.deepEqual(j.colocarEn!(golpe([0, 0, -2], [0, 1, 0]), camara()), { ok: false, why: "no-pared" });
    assert.equal(j.estado().fase, "buscando");
  });
});

test("first dart after a table hit: straight board, press+release sends one throw; direct entry keeps its own tap", () => {
  conDocumento(() => {
    const tiros: number[][] = [];
    const j = crearDianaAR({ alLanzar: (x, y, f) => tiros.push([x, y, f]) });
    const cam = camara(); cam.lookAt(0, 1.73, -2); cam.updateMatrixWorld(true);
    assert.equal(j.colocarEn!(golpe([0, 1.2, -2], [0, 0, 1]), cam).ok, true);
    const o = new THREE.Vector3(0, 1.73, 0), d = new THREE.Vector3(0, 0, -1);
    j.pulsar({ origen: o, dir: d }, cam); j.soltar({ origen: o, dir: d }, cam);
    assert.equal(tiros.length, 1); assert.ok(Math.abs(tiros[0][0]) < 1e-6 && Math.abs(tiros[0][1]) < 1e-6, "straight at the bull");
    // direct entry: a board that was never given a hit still places on release, exactly once
    const k = crearDianaAR({ alLanzar() {} });
    k.superficie(golpe([0.3, 1, -2], [0, 0, 1]), cam, false); k.soltar(null, cam);
    assert.equal(k.estado().fase, "colocada"); assert.equal(k.estado().dianaPos!.x, 0.3);
  });
});

test("crearDardosMesa: null with nothing registered or no apt board; null for a floor; registered game is handed back and unregisters on fin", () => {
  const cam = camara(), pared = golpe([0, 1.2, -2], [0, 0, 1]);
  assert.equal(hayDardosMesa(), false); assert.equal(crearDardosMesa(pared, cam), null);
  let apta = false, creados = 0, fines = 0;
  const falso = { root: new THREE.Group(), superficie() {}, pulsar() {}, soltar() {}, update() {}, fin() { fines++; } };
  const baja = registrarDardosMesa({ apta: () => apta, crear: () => { creados++; return falso; } });
  assert.equal(hayDardosMesa(), false, "no apt board (no remote board in the world)"); assert.equal(crearDardosMesa(pared, cam), null);
  apta = true;
  assert.equal(hayDardosMesa(), true);
  assert.equal(crearDardosMesa(golpe([0, 0, -2], [0, 1, 0]), cam), null, "a floor is for fishing");
  assert.equal(creados, 0);
  assert.equal(crearDardosMesa(pared, cam), falso); assert.equal(creados, 1);
  baja(); assert.equal(hayDardosMesa(), false); assert.equal(crearDardosMesa(pared, cam), null);
});

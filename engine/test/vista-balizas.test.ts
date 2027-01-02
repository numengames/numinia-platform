// Beacons reuse their sign and beam, so a new mark links no new shader (packages/render/src/vista/balizas.ts, rayo.ts). No GPU.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { crearBalizas } from "../packages/render/src/vista/balizas.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";

const written: string[] = [];
const brush: unknown = new Proxy({}, { get: (_o, k) => (k === "fillText" ? (text: string) => { written.push(text); } : k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) };

function scene(tier: Nivel = "A") {
  const world = new THREE.Group(), state = { tier, x: 100 };
  const view = crearBalizas({ world, camera: new THREE.PerspectiveCamera(), yo: () => ({ x: state.x, z: 0 }), nivel: () => state.tier, quieto: () => false, opts: {} });
  const seen = new Set<object>(), gone = new Set<object>();
  /** Every resource now in the world (sprites share one geometry owned by three, so theirs is not counted). */
  const track = (): void => world.traverse((o) => {
    const mesh = o as THREE.Mesh, material = mesh.material as THREE.MeshBasicMaterial | undefined;
    if (!material) return;
    for (const r of [material, material.map, (o as { isSprite?: boolean }).isSprite ? null : mesh.geometry]) {
      if (!r || seen.has(r)) continue;
      seen.add(r);
      r.addEventListener("dispose", () => { gone.add(r); });
    }
  });
  /** The parts of the i-th beacon in the world: [beam or column, sign, motes?]. */
  const parts = (i = 0) => world.children[i]!.children as THREE.Mesh[];
  return { world, state, view, seen, gone, track, parts };
}

/** Identity, item by item: deepEqual on two different three.js objects builds a diff big enough to kill the process. */
const same = (a: object[], b: object[]): boolean => a.length === b.length && a.every((o, i) => o === b[i]);

/** Waits for the beam code to arrive and dress whoever was waiting for it. */
async function arrived(): Promise<void> {
  await import("../packages/render/src/rayo.ts");
  await new Promise((ok) => setTimeout(ok, 0));
}

// Keep this test first: it needs the beam code not to be loaded yet.
test("a beacon dropped or lowered to tier D while the beam code loads gets no beam", async () => {
  const { world, state, view, parts } = scene();
  view.dropWaypoint(view.waypoint(1, 1, "gone"));
  view.waypoint(2, 2, "lowered");
  state.tier = "D";
  await arrived();
  assert.equal(world.children.length, 1);
  assert.equal(parts().length, 2);
  assert.equal(view.rayos()[0]!.especial, false);
  view.liberar();
});

test("the next mark reuses sign, beam and motes, rewrites the text and resets the beam", async () => {
  const s = scene();
  let id = s.view.waypoint(0, 0, "first");
  await arrived();
  s.track();
  const first = [...s.parts()];
  const version = (first[1]!.material as THREE.MeshBasicMaterial).map!.version;
  for (let n = 1; n <= 4; n++) {
    s.state.x = 10 * (n - 1); // standing at the foot: the beam greets and swells
    const now = performance.now();
    s.view.actualizar(now);
    s.view.actualizar(now + 300);
    assert.ok(s.view.rayos()[0]!.destello > 0, `mark ${n} swells`);
    s.view.dropWaypoint(id);
    id = s.view.waypoint(10 * n, 0, `mark ${n}`);
    assert.equal(s.view.rayos()[0]!.destello, 0);
    assert.ok(same(s.parts(), first), "same objects at once, with no wait");
    assert.equal(s.world.children[0]!.position.x, 10 * n);
    assert.equal(written.at(-1), `mark ${n}`);
  }
  assert.ok((first[1]!.material as THREE.MeshBasicMaterial).map!.version > version, "the texture is uploaded again");
  assert.equal(s.gone.size, 0);
  s.view.liberar();
});

test("one spare is kept, preferring the set that has its beam", async () => {
  const s = scene("D");
  const plain = s.view.waypoint(0, 0, "plain");
  s.state.tier = "A";
  const beamed = s.view.waypoint(1, 0, "beamed");
  await arrived();
  s.track();
  const kept = [...s.parts(1)];
  s.view.dropWaypoint(plain);
  s.view.dropWaypoint(beamed);
  s.view.waypoint(2, 0, "again");
  assert.ok(same(s.parts(), kept));
  assert.equal([...s.gone].filter((r) => r instanceof THREE.Material).length, 1, "only the other sign");
  s.view.liberar();
});

test("a tier change rebuilds the beam and keeps the sign", async () => {
  const s = scene("A");
  let id = s.view.waypoint(0, 0, "a");
  await arrived();
  s.track();
  const [beam, sign, motes] = s.parts();
  s.view.dropWaypoint(id);
  s.state.tier = "B";
  id = s.view.waypoint(0, 0, "b");
  await arrived();
  assert.equal(s.parts()[1], sign);
  assert.notEqual(s.parts()[0], beam);
  assert.equal(s.view.rayos()[0]!.motas, 14);
  assert.ok(s.gone.has(beam!.material as THREE.Material) && s.gone.has(motes!.material as THREE.Material));
  s.view.dropWaypoint(id);
  s.state.tier = "D";
  s.view.waypoint(0, 0, "d");
  assert.equal(s.parts().length, 2);
  assert.equal(s.parts()[1], sign);
  s.view.liberar();
});

test("release gives every resource back, once, and nothing is put up afterwards", async () => {
  const s = scene();
  s.view.beacon(0, 0, "timed", 60_000);
  s.track(); // the plain column, before the beam replaces it
  const id = s.view.waypoint(1, 0, "kept");
  await arrived();
  s.track();
  s.view.dropWaypoint(id); // one spare
  s.view.liberar();
  s.view.liberar();
  assert.equal(s.world.children.length, 0);
  assert.equal([...s.seen].filter((r) => !s.gone.has(r)).length, 0);
  s.view.beacon(0, 0, "late", 1000);
  s.view.dropWaypoint(s.view.waypoint(0, 0, "late"));
  assert.deepEqual([s.world.children.length, s.view.beaconCount(), s.view.ocupado()], [0, 0, false]);
});

test("releasing one view keeps the geometry another view still draws", async () => {
  const one = scene(), two = scene();
  one.view.waypoint(0, 0, "one");
  two.view.waypoint(0, 0, "two");
  await arrived();
  one.track();
  two.track();
  const shared = two.parts()[0]!.geometry;
  assert.equal(one.parts()[0]!.geometry, shared);
  one.view.liberar();
  assert.equal(two.gone.has(shared), false);
  two.view.liberar();
  assert.equal(two.gone.has(shared), true);
});

test("release while the beam is on its way leaves nothing behind", async () => {
  const s = scene();
  s.view.waypoint(0, 0, "pending");
  s.view.liberar();
  await arrived();
  assert.equal(s.world.children.length, 0);
});

test("the view releases its beacons when the graphics device is lost", () => {
  const view = readFileSync(new URL("../packages/render/src/index.ts", import.meta.url), "utf8");
  assert.match(view, /renderer\.onDeviceLost = \(info\) => \{[^\n]*alMorir\(\)[^\n]*opts\.alPerderDispositivo\?\.\(\)/);
  assert.match(view, /alMorir = balizas\.liberar;/);
});

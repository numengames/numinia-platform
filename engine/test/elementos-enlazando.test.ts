// A new effect element stays hidden while its programs link: the owner (elementos.ts) shows its group by distance every
// frame and must not override that wait. Runs the real vigilarGrupo source of index.ts (it lives inside createView).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import { crearElementos } from "../packages/render/src/elementos.ts";
import { calentarOcultos, ESPERA_MAX_MS } from "../packages/render/src/precompilar.ts";

const source = readFileSync(new URL("../packages/render/src/index.ts", import.meta.url), "utf8");
const from = source.indexOf("  const piezasVistas = "), to = source.indexOf("  let xrPosible = false;");
assert.ok(from > 0 && to > from, "vigilarGrupo moved: update the markers");
const body = stripTypeScriptTypes(source.slice(from, to));

function setup(compile: () => Promise<unknown>) {
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  scene.add(world);
  const entorno = { nivel: "B", calidadActual: { particulas: "media", agua: "media", sombras: "no" }, vientoU: uniform(new THREE.Vector3()) } as never;
  const elements = crearElementos({ renderer: { xr: { isPresenting: false } } as never, scene, world, camera, entorno });
  elements.poner("a", { tipo: "humo", x: 5, y: 0, z: 0 });
  const group = world.children.find((c) => c.name === "elemento:a")!;
  // the evaluated text is this repository's own source, never outside input
  const watch = new Function("THREE", "calentarOcultos", "ESPERA_MAX_MS", "subirTexturas", "compilarComoSeDibuja", "camaraDeCompilar",
    `${body}\nreturn { vigilarGrupo, redraw: () => porRepintar };`)(THREE, calentarOcultos, ESPERA_MAX_MS, () => {}, compile, () => camera) as { vigilarGrupo: (c: THREE.Object3D) => void; redraw: () => boolean };
  const frame = () => { scene.updateMatrixWorld(true); elements.actualizar(0.016); };
  return { world, camera, elements, group, watch: watch.vigilarGrupo, redraw: watch.redraw, frame };
}
const pending = () => {
  let ok!: () => void, fail!: (e: Error) => void;
  const promise = new Promise<void>((a, b) => { ok = a; fail = b; });
  return { promise, ok, fail };
};
const settle = () => new Promise((ok) => setImmediate(ok));

for (const end of ["ok", "fail"] as const) {
  test(`hidden on every frame while linking, shown when the promise ends (${end})`, async () => {
    const p = pending(), t = setup(() => p.promise);
    t.frame(); t.watch(t.group);
    t.frame(); t.watch(t.group); t.frame();
    assert.equal(t.group.visible, false);
    assert.equal(t.redraw(), false);
    if (end === "ok") p.ok(); else p.fail(new Error("lost"));
    await settle();
    assert.equal(t.group.visible, true);
    assert.equal(t.redraw(), true, "one draw is asked: a still page would not show it");
    t.frame();
    assert.equal(t.group.visible, true);
  });
}

test("a synchronous compile error does not hide the element for good", async () => {
  const t = setup(() => { throw new Error("no device"); });
  t.frame(); t.watch(t.group); await settle(); t.frame();
  assert.equal(t.group.visible, true);
});

test("a promise that never ends is given up after ESPERA_MAX_MS", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const t = setup(() => new Promise(() => {}));
    t.frame(); t.watch(t.group);
    mock.timers.tick(ESPERA_MAX_MS - 1); await settle(); t.frame();
    assert.equal(t.group.visible, false);
    mock.timers.tick(1); await settle(); t.frame();
    assert.equal(t.group.visible, true);
  } finally { mock.timers.reset(); }
});

test("distance changes while linking: the distance rule still decides afterwards", async () => {
  const p = pending(), t = setup(() => p.promise);
  t.frame(); t.watch(t.group);
  t.camera.position.set(1000, 0, 0); p.ok(); await settle(); t.frame();
  assert.equal(t.group.visible, false, "far: hidden by distance");
  t.camera.position.set(0, 0, 0); t.frame();
  assert.equal(t.group.visible, true);
});

test("discarded while linking: not brought back, and no mark is left behind", async () => {
  const p = pending(), t = setup(() => p.promise);
  t.frame(); t.watch(t.group);
  t.elements.poner("a", null); p.ok(); await settle(); t.frame();
  assert.equal(t.group.parent, null);
  assert.equal(t.group.userData.enlazando, undefined);
  assert.equal(t.world.children.length, 0);
});

test("the owed draw keeps the page busy until a frame is drawn", () => {
  assert.match(source, /busy\(\): boolean \{ return porRepintar \|\|/);
  assert.match(source, /ahorro\.antes\(\);\n\s+porRepintar = false;/);
});

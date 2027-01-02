import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearCamarasMundo } from "../packages/render/src/camaras-mundo.ts";
import { leerCamaras } from "../features/objetos/camaras.ts";

function setup(t: TestContext, mobile = false) {
  const page = { hidden: false };
  Object.defineProperty(globalThis, "document", { configurable: true, value: page });
  t.after(() => { Reflect.deleteProperty(globalThis, "document"); });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const scene = new THREE.Scene(), world = new THREE.Group(), viewer = new THREE.PerspectiveCamera();
  scene.add(world);
  viewer.position.z = 5; viewer.updateMatrixWorld();
  const original = new THREE.RenderTarget(1, 1);
  let target = original;
  const draws: number[][] = [];
  const renderer = {
    xr: { isPresenting: false },
    getRenderTarget: () => target,
    setRenderTarget: (rt: THREE.RenderTarget) => { target = rt; },
    render(_scene: THREE.Scene, cam: THREE.Camera) {
      draws.push([cam.position.x, target.width, target.height, Number(world.children[0].visible)]);
    },
  };
  const feeds = crearCamarasMundo(renderer as unknown as THREE.WebGPURenderer, scene, world, mobile, () => viewer);
  const output = { en: [0, 0, 0], ancho: 2 };
  for (const data of leerCamaras([1, 2].map(x => ({ nombre: String(x), desde: [x, 0, 0], hacia: [0, 0, 0],
    pantallas: x === 1 ? [output, { ...output, en: [1, 0, 0] }] : [output] })), msg => assert.fail(msg))) feeds.agregar(data);
  scene.updateMatrixWorld();
  const screens = world.children[0].children as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  function seen(index: number, cam: THREE.Camera = viewer) {
    const s = screens[index];
    s.onAfterRender(renderer as unknown as Parameters<typeof s.onAfterRender>[0], scene, cam, s.geometry, s.material, world);
  }
  function step(ms: number, tier = "A") { now = ms; feeds.cuadro(tier); }
  return { feeds, screens, seen, step, viewer, world, page, draws, renderer, original };
}

test("back faces and auxiliary passes cannot create a camera audience", t => {
  const { feeds, seen, viewer, step, draws } = setup(t);
  seen(0, viewer.clone());
  assert.equal(feeds.activa(), false);
  viewer.position.z = -5; viewer.updateMatrixWorld(); seen(1);
  assert.equal(feeds.activa(), false);
  step(0); assert.deepEqual(draws, []);
});

test("each main frame replaces demand even during cooldown or while hidden", t => {
  const { feeds, seen, step, page, world, draws } = setup(t);
  seen(0); step(0); seen(1); step(20);
  assert.equal(feeds.activa(), false);
  step(100); seen(0); page.hidden = true;
  assert.equal(feeds.activa(), false);
  step(200); page.hidden = false; step(300);
  seen(1); world.visible = false; step(400); world.visible = true; step(500);
  assert.equal(draws.length, 1);
});

test("two screens share a target; all feeds are hidden during each fair, tier-capped pass", t => {
  const { feeds, seen, screens, renderer, original, step, draws, world } = setup(t);
  const both = () => { seen(0); seen(1); seen(2); };
  both(); step(0);
  const texture = screens[0].material.map;
  assert.ok(texture); assert.equal(screens[1].material.map, texture);
  assert.equal(screens[2].material.map, null);
  both(); step(99); both(); step(100, "C"); both(); step(299); both(); step(300, "D");
  renderer.xr.isPresenting = true; both(); step(799); both(); step(800);
  assert.deepEqual(draws, [[1, 512, 288, 0], [2, 256, 144, 0], [1, 160, 90, 0], [2, 256, 144, 0]]);
  assert.equal(renderer.getRenderTarget(), original); assert.equal(world.children[0].visible, true);
  feeds.soltar(); assert.equal(world.children.length, 0); assert.equal(feeds.activa(), false);
});

test("a failed feed detaches its target and cannot disable another mobile feed", t => {
  const { seen, screens, renderer, original, world, step, draws } = setup(t, true);
  const render = renderer.render;
  t.mock.method(console, "warn", () => {});
  renderer.render = () => { throw new Error("unavailable"); };
  seen(0); step(0);
  assert.equal(renderer.getRenderTarget(), original); assert.equal(world.children[0].visible, true);
  assert.equal(screens[0].material.map, null);
  renderer.render = render; seen(1); seen(2); step(200);
  assert.deepEqual(draws, [[2, 256, 144, 0]]);
});

// Click or drag, one rule for the camera and for what acts on a release (reaction, use, place): a mouse press that ever got
// 5 px away from its start is a drag, even if it comes back. And a held right button keeps orbiting when the left one is let go.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { createCamara } from "../packages/render/src/camara.ts";
import { montarReaccionClic } from "../apps/plaza/reaccion-clic.ts";
import { montarInteraccion } from "../apps/plaza/interactuar.ts";
import { montarColocar } from "../apps/plaza/colocar.ts";

type Handler = (e: Record<string, unknown>) => void;
function target() {
  const handlers: Record<string, Handler[]> = {};
  return {
    addEventListener(t: string, f: Handler) { (handlers[t] ??= []).push(f); },
    emit(t: string, e: Record<string, unknown>) { for (const f of handlers[t] ?? []) f(e); },
  };
}
function element(): Record<string, unknown> {
  const e: Record<string, unknown> = { ...target(), hidden: false, children: [], classList: { add() {}, remove() {} }, style: { removeProperty() {}, setProperty() {} },
    append() {}, setAttribute() {}, focus() {} };
  return e;
}

/** The three consumers and the camera on one fake canvas; returns what each did. */
function page(t: { after(f: () => void): void }) {
  const g = globalThis as unknown as Record<string, unknown>;
  const names = ["document", "addEventListener", "setInterval", "Node", "HTMLButtonElement"];
  const old = names.map((n) => [n, g[n]] as const);
  t.after(() => { for (const [n, v] of old) g[n] = v; });
  // canvas events bubble to the document, as in a real page
  const doc = { ...target(), createElement: element, head: element(), body: element(), getElementById: () => null };
  const canvas = target();
  const send = (type: string, e: Record<string, unknown>) => { canvas.emit(type, e); doc.emit(type, e); };
  g.document = doc; g.addEventListener = () => {}; g.setInterval = () => 0; g.Node = class {}; g.HTMLButtonElement = class {};
  const dom = Object.assign(canvas, { setPointerCapture() {}, releasePointerCapture() {}, clientWidth: 800, clientHeight: 600, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) });
  const done = { react: 0, use: 0, place: 0 };
  const renderer = { domElement: dom as unknown as HTMLElement };
  const cam = createCamara(new THREE.PerspectiveCamera(), renderer.domElement);
  montarReaccionClic({ view: { renderer, pick: () => { done.react++; return null; }, reaccionar: () => 0 }, objetos: () => [], construyendo: () => false });
  montarInteraccion({
    session: { entity: 0, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: { reachable: () => [], use: () => ({ ok: true }) } },
    view: { renderer }, boton: element() as unknown as HTMLButtonElement, ofrece: () => true, ocupado: () => false,
    persona: () => { done.use++; return true; },
  });
  const placing = montarColocar({
    view: { sueloBajo: () => ({ x: 7, z: 3 }), vr: { active: false } }, yo: () => null,
    piezas: [{ clave: "board", conCara: false, cosa: { poner: () => "", mover: () => "", hint: () => "" },
      ctl: { sitios: () => [], puedeColocar: () => true, colocar: () => { done.place++; return { ok: true }; }, colocarAqui: () => ({ ok: true }), alCambiar: () => () => {} } }],
  });
  /** One gesture: press at x=100, visit `path`, release at the last x. */
  const gesture = (path: number[], pointerType = "mouse", button = 0) => {
    done.react = done.use = done.place = 0;
    placing.activar("board");
    const at = (x: number, buttons: number) => ({ pointerId: 1, pointerType, button, buttons, clientX: x, clientY: 100 });
    const held = button === 2 ? 2 : 1;
    send("pointerdown", at(100, held));
    for (const x of path) send("pointermove", at(x, held));
    send("pointerup", at(path.at(-1) ?? 100, 0));
    placing.cancelar();
    return { ...done };
  };
  return { cam, send, gesture, placing, done };
}

const ALL = { react: 1, use: 1, place: 1 }, NONE = { react: 0, use: 0, place: 0 };

test("a mouse click under 5 px acts; from 5 px, or out and back, it is a drag and nothing acts", (t) => {
  const p = page(t);
  assert.deepEqual(p.gesture([]), ALL);
  assert.deepEqual(p.gesture([104]), ALL, "4 px: the camera has not started either");
  assert.deepEqual(p.gesture([105]), NONE, "5 px: the camera orbits");
  assert.deepEqual(p.gesture([200, 101]), NONE, "out and back");
  assert.deepEqual(p.gesture([200, 100], "mouse", 2), { react: 0, use: 0, place: 0 }, "right drag out and back");
});

test("a finger keeps its own tolerance, and out and back is a drag too", (t) => {
  const p = page(t);
  assert.deepEqual(p.gesture([106], "touch"), ALL);
  assert.deepEqual(p.gesture([108], "touch"), { react: 0, use: 0, place: 1 });
  assert.deepEqual(p.gesture([200, 100], "touch"), NONE);
});

for (const moved of [false, true]) test(`releasing the left button keeps the right one orbiting (left ${moved ? "had dragged" : "had not moved"})`, (t) => {
  const p = page(t);
  const at = (button: number, buttons: number, x: number) => ({ pointerId: 1, pointerType: "mouse", button, buttons, clientX: x, clientY: 100 });
  p.send("pointerdown", at(0, 1, 100));
  if (moved) p.send("pointermove", at(-1, 1, 150));
  const x = moved ? 150 : 100;
  p.send("pointermove", at(2, 3, x));
  p.send("pointermove", at(0, 2, x));
  const before = p.cam.estado().yaw;
  p.cam.girar(0);
  p.send("pointermove", at(-1, 2, x + 100));
  assert.equal(p.cam.estado().arrastrando, true);
  const now = performance.now;
  t.after(() => { performance.now = now; });
  let clock = now.call(performance);
  performance.now = () => clock;
  for (let i = 0; i < 60; i++) { clock += 50; p.cam.update(0.05, { x: 0, y: 0, z: 0 }); }
  assert.ok(p.cam.estado().yaw < before - 0.4, `turned ${p.cam.estado().yaw - before}`);
  p.send("pointerup", at(2, 0, x + 100));
  assert.equal(p.cam.estado().arrastrando, false);
});

const ev = (button: number, buttons: number, x: number, pointerId = 1, pointerType = "mouse") => ({ pointerId, pointerType, button, buttons, clientX: x, clientY: 100 });

for (const moved of [false, true]) test(`releasing the right button keeps a held left one orbiting, and its release acts on nothing (right ${moved ? "had dragged" : "had not moved"})`, (t) => {
  const p = page(t);
  const g = p.gesture([]); // arms `done`
  assert.deepEqual(g, ALL);
  const x = moved ? 150 : 100;
  p.placing.activar("board");
  Object.assign(p.done, NONE);
  p.send("pointerdown", ev(2, 2, 100));
  if (moved) p.send("pointermove", ev(-1, 2, x));
  p.send("pointermove", ev(0, 3, x)); // a second button is a pointermove, never a second pointerdown
  p.send("pointermove", ev(2, 1, x));
  assert.equal(p.cam.estado().arrastrando, true);
  const now = performance.now;
  t.after(() => { performance.now = now; });
  let clock = now.call(performance);
  performance.now = () => clock;
  const settle = () => { for (let i = 0; i < 60; i++) { clock += 50; p.cam.update(0.05, { x: 0, y: 0, z: 0 }); } return p.cam.estado().yaw; };
  p.cam.girar(0);
  const before = p.cam.estado().yaw;
  p.send("pointermove", ev(-1, 1, x + 100));
  assert.ok(settle() < before - 0.4);
  p.send("pointermove", ev(-1, 1, x));
  p.send("pointerup", ev(0, 0, x));
  assert.equal(p.cam.estado().arrastrando, false);
  assert.deepEqual(p.done, NONE);
});

test("a release from another pointer never clicks", (t) => {
  const p = page(t);
  for (const type of ["touch", "pen", "mouse"]) {
    p.placing.activar("board");
    Object.assign(p.done, NONE);
    p.send("pointerdown", ev(0, 1, 100, 1, type));
    p.send("pointerup", ev(0, 0, 100, 2, type));
    assert.deepEqual(p.done, NONE, type);
    p.placing.cancelar();
  }
});

test("a cancelled press never clicks, and cancelling another pointer leaves it alone", (t) => {
  const p = page(t);
  for (const type of ["touch", "mouse"]) {
    p.placing.activar("board");
    Object.assign(p.done, NONE);
    p.send("pointerdown", ev(0, 1, 100, 1, type));
    p.send("pointercancel", ev(0, 0, 100, 1, type));
    assert.equal(p.cam.estado().arrastrando, false);
    p.send("pointerup", ev(0, 0, 100, 1, type));
    assert.deepEqual(p.done, NONE, type);
    p.placing.cancelar();
  }
  p.placing.activar("board");
  p.send("pointerdown", ev(0, 1, 100, 1, "touch"));
  p.send("pointercancel", ev(0, 0, 100, 2, "touch"));
  p.send("pointerup", ev(0, 0, 100, 1, "touch"));
  assert.equal(p.done.react, 1);
  assert.equal(p.done.place, 1);
});

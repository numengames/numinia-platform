// pesca in AR: the rod in the hand (features/pesca/ar.ts `canaDeMano`) and the view drawing it, headless.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { canaDeMano, INCLINA_CANA, LARGO_CANA, MANGO_M } from "../packages/render/src/piezas/pesca/cana.ts";
import { crearLectorCana } from "../features/pesca/mano.ts";
import { INCLINA_CANA as INCLINA_VR, MANGO_M as MANGO_VR } from "../packages/render/src/piezas/pesca/pesca.ts";
import { crearPescaAR, type OpcionesPescaAR } from "../packages/render/src/piezas/pesca/pesca-ar.ts";
import type { ManoAR } from "../packages/render/src/ar.ts";

// the view paints two small canvases (pond edge, card); in Node a canvas that swallows every call is enough
const lienzo = () => { const g: unknown = new Proxy(function () {}, { get: (_t, k) => (k === "createRadialGradient" ? () => ({ addColorStop() {} }) : g), apply: () => g, set: () => true }); return { width: 0, height: 0, getContext: () => g }; };
(globalThis as unknown as { document: unknown }).document = { createElement: lienzo };
const cerca = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;
const largo = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test("the rod's numbers are ONE set for VR and AR: the VR view re-exports the very constants canaDeMano uses", () => {
  assert.equal(INCLINA_VR, INCLINA_CANA); assert.equal(MANGO_VR, MANGO_M);
});

test("canaDeMano: the rod points where the hand points, raised a little; the hand is MANGO from its base; the tip is LARGO from the base", () => {
  const r = canaDeMano({ x: 1, y: 1.2, z: -0.5 }, { x: 0, y: 0, z: -1 });
  assert.ok(cerca(Math.hypot(r.dir.x, r.dir.y, r.dir.z), 1));
  assert.ok(cerca(r.dir.y, Math.sin(INCLINA_CANA)) && cerca(r.dir.x, 0) && r.dir.z < 0);
  assert.ok(cerca(largo(r.base, { x: 1, y: 1.2, z: -0.5 }), MANGO_M));
  assert.ok(cerca(largo(r.base, r.punta), LARGO_CANA));
  assert.ok(r.punta.z < -1.5, "the tip is well in front of the hand");
});

test("canaDeMano: pointing straight down or up keeps the flattened heading and never points the rod at the sky; junk in = a rod ahead", () => {
  const abajo = canaDeMano({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, z: 0 });
  assert.ok(abajo.dir.x > 0.3, "turned toward the heading given");
  const arriba = canaDeMano({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, z: -1 });
  assert.ok(arriba.dir.y <= Math.sin(1.2) + 1e-9 && arriba.dir.z < 0);
  const nada = canaDeMano({ x: 0, y: 1, z: 0 }, { x: NaN, y: 0, z: 0 });
  assert.ok(nada.dir.z < 0 && Number.isFinite(nada.punta.x));
});

// — the view: a rod in the hand once the pond is placed, and the line leaves from its tip —
const cam = () => { const c = new THREE.PerspectiveCamera(); c.position.set(0, 1.6, 0); c.updateMatrixWorld(true); return c; };
const mano = (lado: string, p: THREE.Vector3, o: Partial<ManoAR> = {}): ManoAR => ({ lado, mano: false, grip: new THREE.Matrix4().setPosition(p), apunta: new THREE.Vector3(0, 0, -1), ...o });
function vista(fase: "nada" | "espera" = "nada") {
  const st = { fase, tension: 0, progreso: 0, arrancada: "no" as const, pez: "", captura: null };
  const acciones: string[] = [];
  const o: OpcionesPescaAR = {
    leer: () => st, texto: () => "", radio: 1.6, posa: () => ({ ok: true, posa: { x: 0, y: 0, z: -2 } }), flotador: (c) => ({ ...c }), accion: (q) => acciones.push(q),
    orden: (f) => (f === "nada" ? "lanzar" : "nada"), lector: () => crearLectorCana(),
  };
  const v = crearPescaAR(o);
  return { v, st, acciones, cam: cam() };
}
test("the rod shows in the hand only once the pond is placed, follows the hand that last pressed, and the line leaves from its tip", () => {
  const { v, st, cam } = vista();
  v.superficie(null, cam, true); v.update(0.016, cam);
  v.mandos!([mano("right", new THREE.Vector3(0.3, 1.1, -0.3))], 0);
  assert.equal(v.estado().cana, null, "no rod before the pond is placed");
  assert.ok(v.colocarAhora().ok);
  v.mandos!([mano("right", new THREE.Vector3(0.3, 1.1, -0.3))], 20); v.update(0.016, cam);
  const c = v.estado().cana!; assert.ok(c, "a rod in the right hand");
  assert.ok(largo(c.base, c.punta) > 1.9 && c.punta.z < -1.5);
  v.mandos!([mano("left", new THREE.Vector3(-0.3, 1.0, -0.3)), mano("right", new THREE.Vector3(0.3, 1.1, -0.3))], 40);
  v.pulsar({ origen: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), lado: "left" }, cam);
  v.mandos!([mano("left", new THREE.Vector3(-0.3, 1.0, -0.3)), mano("right", new THREE.Vector3(0.3, 1.1, -0.3))], 60);
  assert.ok(v.estado().cana!.base.x < 0, "the rod went to the left hand, which pressed");
  st.fase = "espera"; v.update(0.016, cam);
  const e = v.estado(); assert.ok(e.linea && e.lineaDesde);
  assert.ok(largo(e.lineaDesde!, e.cana!.punta) < 1e-6, "the line starts at the rod's tip");
  v.fin();
});

// — a bare hand fishes with its flick and its fist, not only the triggers —
const mkHand = (cerrada: boolean, p = new THREE.Vector3(0.3, 1.1, -0.3)): ManoAR => ({ lado: "right", mano: true, cerrada, grip: new THREE.Matrix4().setPosition(p), apunta: new THREE.Vector3(0, 0, -1), palma: p.clone() });
test("a tracked hand: closing at a bite reels, opening lets go, the pinch's own select does not reel twice; a controller's trigger is left to its select", () => {
  const { v, st, acciones, cam } = vista();
  v.superficie(null, cam, true); v.update(0.016, cam); v.colocarAhora();
  v.mandos!([mkHand(false)], 0);
  st.fase = "picada" as never;
  v.mandos!([mkHand(true)], 16);
  assert.deepEqual(acciones, ["recoger"], "the fist reels");
  v.pulsar({ origen: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), lado: "right" }, cam); // the same pinch arrives as a select
  assert.deepEqual(acciones, ["recoger"], "once, not twice");
  v.soltar(null, cam);
  assert.deepEqual(acciones, ["recoger"], "the select's release does not let go: the hand does");
  v.mandos!([mkHand(false)], 700);
  assert.deepEqual(acciones, ["recoger", "soltar"], "opening the hand lets the line go slack");
  v.fin();
});
test("closing while nothing bites does not reel; a controller's trigger reels by the SAME reader as a fist (then its select adds nothing)", () => {
  const { v, st, acciones, cam } = vista();
  v.superficie(null, cam, true); v.update(0.016, cam); v.colocarAhora();
  v.mandos!([mkHand(false)], 0); v.mandos!([mkHand(true)], 16);
  assert.deepEqual(acciones, []);
  v.mandos!([mkHand(false)], 30);
  st.fase = "pelea" as never;
  v.mandos!([{ ...mano("right", new THREE.Vector3(0.3, 1.1, -0.3)), cerrada: false }], 800);
  v.mandos!([{ ...mano("right", new THREE.Vector3(0.3, 1.1, -0.3)), cerrada: true }], 816);
  assert.deepEqual(acciones, ["recoger"], "a trigger reels like a fist does");
  v.pulsar({ origen: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), lado: "right" }, cam);
  assert.deepEqual(acciones, ["recoger"], "its select is the same press: no second reel");
  v.mandos!([{ ...mano("right", new THREE.Vector3(0.3, 1.1, -0.3)), cerrada: false }], 1500);
  assert.deepEqual(acciones, ["recoger", "soltar"]);
  v.fin();
});

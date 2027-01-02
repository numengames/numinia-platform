// What the darts drawing releases when it goes away: a plaza board that leaves, the guide's pending «cling»s, and what the
// AR duel wrapper adds to the wall board.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearDianaAR, crearDianas3D } from "../packages/render/src/piezas/dardos/dardos.ts";
import { envolverDuelo } from "../packages/render/src/piezas/dardos/dardos-duelo-ar.ts";

const noop: unknown = new Proxy(function () {}, { get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient" ? () => ({ addColorStop() {} }) : noop), apply: () => noop, set: () => true });
const conLienzo = (fn: () => void): void => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };
  try { fn(); } finally { delete (globalThis as { document?: unknown }).document; }
};

type Soltable = THREE.BufferGeometry | THREE.Material;
/** Every geometry and material under `root`, counting from now how many times each is disposed. */
const vigilar = (root: THREE.Object3D): Map<Soltable, number> => {
  const veces = new Map<Soltable, number>();
  root.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh;
    for (const x of [geometry, ...(material ? [material].flat() : [])]) {
      if (!x || veces.has(x)) continue;
      veces.set(x, 0);
      (x as THREE.Material).addEventListener("dispose", () => veces.set(x, veces.get(x)! + 1));
    }
  });
  return veces;
};

test("plaza darts: a board that leaves disposes its own geometries and materials once, and nothing the others use", () => conLienzo(() => {
  const world = new THREE.Group(), dianas = crearDianas3D({ world });
  const sitio = (id: string) => ({ id, x: 0, y: 0, z: 0, rumbo: 0 });
  dianas.sitios([sitio("a"), sitio("b")]);
  dianas.clavados([{ quien: 1, sitio: "a", numero: 1, x: 0, y: 0 }, { quien: 1, sitio: "b", numero: 1, x: 0, y: 0 }]);
  const va = vigilar(dianas.grupo("a")!.g), vb = vigilar(dianas.grupo("b")!.g);
  dianas.sitios([sitio("b")]);
  const soltados = [...va].filter(([, n]) => n > 0);
  assert.deepEqual(soltados.map(([, n]) => n), [1, 1, 1, 1, 1, 1, 1], "each once");
  assert.equal(soltados.filter(([x]) => (x as THREE.BufferGeometry).isBufferGeometry).length, 4, "back, face, rim and throwing line");
  for (const [x] of soltados) assert.ok(!vb.has(x), "nothing the board that stays is drawn with");
  assert.deepEqual([...vb.values()].filter((n) => n > 0), []);
}));

test("AR darts: leaving the game drops the guide's sounds still to come", (t) => conLienzo(() => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld(true);
  const pared = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.2, -2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)), new THREE.Vector3(1, 1, 1));
  const jugar = (salir: boolean): number[] => {
    const pasos: number[] = [];
    const j = crearDianaAR({ alLanzar() {}, tiro: () => null, alGuia: (n) => { pasos.push(n); } });
    const mano = [{ lado: "right", grip: new THREE.Matrix4().makeTranslation(0, 1.3, -0.1), mano: false, cerrada: false }];
    j.mandos!(mano, 1); j.colocarEn!(pared, cam);
    j.pulsar({ origen: new THREE.Vector3(0, 1.6, 0), dir: new THREE.Vector3(0, 0, 1), visor: true, lado: "right" }, cam); // ahead of the guide: its «cling»s queue up
    if (salir) j.fin();
    t.mock.timers.tick(10_000);
    return pasos;
  };
  const quedarse = jugar(false), irse = jugar(true);
  assert.ok(quedarse.length > irse.length, `some were still to come (${quedarse} / ${irse})`);
  assert.deepEqual(irse, quedarse.slice(0, irse.length));
}));

test("AR darts duel: fin() disposes the scoreboard and the flying darts' geometries and materials", () => conLienzo(() => {
  const base = crearDianaAR({ alLanzar() {} });
  const antes = new Set<THREE.Object3D>(); base.root.traverse((o) => antes.add(o));
  const j = envolverDuelo(base, { duelo: () => null, yo: () => 1, activo: () => true, rondas: () => 3, salir() {} });
  j.clavados([]);
  j.clavados([{ quien: 2, sitio: "a", numero: 1, x: 0, y: 0 }, { quien: 2, sitio: "a", numero: 2, x: 0.1, y: 0 }]);
  assert.equal(j.duelo().volando, 2);
  const nuevos: THREE.Object3D[] = []; base.root.traverse((o) => { if (!antes.has(o) && (o as THREE.Mesh).isMesh) nuevos.push(o); });
  const propios = new Map<Soltable, number>();
  for (const o of nuevos) for (const [x, n] of vigilar(o)) if (!propios.has(x)) propios.set(x, n);
  const veces = nuevos.map(vigilar);
  j.fin();
  assert.equal(propios.size, 6, "one plane and one material for the scoreboard, two and two for any number of darts");
  for (const m of veces) for (const n of m.values()) assert.equal(n, 1);
  for (const o of nuevos) { let dentro = false; base.root.traverse((x) => { if (x === o) dentro = true; }); assert.equal(dentro, false, "out of the scene"); }
}));

// Leaving the AR darts releases what that game made, once, and never the dart or the painted face the next game uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearDianaAR, dardoMalla } from "../packages/render/src/piezas/dardos/dardos.ts";
import { texturaFantasma } from "../packages/render/src/piezas/dardos/dardos-mano-fantasma.ts";

const noop: unknown = new Proxy(function () {}, { get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient" ? () => ({ addColorStop() {} }) : noop), apply: () => noop, set: () => true });

type Soltable = THREE.BufferGeometry | THREE.Material | THREE.Texture;
/** Every geometry, material and texture under `root`, counting from now how many times each is disposed. */
const vigilar = (root: THREE.Object3D): Map<Soltable, number> => {
  const veces = new Map<Soltable, number>();
  root.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh;
    const materiales = material ? [material].flat() : [];
    for (const x of [geometry, ...materiales, ...materiales.map((m) => (m as THREE.MeshBasicMaterial).map)]) {
      if (!x || veces.has(x)) continue;
      veces.set(x, 0);
      (x as THREE.Material).addEventListener("dispose", () => veces.set(x, veces.get(x)! + 1));
    }
  });
  return veces;
};

test("AR darts: a puddle is disposed when it dries, and one still wet is disposed by fin()", () => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };
  const reloj = performance.now;
  let ms = 10_000; performance.now = () => ms;
  try {
    const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld(true);
    const jugar = () => {
      let pies = 0;
      const j = crearDianaAR({ alLanzar() {}, tiro: () => null, alPie: () => { pies++; } });
      j.colocarEn!(new THREE.Matrix4().compose(new THREE.Vector3(0, 1.2, -2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)), new THREE.Vector3(1, 1, 1)), cam);
      const mano = [{ lado: "right", grip: new THREE.Matrix4().makeTranslation(0, 1.3, -0.1), mano: false, cerrada: false }];
      const rayo = { origen: new THREE.Vector3(0, 1.6, 0), dir: new THREE.Vector3(0, 0, 1), visor: true, lado: "right" };
      const antes = new Set(j.root.children);
      j.mandos!(mano, ms); j.pulsar(rayo, cam); j.soltar(rayo, cam); // taken and let go with no throw, over your own foot
      for (let i = 0; i < 20 && !pies; i++) { ms += 50; j.update(0.05, cam); }
      assert.equal(pies, 1, "the dart landed on the foot");
      const charco = j.root.children.find((c) => !antes.has(c) && (c as THREE.Mesh).geometry?.type === "PlaneGeometry")!;
      return { j, charco, veces: vigilar(charco) };
    };
    const seco = jugar();
    ms += 6_000; seco.j.update(0.05, cam);
    assert.equal(seco.charco.parent, null, "gone from the scene");
    assert.deepEqual([...seco.veces.values()], [1, 1, 1], "geometry, material and texture");
    seco.j.fin();
    assert.deepEqual([...seco.veces.values()], [1, 1, 1], "not a second time");
    const mojado = jugar();
    mojado.j.fin();
    assert.equal(mojado.charco.parent, null);
    assert.deepEqual([...mojado.veces.values()], [1, 1, 1]);
  } finally { performance.now = reloj; delete (globalThis as { document?: unknown }).document; }
});

test("AR darts: fin() disposes everything the game made, once, and leaves the shared dart and board face alone", () => {
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };
  try {
    const j = crearDianaAR({ alLanzar() {} });
    const dardo = dardoMalla(true);
    const veces = vigilar(j.root);
    const compartidos = new Set<Soltable>([dardo.geometry, dardo.material as THREE.Material, texturaFantasma()!]);
    j.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.type === "CircleGeometry" && m?.map && (m.map.image as { width: number }).width === 512) compartidos.add(m.map); });
    assert.equal(compartidos.size, 4, "the dart's geometry and material, the ghost hands' skin and the painted face");
    j.fin(); j.fin();
    for (const [x, n] of veces) assert.equal(n, compartidos.has(x) ? 0 : 1, `${x.type ?? "resource"}: disposed ${n} times`);
    assert.ok(veces.size - compartidos.size > 60, `${veces.size} resources seen`);
  } finally { delete (globalThis as { document?: unknown }).document; }
});

// MIS-044: hand and foot holds and the shift of weight of a climbing body (render only).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { nuevosApoyos, seguirApoyos, medidasDe, cicloDe, type Apoyos } from "../packages/render/src/apoyos-trepar.ts";
import { nuevaTrepa, seguirTrepa } from "../packages/render/src/avatares-trepar.ts";
import { apoyarEnPared, pasadoElBorde, quitarApoyos } from "../packages/render/src/postura-apoyos.ts";

const M = medidasDe({ hombro: 1.35, anchoHombro: 0.17, brazo: 0.55, cadera: 0.9, anchoCadera: 0.09, pierna: 0.85, fondo: 0.33 });
const libre = (_u: number, h: number) => h;
const held = (a: Apoyos) => a.limbs.filter((l) => !l.suelto).length;
function recorrer(fps: number, s: number, vu: number, vy: number, tope = libre) {
  const a = nuevosApoyos(), cuadros: Apoyos[] = [];
  for (let f = 0; f <= Math.round(s * fps); f++) { seguirApoyos(a, vu * f / fps, 1 + vy * f / fps, 1 / fps, M, tope, 0); cuadros.push(structuredClone(a)); }
  return cuadros;
}

for (const [nombre, vu, vy] of [["up", 0, 1.5], ["sideways", 1, 0], ["down", 0, -1.5]] as const) {
  test(`climbing ${nombre}: two limbs always hold, a held one stays put, every limb moves`, () => {
    const c = recorrer(60, 2, vu, vy), movidos = new Set<number>();
    for (let f = 1; f < c.length; f++) {
      assert.ok(held(c[f]) >= 2);
      c[f].limbs.forEach((l, i) => {
        const p = c[f - 1].limbs[i];
        if (l.suelto) movidos.add(i);
        else if (!p.suelto && f > 60) assert.ok(Math.hypot(l.u - p.u, l.h - p.h) < 1e-6, `limb ${i} slid at frame ${f}`);
      });
    }
    assert.equal(movidos.size, 4);
  });
}

test("the weight goes over the foot that holds, and sags while a pair reaches", () => {
  const c = recorrer(60, 2, 0, 1.5);
  const izq = c.filter((a) => a.limbs[3].suelto && a.cargaU < -0.02), der = c.filter((a) => a.limbs[2].suelto && a.cargaU > 0.02);
  assert.ok(izq.length > 0 && der.length > 0);
  assert.ok(c.every((a) => !(a.limbs[3].suelto && a.cargaU > 0) && !(a.limbs[2].suelto && a.cargaU < 0) && a.cargaH <= 0));
});

test("the holds follow the distance, not the frame rate", () => {
  const a = recorrer(30, 2, 0, 1.5).at(-1)!, b = recorrer(120, 2, 0, 1.5).at(-1)!;
  a.limbs.forEach((l, i) => assert.ok(Math.abs(l.h - b.limbs[i].h) < 0.12, `limb ${i}: ${l.h} / ${b.limbs[i].h}`));
});

test("stopping in the middle of a reach finishes it: four holds, centred weight", () => {
  const a = nuevosApoyos();
  let y = 1;
  seguirApoyos(a, 0, y, 1 / 60, M, libre, 0);
  while (held(a) === 4) seguirApoyos(a, 0, y += 0.025, 1 / 60, M, libre, 0);
  for (let f = 0; f < 60; f++) seguirApoyos(a, 0, y, 1 / 60, M, libre, 0);
  assert.equal(held(a), 4);
  assert.ok(Math.abs(a.cargaU) < 1e-6 && Math.abs(a.cargaH) < 1e-6);
  const fase = a.fase;
  seguirApoyos(a, 0, y, 1, M, libre, 0);
  assert.equal(a.fase, fase);
});

test("getting over an edge is not climbing on: both hands on the lip, never above it", () => {
  const c = recorrer(60, 1.5, 0, 1.5, (_u, h) => Math.min(h, 3.2));
  assert.equal(c[0].borde, 0);
  const fin = c.at(-1)!;
  assert.equal(fin.borde, 1);
  assert.deepEqual([fin.limbs[0].h, fin.limbs[1].h], [3.2, 3.2]);
  assert.ok(c.every((a) => a.limbs[0].h <= 3.2 && a.limbs[1].h <= 3.2));
});

test("the holds of a short-armed body stay within its arm", () => {
  const corto = medidasDe({ hombro: 1.1, anchoHombro: 0.14, brazo: 0.4, cadera: 0.8, anchoCadera: 0.09, pierna: 0.7, fondo: 0.22 });
  assert.ok(corto.paso < M.paso && cicloDe(corto) < cicloDe(M));
  assert.ok(Math.hypot(corto.h[0] + corto.paso - 1.1, 0.22) <= 0.4);
});

test("once on the face a body off the ground stays on it holding still or traversing; on the ground it does not", () => {
  const cara = () => ({ sx: 1, sz: 0 });
  const correr = (colgado: boolean, vz: number, previo = true) => {
    const t = nuevaTrepa();
    let y = 1, z = 0;
    if (previo) for (let f = 0; f < 60; f++) seguirTrepa(t, 0, y += 1.5 / 60, z, 1 / 60, cara, colgado);
    for (let f = 0; f < 60; f++) seguirTrepa(t, 0, y, z += vz / 60, 1 / 60, cara, colgado);
    return t.activa;
  };
  assert.equal(correr(true, 0), true);
  assert.equal(correr(true, 1), true);
  assert.equal(correr(false, 0), false);
  assert.equal(correr(true, 0, false), false);
});

/** A bare skeleton with the humanoid's bone names: +Z is its front, its left is +X. */
function esqueleto() {
  const huesos = new Map<string, THREE.Object3D>(), raiz = new THREE.Group();
  const h = (n: string, padre: THREE.Object3D, x: number, y: number) => { const o = new THREE.Object3D(); o.position.set(x, y, 0); padre.add(o); huesos.set(n, o); return o; };
  const hips = h("hips", raiz, 0, 0.9);
  for (const [lado, s] of [["left", 1], ["right", -1]] as const) {
    h(`${lado}Hand`, h(`${lado}LowerArm`, h(`${lado}UpperArm`, hips, 0.17 * s, 0.45), 0.28 * s, 0), 0.27 * s, 0);
    h(`${lado}Foot`, h(`${lado}LowerLeg`, h(`${lado}UpperLeg`, hips, 0.09 * s, 0), 0, -0.43), 0, -0.42);
  }
  return { huesos, c: { raiz, plantilla: { cadera: 0.9 }, humanoid: { getNormalizedBoneNode: (n: string) => huesos.get(n) ?? null } } as never };
}

test("on the bones: hands and feet go to the face, not through it, and the frame's change is undone", () => {
  const { huesos, c } = esqueleto(), raiz = (c as { raiz: THREE.Group }).raiz;
  raiz.position.set(4.6, 1, 0); raiz.rotation.y = Math.PI / 2;
  const antes = [...huesos.values()].map((o) => [...o.quaternion.toArray(), ...o.position.toArray()]);
  const t = { ...nuevaTrepa(), activa: true, peso: 1, rumbo: Math.PI / 2 };
  apoyarEnPared(c, t, (x) => (x >= 4.55 && x < 5 ? { sx: 1, sz: 0 } : null), 0, 1 / 60, false);
  raiz.updateMatrixWorld(true);
  for (const n of ["leftHand", "rightHand", "leftFoot", "rightFoot"]) {
    const p = huesos.get(n)!.getWorldPosition(new THREE.Vector3());
    assert.ok(p.x > 4.75 && p.x <= 5, `${n} at x ${p.x}`);
    assert.equal(p.z < 0, n.startsWith("left"), `${n} on its own side`);
  }
  quitarApoyos(c);
  assert.deepEqual([...huesos.values()].map((o) => [...o.quaternion.toArray(), ...o.position.toArray()]), antes);
});

test("over the edge: the hands push down on the lip while the body rises past it, then let go", () => {
  const { huesos, c } = esqueleto(), raiz = (c as { raiz: THREE.Group }).raiz;
  raiz.rotation.y = Math.PI / 2;
  const t = { ...nuevaTrepa(), activa: true, peso: 1, rumbo: Math.PI / 2 };
  const cara = (x: number, y: number) => (x >= 4.55 && x < 5 && y < 2.6 ? { sx: 1, sz: 0 } : null); // the lip is at 3 m
  const cuadro = (x: number, y: number) => { quitarApoyos(c); raiz.position.set(x, y, 0); apoyarEnPared(c, t, cara, 0, 1 / 60, false); raiz.updateMatrixWorld(true); };
  const alto = (n: string) => huesos.get(n)!.getWorldPosition(new THREE.Vector3()).y;
  for (let y = 1; y < 2.65; y += 0.025) cuadro(4.6, y);
  cuadro(4.62, 2.75);
  assert.ok(alto("leftHand") < alto("leftUpperArm") - 0.3, `hand ${alto("leftHand")}, shoulder ${alto("leftUpperArm")}`);
  assert.ok(!pasadoElBorde(c, t, 4.62, 0), "still holding");
  assert.ok(pasadoElBorde(c, t, 5.4, 0), "over it: time to let go"); // MIS-046: the caller (avatares.ts) lets go, through a seam
  t.activa = false; t.peso = 0;
  cuadro(5.4, 3); // nothing of the holds is left on the bones
  assert.equal(huesos.get("leftUpperArm")!.quaternion.angleTo(new THREE.Quaternion()), 0);
});

// Surface swim (render/avatares-nado.ts): eased entry and exit, treading water at rest, stroke and chest roll, late-half only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { ALABEO_RAD, BOYA_M, CICLO_REPOSO_S, NADO_FUNDIDO_S, anguloBrazada, ladoNado } from "../packages/render/src/avatares-nado.ts";
import { POSTURA_NADANDO as N, cuerpoDePostura, miembrosDePostura, nuevaPostura, ponerPostura, posturaEnCurso, quitarPostura, seguirPostura, type HuesosGuardados } from "../packages/render/src/avatares-postura.ts";

const run = (e: ReturnType<typeof nuevaPostura>, modo: number, v: number, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) seguirPostura(e, modo, v, 1 / 60, false); return e; };

test("entry and exit ease: no kick at the ends, the stroke is kept while leaving", () => {
  const e = nuevaPostura(), w: number[] = [0];
  for (let i = 0; i < Math.round(NADO_FUNDIDO_S * 60); i++) { seguirPostura(e, N, 1.2, 1 / 60, false); w.push(e.peso); }
  assert.ok(Math.abs(e.peso - 1) < 1e-9);
  const d = w.slice(1).map((x, i) => x - w[i]);
  assert.ok(d.every((x) => x >= 0) && d[0] < 0.01 && d.at(-1)! < 0.01 && Math.max(...d) < 0.06);
  run(e, N, 1.2, 0.2);
  run(e, 0, 1.2, NADO_FUNDIDO_S / 2);
  assert.ok(Math.abs(e.peso - 0.5) < 1e-9 && e.avance === 1 && posturaEnCurso(e));
  run(e, 0, 1.2, NADO_FUNDIDO_S);
  assert.deepEqual([e.peso, e.avance, e.fase, e.reposo], [0, 0, 0, 0]);
});

test("at rest it treads water: hands together, legs one after the other, a small bob, and no extra frames asked", () => {
  const e = run(nuevaPostura(), N, 0, 1), ys: number[] = [], legs: number[] = [];
  for (let i = 0; i < Math.round(CICLO_REPOSO_S * 60); i++) {
    seguirPostura(e, N, 0, 1 / 60, false);
    const g = miembrosDePostura(e);
    assert.deepEqual(g.izquierda.brazo, g.derecha.brazo);
    ys.push(cuerpoDePostura(e, 0.9, 2, false).altura); legs.push(g.izquierda.muslo[2]);
    assert.ok(!posturaEnCurso(e));
  }
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 2 * BOYA_M) < 1e-3);
  assert.ok(Math.max(...legs) - Math.min(...legs) > 0.4);
  assert.notDeepEqual(miembrosDePostura(e).izquierda.muslo, miembrosDePostura(e).derecha.muslo);
});

test("front crawl: the pull is slower than the recovery, the elbow is high and out over the water", () => {
  let tirando = 0, antes = anguloBrazada(0);
  for (let i = 1; i <= 1000; i++) { const a = anguloBrazada(i / 1000); assert.ok(a > antes); antes = a; if (Math.sin(a) > 0) tirando++; }
  assert.ok(tirando > 550 && tirando < 700, `${tirando}`);
  const tira = ladoNado(0.3, 0, false, 1), vuelve = ladoNado(0.8, 0, false, 1);
  assert.ok(tira.brazo[2] > 0 && vuelve.brazo[2] < 0 && vuelve.brazo[0] > tira.brazo[0]);
  assert.ok(vuelve.antebrazo[2] > vuelve.brazo[2]);
});

test("the chest rolls toward the pulling arm on both rig versions, the head stays level, the bones come back", () => {
  for (const espejo of [1, -1] as const) {
    const bones = new Map(["chest", "neck", "head"].map((n) => [n, new THREE.Object3D()]));
    const h = { getNormalizedBoneNode: (n: string) => bones.get(n) ?? null };
    const e = run(nuevaPostura(), N, 1.2, 1), saved: HuesosGuardados = [];
    e.fase = 0.3; // the left arm pulls
    ponerPostura(h, e, espejo, saved);
    const shoulder = new THREE.Vector3(espejo, 0, 0).applyQuaternion(bones.get("chest")!.quaternion);
    assert.ok(shoulder.z * espejo > 0.1, "the left shoulder goes down, toward the chest side");
    assert.ok(bones.get("chest")!.quaternion.angleTo(new THREE.Quaternion()) <= ALABEO_RAD + 1e-9);
    const all = bones.get("chest")!.quaternion.clone().multiply(bones.get("neck")!.quaternion).multiply(bones.get("head")!.quaternion);
    assert.ok(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(all).z) < 0.12, "the face does not roll with the chest");
    quitarPostura(saved);
    assert.ok([...bones.values()].every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-6));
  }
});

test("reduced motion: one still float, and the swim stays out of the first load", () => {
  const e = nuevaPostura();
  seguirPostura(e, N, 0, 0.3, true);
  const a = JSON.stringify([miembrosDePostura(e), cuerpoDePostura(e, 0.9, 2, true)]);
  seguirPostura(e, N, 0, 0.7, true);
  assert.equal(JSON.stringify([miembrosDePostura(e), cuerpoDePostura(e, 0.9, 2, true)]), a);
  assert.ok(!/^import (?!type)[^\n]*avatares-(nado|postura)/m.test(readFileSync(new URL("../packages/render/src/avatares.ts", import.meta.url), "utf8")));
});
